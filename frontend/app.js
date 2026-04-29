/* app.js — Microplastic Detector frontend logic */

(() => {
  "use strict";

  // ── DOM refs ────────────────────────────────────────────────────────────
  const fileInput      = document.getElementById("fileInput");
  const chooseBtn      = document.getElementById("chooseBtn");
  const analyzeBtn     = document.getElementById("analyzeBtn");
  const uploadArea     = document.getElementById("uploadArea");
  const uploadPlaceholder = document.getElementById("uploadPlaceholder");
  const previewImg     = document.getElementById("previewImg");
  const errorMsg       = document.getElementById("errorMsg");
  const loading        = document.getElementById("loading");
  const resultsCard    = document.getElementById("resultsCard");

  // metrics
  const metricCount    = document.getElementById("metricCount");
  const metricFiber    = document.getElementById("metricFiber");
  const metricFragment = document.getElementById("metricFragment");
  const metricSpherical= document.getElementById("metricSpherical");

  // images
  const originalImg    = document.getElementById("originalImg");
  const detectionImg   = document.getElementById("detectionImg");

  // steps panel
  const stepsToggleBtn = document.getElementById("stepsToggleBtn");
  const stepsPanel     = document.getElementById("stepsPanel");
  const closePanelBtn  = document.getElementById("closePanelBtn");
  const stepsList      = document.getElementById("stepsList");
  const overlay        = document.getElementById("overlay");
  const mainPanel      = document.getElementById("mainPanel");

  // ── API URL (same origin; adjust if backend runs elsewhere) ─────────────
  const API_URL = "/analyze";

  // ── Pipeline step metadata ──────────────────────────────────────────────
  const STEPS = [
    { key: "grayscale",  label: "Stage 1 — Grayscale",    desc: "Convert to grayscale to simplify the image for processing." },
    { key: "clahe",      label: "Stage 2 — CLAHE",         desc: "Contrast Limited Adaptive Histogram Equalization enhances local contrast." },
    { key: "median",     label: "Stage 3 — Median Filter", desc: "Median blur removes salt-and-pepper noise while preserving edges." },
    { key: "threshold",  label: "Stage 4 — Threshold",     desc: "Adaptive Gaussian thresholding segments particles from the background." },
    { key: "morphology", label: "Stage 5 — Morphology",    desc: "Opening removes small noise; closing fills gaps inside particles." },
    { key: "contours",   label: "Stage 6 — Contours",      desc: "Detected outer contours of candidate particle regions (green)." },
  ];

  let currentFile = null;
  let lastResult  = null;
  let panelOpen   = false;

  // ── File selection ───────────────────────────────────────────────────────
  chooseBtn.addEventListener("click", () => fileInput.click());

  uploadArea.addEventListener("click", (e) => {
    if (e.target !== previewImg) fileInput.click();
  });

  fileInput.addEventListener("change", () => {
    if (fileInput.files.length > 0) loadFile(fileInput.files[0]);
  });

  // Drag-and-drop
  uploadArea.addEventListener("dragover", (e) => {
    e.preventDefault();
    uploadArea.classList.add("drag-over");
  });
  uploadArea.addEventListener("dragleave", () => uploadArea.classList.remove("drag-over"));
  uploadArea.addEventListener("drop", (e) => {
    e.preventDefault();
    uploadArea.classList.remove("drag-over");
    const file = e.dataTransfer.files[0];
    if (file) loadFile(file);
  });

  function loadFile(file) {
    if (!file.type.startsWith("image/")) {
      showError("Please select a valid image file (JPEG or PNG).");
      return;
    }
    currentFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      previewImg.src = e.target.result;
      previewImg.classList.remove("hidden");
      uploadPlaceholder.classList.add("hidden");
    };
    reader.readAsDataURL(file);
    analyzeBtn.disabled = false;
    hideError();
    // Reset results
    resultsCard.classList.add("hidden");
    closePanel();
  }

  // ── Analyze ─────────────────────────────────────────────────────────────
  analyzeBtn.addEventListener("click", analyze);

  async function analyze() {
    if (!currentFile) {
      showError("Please select an image first.");
      return;
    }
    hideError();
    setLoading(true);

    const formData = new FormData();
    formData.append("image", currentFile);

    try {
      const response = await fetch(API_URL, { method: "POST", body: formData });
      const data = await response.json();

      if (!response.ok) {
        showError(data.error || `Server error (${response.status}).`);
        return;
      }
      lastResult = data;
      renderResults(data);
    } catch (err) {
      showError("Could not reach the backend. Is the server running?");
    } finally {
      setLoading(false);
    }
  }

  // ── Render results ───────────────────────────────────────────────────────
  function renderResults(data) {
    // Metrics
    metricCount.textContent     = data.particle_count ?? 0;
    metricFiber.textContent     = data.shape_summary?.fiber     ?? 0;
    metricFragment.textContent  = data.shape_summary?.fragment  ?? 0;
    metricSpherical.textContent = data.shape_summary?.spherical ?? 0;

    // Main images
    originalImg.src  = "data:image/png;base64," + data.original;
    detectionImg.src = "data:image/png;base64," + data.detection;

    // Populate steps panel
    buildStepsPanel(data);

    resultsCard.classList.remove("hidden");
    resultsCard.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ── Steps panel ──────────────────────────────────────────────────────────
  function buildStepsPanel(data) {
    stepsList.innerHTML = "";
    STEPS.forEach((step) => {
      if (!data[step.key]) return;
      const item = document.createElement("div");
      item.className = "step-item";
      item.innerHTML = `
        <div class="step-label">${step.label}</div>
        <div class="step-desc">${step.desc}</div>
        <img src="data:image/png;base64,${data[step.key]}" alt="${step.label}" loading="lazy" />
      `;
      stepsList.appendChild(item);
    });
  }

  stepsToggleBtn.addEventListener("click", () => {
    if (!lastResult) return;
    panelOpen ? closePanel() : openPanel();
  });

  closePanelBtn.addEventListener("click", closePanel);
  overlay.addEventListener("click", closePanel);

  function openPanel() {
    panelOpen = true;
    stepsPanel.classList.add("open");
    stepsPanel.setAttribute("aria-hidden", "false");
    overlay.classList.remove("hidden");
    mainPanel.classList.add("shifted");
    document.getElementById("stepsToggleIcon").textContent = "✕";
    document.getElementById("stepsToggleText").textContent = " Hide Steps";
  }

  function closePanel() {
    panelOpen = false;
    stepsPanel.classList.remove("open");
    stepsPanel.setAttribute("aria-hidden", "true");
    overlay.classList.add("hidden");
    mainPanel.classList.remove("shifted");
    document.getElementById("stepsToggleIcon").textContent = "🔍";
    document.getElementById("stepsToggleText").textContent = " See How It Works";
  }

  // ── UI helpers ───────────────────────────────────────────────────────────
  function setLoading(on) {
    loading.classList.toggle("hidden", !on);
    analyzeBtn.disabled = on;
    chooseBtn.disabled  = on;
  }

  function showError(msg) {
    errorMsg.textContent = msg;
    errorMsg.classList.remove("hidden");
  }

  function hideError() {
    errorMsg.classList.add("hidden");
    errorMsg.textContent = "";
  }

})();
