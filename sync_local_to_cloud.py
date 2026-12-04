"""One-shot migration tool: copies local MySQL (users, classes, subjects, enrollments,
sessions, attendance_records, schedules, notifications) + ArcFace 512-dim embeddings
from local faces_db into Render PostgreSQL External Database URL."""

import glob
import json
import os
import sys
from pathlib import Path

import cv2
import numpy as np
import psycopg2
import pymysql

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

TABLES_IN_ORDER = [
    "users",
    "class_rooms",
    "subjects",
    "class_enrollments",
    "attendance_sessions",
    "attendance_records",
    "schedules",
    "notifications",
    "notification_recipients",
]


def l2_norm(v: np.ndarray) -> np.ndarray:
    v = np.asarray(v, dtype=np.float32).reshape(-1)
    n = float(np.linalg.norm(v))
    return v / n if n > 1e-12 else v


def select_prototypes(embs: list[np.ndarray], k: int = 5) -> np.ndarray:
    mat = np.stack([l2_norm(e) for e in embs], axis=0)
    if len(mat) <= k:
        return mat
    c = l2_norm(np.mean(mat, axis=0))
    chosen = [int(np.argmax(mat @ c))]
    while len(chosen) < k:
        max_sim = np.max(mat @ mat[chosen].T, axis=1)
        for idx in chosen:
            max_sim[idx] = 2.0
        chosen.append(int(np.argmin(max_sim)))
    return mat[chosen]


def migrate(pg_url: str):
    if pg_url.startswith("postgres://"):
        pg_url = "postgresql://" + pg_url[len("postgres://"):]

    mysql_conn = pymysql.connect(
        host=os.getenv("LOCAL_MYSQL_HOST", "127.0.0.1"),
        port=int(os.getenv("LOCAL_MYSQL_PORT", "3306")),
        user=os.getenv("LOCAL_MYSQL_USER", "root"),
        password=os.getenv("LOCAL_MYSQL_PASS", "123456"),
        database=os.getenv("LOCAL_MYSQL_DB", "face_recognition_db"),
        cursorclass=pymysql.cursors.DictCursor,
    )
    pg_conn = psycopg2.connect(pg_url, sslmode="require")

    try:
        with mysql_conn.cursor() as mcur, pg_conn.cursor() as pcur:
            for table in TABLES_IN_ORDER:
                pcur.execute(
                    "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = %s",
                    (table,),
                )
                pg_cols = {row[0]: row[1] for row in pcur.fetchall()}
                if not pg_cols:
                    print(f"Skip missing PG table: {table}")
                    continue

                mcur.execute(f"SELECT * FROM `{table}`")
                rows = mcur.fetchall()
                if not rows:
                    print(f"{table}: 0 rows")
                    continue

                common_cols = [c for c in rows[0].keys() if c in pg_cols]
                col_list = ", ".join(f'"{c}"' for c in common_cols)
                placeholders = ", ".join(["%s"] * len(common_cols))
                sql = f'INSERT INTO "{table}" ({col_list}) VALUES ({placeholders}) ON CONFLICT DO NOTHING'

                inserted = 0
                for row in rows:
                    vals = []
                    for c in common_cols:
                        v = row[c]
                        if pg_cols[c] == "boolean" and isinstance(v, (int, bytes)):
                            v = bool(int.from_bytes(v, "big") if isinstance(v, bytes) else v)
                        vals.append(v)
                    pcur.execute(sql, vals)
                    inserted += pcur.rowcount

                if "id" in pg_cols:
                    pcur.execute(
                        f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), COALESCE((SELECT MAX(id) FROM \"{table}\"), 1), true)"
                    )
                pg_conn.commit()
                print(f"{table}: synced {inserted}/{len(rows)} rows")

        # Sync ArcFace 512-dim embeddings from local faces_db/subject_*
        model_dir = Path(r"d:\DATN\face-reg\deploy\render-cloud\.test_models")
        yunet = model_dir / "face_detection_yunet_2023mar.onnx"
        arc = model_dir / "w600k_mbf.onnx"
        faces_root = Path(r"d:\DATN\face-reg\face-python-service\faces_db")
        if yunet.exists() and arc.exists() and faces_root.exists():
            det = cv2.FaceDetectorYN.create(str(yunet), "", (320, 320), 0.72, 0.3, 50)
            net = cv2.dnn.readNetFromONNX(str(arc))
            with pg_conn.cursor() as pcur:
                pcur.execute(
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
                for folder in sorted(faces_root.glob("subject_*")):
                    try:
                        label = int(folder.name.removeprefix("subject_"))
                    except ValueError:
                        continue
                    imgs = sorted(folder.glob("*.jpg"))
                    embs = []
                    for img_path in imgs:
                        im = cv2.imread(str(img_path))
                        if im is None:
                            continue
                        h, w = im.shape[:2]
                        det.setInputSize((w, h))
                        _, faces = det.detect(im)
                        if faces is None or len(faces) == 0:
                            continue
                        f = max(faces, key=lambda x: x[2] * x[3])
                        src = f[4:14].reshape(5, 2).astype(np.float32)
                        M, _ = cv2.estimateAffinePartial2D(src, ARCFACE_DST_112, method=cv2.LMEDS)
                        aligned = cv2.warpAffine(im, M, (112, 112), borderValue=0.0) if M is not None else cv2.resize(im, (112, 112))
                        blob = cv2.dnn.blobFromImages([aligned, cv2.flip(aligned, 1)], 1.0 / 127.5, (112, 112), (127.5, 127.5, 127.5), swapRB=True)
                        net.setInput(blob)
                        out = net.forward()
                        embs.append(l2_norm(l2_norm(out[0]) + l2_norm(out[1])))
                    if not embs:
                        continue
                    mat = np.stack(embs, axis=0)
                    centroid = l2_norm(np.mean(mat, axis=0))
                    protos = select_prototypes(embs, k=5)
                    pcur.execute(
                        """
                        INSERT INTO face_embeddings (subject_label, image_count, centroid_json, prototypes_json, updated_at)
                        VALUES (%s, %s, %s, %s, CURRENT_TIMESTAMP)
                        ON CONFLICT (subject_label) DO UPDATE SET
                            image_count = EXCLUDED.image_count,
                            centroid_json = EXCLUDED.centroid_json,
                            prototypes_json = EXCLUDED.prototypes_json,
                            updated_at = CURRENT_TIMESTAMP
                        """,
                        (label, len(embs), json.dumps(centroid.tolist()), json.dumps(protos.tolist())),
                    )
                    print(f"face_embeddings: synced subject_{label} ({len(embs)} images -> ArcFace 512d)")
            pg_conn.commit()
    finally:
        mysql_conn.close()
        pg_conn.close()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python sync_local_to_cloud.py <RENDER_EXTERNAL_POSTGRES_URL>")
        sys.exit(1)
    migrate(sys.argv[1].strip())
