# Microplastic Detector — single-stage Docker image
# Serves the Flask API (which also serves the static frontend) on port 5000.

FROM python:3.11-slim

# ── System dependencies for OpenCV ──────────────────────────────────────────
RUN apt-get update && apt-get install -y --no-install-recommends \
        libgl1 \
        libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# ── App structure ────────────────────────────────────────────────────────────
WORKDIR /app
COPY backend/requirements.txt ./requirements.txt

# ── Python dependencies ──────────────────────────────────────────────────────
RUN pip install --no-cache-dir -r requirements.txt

# ── Copy source ──────────────────────────────────────────────────────────────
COPY backend/ ./backend/
COPY frontend/ ./frontend/

# ── Expose & run ─────────────────────────────────────────────────────────────
EXPOSE 5000
ENV PYTHONUNBUFFERED=1
CMD ["python", "backend/app.py"]
