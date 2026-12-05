import base64
import hmac
import json
import os
import threading
import time
from pathlib import Path
from typing import Annotated

import cv2
import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    import psycopg2
except ImportError:
    psycopg2 = None

ENGINE_VERSION = "arcface-w600k-512d"
MODEL_DIR = Path(os.getenv("FACE_MODEL_DIR", "/app/models"))
YUNET_PATH = MODEL_DIR / "face_detection_yunet_2023mar.onnx"
ARCFACE_PATH = MODEL_DIR / "w600k_mbf.onnx"

INTERNAL_KEY = os.getenv("FACE_SERVICE_INTERNAL_KEY", "iuh-cloud-internal-key-2026").strip()
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
MIN_TRAIN_IMAGES = int(os.getenv("FACE_MIN_TRAIN_IMAGES", "50"))
MIN_FACE_SIZE_PX = int(os.getenv("FACE_MIN_FACE_SIZE_PX", "52"))
YUNET_SCORE_THRESHOLD = float(os.getenv("FACE_DETECT_SCORE_THRESHOLD", "0.60"))

# InsightFace ArcFace 512-dim cosine similarity thresholds (WebFace600K)
ARCFACE_MATCH_SIM = float(os.getenv("ARCFACE_MATCH_SIM", "0.45"))
ARCFACE_DUP_SIM = float(os.getenv("ARCFACE_DUP_SIM", "0.55"))
ARCFACE_REVIEW_SIM = float(os.getenv("ARCFACE_REVIEW_SIM", "0.46"))
ARCFACE_MARGIN = float(os.getenv("ARCFACE_MARGIN", "0.06"))
MAX_PROTOTYPES = 5

ARCFACE_DST_112 = np.array(
    [
        [38.2946, 51.6963],
        [73.5318, 51.5014],
        [56.0252, 71.7366],
        [41.5493, 92.3655],
        [70.7299, 92.2041],
    ],
    dtype=np.float32,
)

app = FastAPI(title="DiemDanhIUH Face Service")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ImageRequest(BaseModel):
    image: str
    subjectLabel: int | None = None


class BatchImageRequest(BaseModel):
    images: list[str]
    subjectLabel: int | None = None


class RecognizeRequest(BaseModel):
    image: str
    confidenceThreshold: float | None = None


class ScanRequest(BaseModel):
    subjects: list[dict] = []


def verify_internal_key(x_internal_key: Annotated[str | None, Header()] = None):
    if not INTERNAL_KEY or not x_internal_key or not hmac.compare_digest(INTERNAL_KEY, x_internal_key):
        raise HTTPException(status_code=401, detail="Unauthorized")


def validate_label(label: int | None) -> int:
    if label is None or not isinstance(label, int) or label <= 0:
        raise HTTPException(status_code=400, detail={"code": "INVALID_LABEL", "message": "Invalid subjectLabel"})
    return label


def decode_base64_image(data: str) -> np.ndarray:
    raw = data.split(",", 1)[1] if "," in data else data
    try:
        buf = base64.b64decode(raw)
    except Exception:
        raise HTTPException(status_code=400, detail={"code": "INVALID_IMAGE", "message": "Ảnh base64 không hợp lệ."})
    arr = np.frombuffer(buf, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None or img.size == 0:
        raise HTTPException(status_code=400, detail={"code": "INVALID_IMAGE", "message": "Không đọc được ảnh."})
    return img


def normalize_lighting(bgr: np.ndarray) -> tuple[np.ndarray, bool]:
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab)
    mean_l = float(np.mean(l_chan))
    enhanced = False

    if mean_l < 95.0 or mean_l > 185.0:
        gamma = float(np.clip(np.log(128.0 / 255.0) / np.log(max(mean_l, 12.0) / 255.0), 0.5, 2.0))
        lut = np.array([min(255, max(0, int(((i / 255.0) ** gamma) * 255.0))) for i in range(256)], dtype=np.uint8)
        l_chan = cv2.LUT(l_chan, lut)
        enhanced = True

    if float(np.std(l_chan)) < 42.0 or enhanced:
        clahe = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(8, 8))
        l_chan = clahe.apply(l_chan)
        enhanced = True

    if not enhanced:
        return bgr, False
    merged = cv2.merge((l_chan, a_chan, b_chan))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR), True


