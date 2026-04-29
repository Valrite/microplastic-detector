"""
pipeline.py — Microplastic detection image-processing pipeline.

Stages
------
1. Grayscale conversion
2. CLAHE contrast enhancement
3. Median filtering (noise removal)
4. Adaptive Gaussian thresholding
5. Morphological opening + closing
6. Contour detection & visualization

After contour detection, particles are filtered by area / aspect-ratio /
circularity and classified as fiber, fragment or spherical.
"""

import math
import cv2
import numpy as np


# ---------------------------------------------------------------------------
# Tuneable parameters
# ---------------------------------------------------------------------------
CLAHE_CLIP = 2.5
CLAHE_TILE = (8, 8)
MEDIAN_KSIZE = 5
ADAPT_BLOCK = 35
ADAPT_C = 4
MORPH_KERNEL = (3, 3)
OPEN_ITER = 2
CLOSE_ITER = 2
MIN_AREA = 50
MAX_AREA = 50_000
MAX_ASPECT_RATIO = 10.0
MIN_CIRCULARITY = 0.05


# ---------------------------------------------------------------------------
# Shape classification heuristic
# ---------------------------------------------------------------------------

def _classify(aspect_ratio: float, circularity: float) -> str:
    """Return 'fiber', 'spherical', or 'fragment'."""
    if aspect_ratio >= 3.0:
        return "fiber"
    if circularity >= 0.70:
        return "spherical"
    return "fragment"


# ---------------------------------------------------------------------------
# Main pipeline function
# ---------------------------------------------------------------------------

def run_pipeline(img_bgr: np.ndarray) -> dict:
    """
    Run the full detection pipeline on a BGR image.

    Returns
    -------
    dict with keys:
        original        – base-64 PNG of original BGR image
        grayscale       – base-64 PNG (stage 1)
        clahe           – base-64 PNG (stage 2)
        median          – base-64 PNG (stage 3)
        threshold       – base-64 PNG (stage 4)
        morphology      – base-64 PNG (stage 5)
        contours        – base-64 PNG (stage 6 visualization)
        detection       – base-64 PNG (final annotated image)
        particle_count  – int
        shape_summary   – dict  {fiber: int, fragment: int, spherical: int}
        particles       – list of dicts (area, aspect_ratio, circularity, bbox, shape)
    """

    # -- Stage 0: keep original ------------------------------------------
    original = img_bgr.copy()

    # -- Stage 1: Grayscale ----------------------------------------------
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)

    # -- Stage 2: CLAHE --------------------------------------------------
    clahe = cv2.createCLAHE(clipLimit=CLAHE_CLIP, tileGridSize=CLAHE_TILE)
    clahe_img = clahe.apply(gray)

    # -- Stage 3: Median filter ------------------------------------------
    median_img = cv2.medianBlur(clahe_img, MEDIAN_KSIZE)

    # -- Stage 4: Adaptive threshold -------------------------------------
    thresh = cv2.adaptiveThreshold(
        median_img,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV,
        ADAPT_BLOCK,
        ADAPT_C,
    )

    # -- Stage 5: Morphological opening + closing ------------------------
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, MORPH_KERNEL)
    opened = cv2.morphologyEx(thresh, cv2.MORPH_OPEN, kernel, iterations=OPEN_ITER)
    morph = cv2.morphologyEx(opened, cv2.MORPH_CLOSE, kernel, iterations=CLOSE_ITER)

    # -- Stage 6: Contour detection --------------------------------------
    contours, _ = cv2.findContours(morph, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    # Build a color visualization of all raw contours
    contour_vis = cv2.cvtColor(morph, cv2.COLOR_GRAY2BGR)
    cv2.drawContours(contour_vis, contours, -1, (0, 255, 0), 1)

    # -- Filtering & feature extraction ----------------------------------
    particles = []
    for cnt in contours:
        area = cv2.contourArea(cnt)
        if area < MIN_AREA or area > MAX_AREA:
            continue

        x, y, w, h = cv2.boundingRect(cnt)
        aspect_ratio = max(w, h) / max(min(w, h), 1)
        if aspect_ratio > MAX_ASPECT_RATIO:
            continue

        perimeter = cv2.arcLength(cnt, True)
        circularity = (4 * math.pi * area / (perimeter ** 2)) if perimeter > 0 else 0.0
        if circularity < MIN_CIRCULARITY:
            continue

        shape = _classify(aspect_ratio, circularity)
        particles.append(
            dict(
                area=round(float(area), 2),
                aspect_ratio=round(float(aspect_ratio), 3),
                circularity=round(float(circularity), 3),
                bbox=[int(x), int(y), int(w), int(h)],
                shape=shape,
            )
        )

    # -- Annotated detection image ---------------------------------------
    detection = original.copy()
    color_map = {
        "fiber":     (0, 165, 255),   # orange
        "spherical": (0, 255, 0),     # green
        "fragment":  (255, 0, 0),     # blue
    }
    for p in particles:
        x, y, w, h = p["bbox"]
        color = color_map.get(p["shape"], (255, 255, 255))
        cv2.rectangle(detection, (x, y), (x + w, y + h), color, 2)
        cv2.putText(
            detection,
            p["shape"],
            (x, max(y - 4, 12)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.4,
            color,
            1,
        )

    # -- Shape summary ---------------------------------------------------
    shape_summary = {"fiber": 0, "fragment": 0, "spherical": 0}
    for p in particles:
        shape_summary[p["shape"]] += 1

    # -- Encode all images to base-64 PNG --------------------------------
    def _b64(img_array: np.ndarray) -> str:
        import base64
        # Convert grayscale to BGR for consistent rendering
        if img_array.ndim == 2:
            img_array = cv2.cvtColor(img_array, cv2.COLOR_GRAY2BGR)
        ok, buf = cv2.imencode(".png", img_array)
        if not ok:
            return ""
        return base64.b64encode(buf).decode("utf-8")

    return {
        "original":       _b64(original),
        "grayscale":      _b64(gray),
        "clahe":          _b64(clahe_img),
        "median":         _b64(median_img),
        "threshold":      _b64(thresh),
        "morphology":     _b64(morph),
        "contours":       _b64(contour_vis),
        "detection":      _b64(detection),
        "particle_count": len(particles),
        "shape_summary":  shape_summary,
        "particles":      particles,
    }
