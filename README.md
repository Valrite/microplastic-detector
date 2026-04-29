# 🔬 Microplastic Detector

A web-based demo application for detecting microplastic particles in microscopic
water-sample images using Digital Image Processing.

---

## Features

| Feature | Details |
|---|---|
| Image upload | Drag-and-drop or file picker (JPEG / PNG) |
| Detection pipeline | Grayscale → CLAHE → Median filter → Adaptive threshold → Morphology → Contours |
| Results view | Original image · Annotated detection image · Particle count · Shape summary |
| "See How It Works" | Slide-out panel with every intermediate stage image + 1-line explanation |
| Shape classification | Fiber · Fragment · Spherical (heuristic: aspect ratio + circularity) |
| Responsive UI | Works on desktop and mobile |

---

## Folder Structure

```
microplastic-detector/
├── backend/
│   ├── app.py            # Flask API (upload + /analyze endpoint)
│   ├── pipeline.py       # OpenCV image-processing pipeline
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── Dockerfile
├── docker-compose.yml
└── README.md
```

---

## Quick Start

### Option A — Docker (recommended)

```bash
# Build and start (one command)
docker compose up --build

# Then open:
open http://localhost:5000
```

> Requires [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine + Compose plugin).

---

### Option B — Local (pip + Flask)

**Prerequisites:** Python 3.9+

```bash
# 1. Install dependencies
pip install -r backend/requirements.txt

# 2. Start the server
python backend/app.py

# 3. Open the app
open http://localhost:5000
```

The Flask server also serves the `frontend/` folder at `/`, so no separate
web server is needed.

---

## API Reference

### `GET /health`

Returns `{"status": "ok"}` — useful for readiness checks.

### `POST /analyze`

**Request:** `multipart/form-data` with field `image` (JPEG or PNG).

**Response JSON:**

```jsonc
{
  "original":       "<base64 PNG>",  // original uploaded image
  "grayscale":      "<base64 PNG>",  // pipeline stage 1
  "clahe":          "<base64 PNG>",  // pipeline stage 2
  "median":         "<base64 PNG>",  // pipeline stage 3
  "threshold":      "<base64 PNG>",  // pipeline stage 4
  "morphology":     "<base64 PNG>",  // pipeline stage 5
  "contours":       "<base64 PNG>",  // pipeline stage 6 (visualization)
  "detection":      "<base64 PNG>",  // final annotated image
  "particle_count": 42,
  "shape_summary":  { "fiber": 10, "fragment": 20, "spherical": 12 },
  "particles": [
    {
      "area": 312.5,
      "aspect_ratio": 1.2,
      "circularity": 0.85,
      "bbox": [x, y, w, h],
      "shape": "spherical"
    }
    // …one entry per detected particle
  ]
}
```

**Error responses:**

| HTTP | Reason |
|------|--------|
| 400  | No `image` field, or empty filename |
| 422  | File could not be decoded as an image |

---

## Processing Pipeline

```
BGR image
    │
    ├─ 1. Grayscale conversion
    ├─ 2. CLAHE contrast enhancement  (clip=2.5, tile=8×8)
    ├─ 3. Median blur  (k=5)
    ├─ 4. Adaptive Gaussian threshold  (block=35, C=4)
    ├─ 5. Morphological opening + closing  (ellipse 3×3, 2 iterations each)
    └─ 6. Contour detection (external contours)
             │
             └─ Filter by: min area 50 px², max area 50 000 px²,
                           max aspect ratio 10, min circularity 0.05
             └─ Classify:
                  • aspect_ratio ≥ 3.0          → fiber
                  • circularity  ≥ 0.70          → spherical
                  • otherwise                    → fragment
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `5000` | TCP port the Flask server listens on |

---

## License

MIT