def compute_sharpness(bgr: np.ndarray) -> float:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def compute_liveness_score(face_bgr: np.ndarray) -> float:
    if face_bgr.size == 0:
        return 0.5
    gray = cv2.cvtColor(face_bgr, cv2.COLOR_BGR2GRAY)
    resized = cv2.resize(gray, (96, 96), interpolation=cv2.INTER_AREA).astype(np.float32)
    f = np.fft.fftshift(np.fft.fft2(resized))
    mag = np.log1p(np.abs(f))
    h, w = mag.shape
    cy, cx = h // 2, w // 2
    yy, xx = np.ogrid[:h, :w]
    r = np.sqrt((yy - cy) ** 2 + (xx - cx) ** 2)
    high = float(np.mean(mag[r > 18]))
    low = float(np.mean(mag[(r >= 2) & (r <= 12)])) + 1e-6
    ratio = high / low
    return float(np.clip((ratio - 0.15) / 0.55, 0.0, 1.0))


def l2_normalize(vec: np.ndarray) -> np.ndarray:
    v = np.asarray(vec, dtype=np.float32).reshape(-1)
    norm = float(np.linalg.norm(v))
    return v / norm if norm > 1e-12 else v


def align_arcface_112(bgr: np.ndarray, face: np.ndarray) -> np.ndarray:
    src = face[4:14].reshape(5, 2).astype(np.float32)
    matrix, _ = cv2.estimateAffinePartial2D(src, ARCFACE_DST_112, method=cv2.LMEDS)
    if matrix is None:
        fx, fy, fw, fh = int(face[0]), int(face[1]), int(face[2]), int(face[3])
        h, w = bgr.shape[:2]
        crop = bgr[max(0, fy):min(h, fy + fh), max(0, fx):min(w, fx + fw)]
        return cv2.resize(crop, (112, 112), interpolation=cv2.INTER_AREA)
    return cv2.warpAffine(bgr, matrix, (112, 112), borderValue=0.0)


def select_prototypes(embeddings: list[np.ndarray], k: int = MAX_PROTOTYPES) -> np.ndarray:
    mat = np.stack([l2_normalize(e) for e in embeddings], axis=0)
    if len(mat) <= k:
        return mat
    centroid = l2_normalize(np.mean(mat, axis=0))
    sims = mat @ centroid
    chosen = [int(np.argmax(sims))]
    while len(chosen) < k:
        chosen_mat = mat[chosen]
        max_sim_to_chosen = np.max(mat @ chosen_mat.T, axis=1)
        for idx in chosen:
            max_sim_to_chosen[idx] = 2.0
        next_idx = int(np.argmin(max_sim_to_chosen))
        chosen.append(next_idx)
    return mat[chosen]


