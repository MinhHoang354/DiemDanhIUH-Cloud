FROM python:3.10-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    FACE_MODEL_DIR=/app/models

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    libglib2.0-0 \
    libgl1 \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

RUN pip install --no-cache-dir \
    fastapi \
    "uvicorn[standard]" \
    pydantic \
    numpy \
    opencv-python-headless \
    psycopg2-binary

RUN mkdir -p /app/models && \
    (curl -fSL -o /app/models/face_detection_yunet_2023mar.onnx \
      "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx" \
     || curl -fSL -o /app/models/face_detection_yunet_2023mar.onnx \
      "https://huggingface.co/opencv/face_detection_yunet/resolve/main/face_detection_yunet_2023mar.onnx") && \
    (curl -fSL -o /app/models/face_recognition_sface_2021dec.onnx \
      "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx" \
     || curl -fSL -o /app/models/face_recognition_sface_2021dec.onnx \
      "https://huggingface.co/opencv/face_recognition_sface/resolve/main/face_recognition_sface_2021dec.onnx") && \
    test $(stat -c%s /app/models/face_detection_yunet_2023mar.onnx) -gt 100000 && \
    test $(stat -c%s /app/models/face_recognition_sface_2021dec.onnx) -gt 10000000

COPY app.py /app/app.py

EXPOSE 10000
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1"]