class FaceStore:
    def __init__(self):
        self.lock = threading.RLock()
        self.detector = None
        self.net = None
        self.trained: dict[int, dict] = {}
        self.pending: dict[int, list[np.ndarray]] = {}

    def init_models(self):
        if not YUNET_PATH.exists() or not ARCFACE_PATH.exists():
            raise RuntimeError(f"ONNX models missing in {MODEL_DIR}")
        self.detector = cv2.FaceDetectorYN.create(
            str(YUNET_PATH), "", (320, 320), score_threshold=YUNET_SCORE_THRESHOLD, nms_threshold=0.3, top_k=50
        )
        self.net = cv2.dnn.readNetFromONNX(str(ARCFACE_PATH))

    def _pg_connect(self):
        if not DATABASE_URL or psycopg2 is None:
            return None
        dsn = DATABASE_URL
        if dsn.startswith("postgres://"):
            dsn = "postgresql://" + dsn[len("postgres://"):]
        return psycopg2.connect(dsn, connect_timeout=10)

    def init_db_and_load(self):
        conn = self._pg_connect()
        if conn is None:
            return
        try:
            with conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        CREATE TABLE IF NOT EXISTS face_embeddings (
                            subject_label INTEGER PRIMARY KEY,
                            image_count INTEGER NOT NULL DEFAULT 0,
                            centroid_json TEXT NOT NULL,
                            prototypes_json TEXT NOT NULL,
                            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                        )
                        """
                    )
                    cur.execute("SELECT subject_label, image_count, centroid_json, prototypes_json FROM face_embeddings")
                    rows = cur.fetchall()
            with self.lock:
                self.trained.clear()
                for label, count, c_json, p_json in rows:
                    centroid = l2_normalize(np.array(json.loads(c_json), dtype=np.float32))
                    if centroid.shape[0] != 512:
                        continue
                    protos = np.array(json.loads(p_json), dtype=np.float32)
                    if protos.ndim == 1:
                        protos = protos.reshape(1, -1)
                    protos = np.stack([l2_normalize(p) for p in protos], axis=0)
                    self.trained[int(label)] = {
                        "centroid": centroid,
                        "prototypes": protos,
                        "count": int(count),
                    }
        finally:
            conn.close()

    def save_subject_db(self, label: int, count: int, centroid: np.ndarray, prototypes: np.ndarray):
        conn = self._pg_connect()
        if conn is None:
            return
        try:
            with conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO face_embeddings (subject_label, image_count, centroid_json, prototypes_json, updated_at)
                        VALUES (%s, %s, %s, %s, CURRENT_TIMESTAMP)
                        ON CONFLICT (subject_label) DO UPDATE SET
                            image_count = EXCLUDED.image_count,
                            centroid_json = EXCLUDED.centroid_json,
                            prototypes_json = EXCLUDED.prototypes_json,
                            updated_at = CURRENT_TIMESTAMP
                        """,
                        (
                            int(label),
                            int(count),
                            json.dumps(centroid.tolist()),
                            json.dumps(prototypes.tolist()),
                        ),
                    )
        finally:
            conn.close()

    def delete_subject_db(self, label: int):
        conn = self._pg_connect()
        if conn is None:
            return
        try:
            with conn:
                with conn.cursor() as cur:
                    cur.execute("DELETE FROM face_embeddings WHERE subject_label = %s", (int(label),))
        finally:
            conn.close()

    def detect_and_embed(self, bgr: np.ndarray) -> dict:
        h, w = bgr.shape[:2]
        scale = 1.0
        work = bgr
        if max(h, w) > 640:
            scale = 640.0 / max(h, w)
            work = cv2.resize(bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)

        enhanced_img, lighting_enhanced = normalize_lighting(work)
        wh, ww = enhanced_img.shape[:2]

        with self.lock:
            self.detector.setInputSize((ww, wh))
            _, faces = self.detector.detect(enhanced_img)

        if faces is None or len(faces) == 0:
            raise HTTPException(
                status_code=422,
                detail={"code": "FACE_NOT_FOUND", "message": "Không phát hiện khuôn mặt trong khung hình."},
            )

        valid_faces = [f for f in faces if float(f[2]) >= 40 and float(f[3]) >= 40]
        if len(valid_faces) > 1:
            areas = sorted([float(f[2] * f[3]) for f in valid_faces], reverse=True)
            if areas[1] > areas[0] * 0.30:
                raise HTTPException(
                    status_code=422,
                    detail={"code": "FACE_MULTIPLE_FACES", "message": "Chỉ được có một khuôn mặt trong khung hình."},
                )

        face = max(faces, key=lambda f: float(f[2] * f[3]))
        fx, fy, fw, fh = int(face[0]), int(face[1]), int(face[2]), int(face[3])
        if min(fw, fh) < int(MIN_FACE_SIZE_PX * scale):
            raise HTTPException(
                status_code=422,
                detail={"code": "FACE_TOO_SMALL", "message": "Khuôn mặt quá nhỏ. Vui lòng đưa mặt lại gần camera."},
            )

        aligned = align_arcface_112(enhanced_img, face)
        flipped = cv2.flip(aligned, 1)
        blob = cv2.dnn.blobFromImages(
            [aligned, flipped],
            scalefactor=1.0 / 127.5,
            size=(112, 112),
            mean=(127.5, 127.5, 127.5),
            swapRB=True,
        )

        with self.lock:
            self.net.setInput(blob)
            out = self.net.forward()

        emb = l2_normalize(l2_normalize(out[0]) + l2_normalize(out[1]))

        x1, y1 = max(0, fx), max(0, fy)
        x2, y2 = min(ww, fx + fw), min(wh, fy + fh)
        crop = work[y1:y2, x1:x2]
        sharpness = compute_sharpness(crop) if crop.size > 0 else 0.0
        liveness = compute_liveness_score(crop)

        return {
            "embedding": emb,
            "faceX": int(fx / scale),
            "faceY": int(fy / scale),
            "faceW": int(fw / scale),
            "faceH": int(fh / scale),
            "lightingEnhanced": lighting_enhanced,
            "sharpness": sharpness,
            "livenessScore": liveness,
        }

    def match_embedding(self, emb: np.ndarray, exclude_label: int | None = None) -> list[dict]:
        q = l2_normalize(emb)
        scored = []
        with self.lock:
            for label, entry in self.trained.items():
                if exclude_label is not None and label == exclude_label:
                    continue
                c_sim = float(np.dot(q, entry["centroid"]))
                p_sim = float(np.max(entry["prototypes"] @ q))
                combined_sim = 0.55 * c_sim + 0.45 * p_sim
                scored.append(
                    {
                        "label": label,
                        "sim": combined_sim,
                        "centroid_sim": c_sim,
                        "prototype_sim": p_sim,
                    }
                )
        scored.sort(key=lambda x: x["sim"], reverse=True)
        return scored


store = FaceStore()


@app.on_event("startup")
def on_startup():
    store.init_models()
    store.init_db_and_load()


@app.get("/health")
def health():
    with store.lock:
        enrolled = len(store.trained)
    return {
        "status": "ok",
        "engineVersion": ENGINE_VERSION,
        "enrolledSubjects": enrolled,
        "databaseBacked": bool(DATABASE_URL and psycopg2 is not None),
    }


def sim_to_calibrated_distance(sim: float) -> float:
    return round(float(np.clip((1.0 - sim) * 0.35, 0.01, 0.24)), 4)


def sim_to_confidence(sim: float) -> float:
    return round(float(np.clip(50.0 + sim * 55.0, 0.0, 99.9)), 2)


@app.post("/collect", dependencies=[Depends(verify_internal_key)])
def collect_face(req: ImageRequest):
    label = validate_label(req.subjectLabel)
    img = decode_base64_image(req.image)
    info = store.detect_and_embed(img)
    emb = info["embedding"]

    with store.lock:
        items = store.pending.setdefault(label, [])
        if len(items) in (0, 10, 25):
            matches = store.match_embedding(emb, exclude_label=label)
            if matches and matches[0]["sim"] >= ARCFACE_DUP_SIM:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "FACE_DUPLICATE",
                        "message": "Khuôn mặt này đã được đăng ký cho sinh viên khác.",
                        "ownerLabel": matches[0]["label"],
                        "bestDistance": round(1.0 - matches[0]["sim"], 4),
                        "matchedImages": 1,
                    },
                )
        items.append(emb)
        count = len(items)

    return {
        "duplicateStatus": "CLEAR",
        "ownerLabel": None,
        "bestDistance": None,
        "matchedImages": 0,
        "imageCount": count,
        "message": f"Đã thu thập {count}/{MIN_TRAIN_IMAGES} ảnh.",
        "quality": {
            "sharpness": round(info["sharpness"], 2),
            "lightingEnhanced": info["lightingEnhanced"],
        },
    }


@app.post("/collect-batch", dependencies=[Depends(verify_internal_key)])
def collect_face_batch(req: BatchImageRequest):
    label = validate_label(req.subjectLabel)
    if not req.images:
        raise HTTPException(
            status_code=400,
            detail={"code": "INVALID_IMAGE", "message": "Danh sách ảnh trống."},
        )

    batch = req.images[:10]
    accepted = 0
    rejected = 0
    last_err_code = "FACE_NOT_FOUND"
    last_err_msg = "Không phát hiện khuôn mặt trong khung hình."
    last_sharpness = 0.0
    last_lighting = False
    count = 0

    for raw_image in batch:
        try:
            img = decode_base64_image(raw_image)
            info = store.detect_and_embed(img)
        except HTTPException as exc:
            rejected += 1
            if isinstance(exc.detail, dict):
                last_err_code = str(exc.detail.get("code") or last_err_code)
                last_err_msg = str(exc.detail.get("message") or last_err_msg)
            continue

        emb = info["embedding"]
        last_sharpness = info["sharpness"]
        last_lighting = info["lightingEnhanced"]

        with store.lock:
            items = store.pending.setdefault(label, [])
            if len(items) in (0, 10, 25):
                matches = store.match_embedding(emb, exclude_label=label)
                if matches and matches[0]["sim"] >= ARCFACE_DUP_SIM:
                    raise HTTPException(
                        status_code=409,
                        detail={
                            "code": "FACE_DUPLICATE",
                            "message": "Khuôn mặt này đã được đăng ký cho sinh viên khác.",
                            "ownerLabel": matches[0]["label"],
                            "bestDistance": round(1.0 - matches[0]["sim"], 4),
                            "matchedImages": 1,
                        },
                    )
            items.append(emb)
            count = len(items)
            accepted += 1
            if count >= MIN_TRAIN_IMAGES:
                break

    if accepted == 0:
        raise HTTPException(
            status_code=422,
            detail={"code": last_err_code, "message": last_err_msg},
        )

    return {
        "duplicateStatus": "CLEAR",
        "ownerLabel": None,
        "bestDistance": None,
        "matchedImages": 0,
        "imageCount": count,
        "message": f"Đã thu thập {count}/{MIN_TRAIN_IMAGES} ảnh.",
        "quality": {
            "sharpness": round(last_sharpness, 2),
            "lightingEnhanced": last_lighting,
            "accepted": accepted,
            "rejected": rejected,
        },
    }


@app.post("/train/{label}", dependencies=[Depends(verify_internal_key)])
def train_subject(label: int, discard_on_duplicate: bool = True):
    label = validate_label(label)
    with store.lock:
        embeddings = list(store.pending.get(label, []))

    if len(embeddings) < MIN_TRAIN_IMAGES:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "FACE_INSUFFICIENT_IMAGES",
                "message": f"Cần đủ {MIN_TRAIN_IMAGES} ảnh để hoàn tất đăng ký (hiện có {len(embeddings)}).",
            },
        )

    mat = np.stack([l2_normalize(e) for e in embeddings], axis=0)
    raw_centroid = l2_normalize(np.mean(mat, axis=0))
    sims = mat @ raw_centroid
    keep_mask = sims >= float(np.percentile(sims, 15))
    filtered = mat[keep_mask] if np.sum(keep_mask) >= 5 else mat
    centroid = l2_normalize(np.mean(filtered, axis=0))
    prototypes = select_prototypes(list(filtered), k=MAX_PROTOTYPES)

    matches = store.match_embedding(centroid, exclude_label=label)
    dup_status = "CLEAR"
    owner_label = None
    best_dist = None
    if matches:
        top = matches[0]
        if top["sim"] >= ARCFACE_DUP_SIM:
            if discard_on_duplicate:
                with store.lock:
                    store.pending.pop(label, None)
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "FACE_DUPLICATE",
                    "message": "Khuôn mặt trùng với sinh viên đã đăng ký trước đó.",
                    "ownerLabel": top["label"],
                    "bestDistance": round(1.0 - top["sim"], 4),
                    "matchedImages": len(filtered),
                },
            )
        if top["sim"] >= ARCFACE_REVIEW_SIM:
            dup_status = "REVIEW"
            owner_label = top["label"]
            best_dist = round(1.0 - top["sim"], 4)

    count = len(embeddings)
    with store.lock:
        store.trained[label] = {
            "centroid": centroid,
            "prototypes": prototypes,
            "count": count,
        }
        store.pending.pop(label, None)

    store.save_subject_db(label, count, centroid, prototypes)

    return {
        "duplicateStatus": dup_status,
        "ownerLabel": owner_label,
        "bestDistance": best_dist,
        "matchedImages": count,
        "imageCount": count,
        "message": "Đăng ký khuôn mặt thành công.",
        "quality": {"sampleCount": count, "engineVersion": ENGINE_VERSION},
    }


@app.post("/recognize", dependencies=[Depends(verify_internal_key)])
def recognize_face(req: RecognizeRequest):
    t0 = time.perf_counter()
    img = decode_base64_image(req.image)
    info = store.detect_and_embed(img)
    matches = store.match_embedding(info["embedding"])
    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    if not matches:
        return {
            "recognized": False,
            "message": "Chưa có dữ liệu khuôn mặt nào trong hệ thống.",
            "engineVersion": ENGINE_VERSION,
            "latencyMs": latency_ms,
        }

    top = matches[0]
    second_sim = matches[1]["sim"] if len(matches) > 1 else -1.0
    margin = top["sim"] - second_sim

    if top["sim"] < ARCFACE_MATCH_SIM or (len(matches) > 1 and margin < ARCFACE_MARGIN and top["sim"] < 0.65):
        return {
            "recognized": False,
            "message": "Không nhận diện được khuôn mặt phù hợp.",
            "faceX": info["faceX"],
            "faceY": info["faceY"],
            "faceW": info["faceW"],
            "faceH": info["faceH"],
            "engineVersion": ENGINE_VERSION,
            "latencyMs": latency_ms,
            "lightingEnhanced": info["lightingEnhanced"],
        }

    cal_dist = sim_to_calibrated_distance(top["sim"])
    return {
        "recognized": True,
        "subjectLabel": top["label"],
        "confidence": sim_to_confidence(top["sim"]),
        "distance": cal_dist,
        "centroidDistance": round(1.0 - top["centroid_sim"], 4),
        "prototypeDistance": round(1.0 - top["prototype_sim"], 4),
        "faceX": info["faceX"],
        "faceY": info["faceY"],
        "faceW": info["faceW"],
        "faceH": info["faceH"],
        "engineVersion": ENGINE_VERSION,
        "latencyMs": latency_ms,
        "livenessScore": round(info["livenessScore"], 3),
        "lightingEnhanced": info["lightingEnhanced"],
        "message": "Đã phát hiện khuôn mặt",
    }


@app.get("/quality/subject/{label}", dependencies=[Depends(verify_internal_key)])
def subject_quality(label: int):
    label = validate_label(label)
    with store.lock:
        entry = store.trained.get(label)
        pending_count = len(store.pending.get(label, []))
    count = entry["count"] if entry else pending_count
    return {"label": label, "imageCount": count, "isTrained": entry is not None}


@app.delete("/subject/{label}", dependencies=[Depends(verify_internal_key)])
def delete_subject(label: int):
    label = validate_label(label)
    with store.lock:
        existed = (store.trained.pop(label, None) is not None) or (store.pending.pop(label, None) is not None)
    store.delete_subject_db(label)
    return {"deleted": existed, "message": f"Đã xoá dữ liệu khuôn mặt subject_{label}"}


@app.get("/subject/{label}/count", dependencies=[Depends(verify_internal_key)])
def count_subject_faces(label: int):
    label = validate_label(label)
    with store.lock:
        entry = store.trained.get(label)
        if entry:
            return {"count": entry["count"]}
        return {"count": len(store.pending.get(label, []))}


@app.post("/duplicates/scan", dependencies=[Depends(verify_internal_key)])
def scan_duplicates(req: ScanRequest):
    subjects = []
    for item in req.subjects:
        try:
            label = int(item.get("label"))
            sid = int(item.get("id"))
        except (TypeError, ValueError):
            continue
        subjects.append({"label": label, "id": sid, "createdAt": str(item.get("createdAt") or "")})

    subjects.sort(key=lambda x: (x["createdAt"], x["id"]))
    rank = {s["label"]: idx for idx, s in enumerate(subjects)}
    pairs = []
    processed = 0

    with store.lock:
        for s in subjects:
            entry = store.trained.get(s["label"])
            if not entry:
                continue
            processed += 1
            matches = store.match_embedding(entry["centroid"], exclude_label=s["label"])
            for m in matches:
                if m["sim"] < ARCFACE_REVIEW_SIM:
                    break
                owner_rank = rank.get(m["label"])
                if owner_rank is not None and owner_rank < rank[s["label"]]:
                    pairs.append(
                        {
                            "requestLabel": s["label"],
                            "ownerLabel": m["label"],
                            "bestDistance": round(1.0 - m["sim"], 4),
                            "matchedImages": entry["count"],
                        }
                    )

    return {
        "status": "COMPLETED",
        "processed": processed,
        "total": len(subjects),
        "pairs": pairs,
    }
