const API_BASE = "";

let audioContext = null;
let pollInterval = null;
let currentJobId = null;

const fileInput = document.getElementById("audio-file");
const selectBtn = document.getElementById("select-btn");
const uploadBtn = document.getElementById("upload-btn");
const progressBar = document.getElementById("progress-bar");
const statusText = document.getElementById("status-text");
const stemsContainer = document.getElementById("stems-container");

selectBtn.addEventListener("click", () => {
  fileInput.click();
});

fileInput.addEventListener("change", () => {
  if (fileInput.files.length > 0) {
    uploadBtn.disabled = false;
    statusText.textContent = fileInput.files[0].name;
  }
});

uploadBtn.addEventListener("click", uploadAudio);

function initAudioContext() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
}

async function uploadAudio() {
  const file = fileInput.files[0];
  if (!file) return;

  resetUI();
  initAudioContext();

  const formData = new FormData();
  formData.append("file", file);

  try {
    const res = await fetch(`${API_BASE}/process`, {
      method: "POST",
      body: formData
    });

    if (!res.ok) throw new Error("Upload failed");

    const data = await res.json();
    currentJobId = data.job_id;

    statusText.textContent = "Processing…";
    startPolling(currentJobId);

  } catch (err) {
    alert("Upload failed");
  }
}

function startPolling(jobId) {
  stopPolling();
  pollInterval = setInterval(() => pollJob(jobId), 1000);
}

function stopPolling() {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}

async function pollJob(jobId) {
  try {
    const res = await fetch(`${API_BASE}/jobs/${jobId}`);

    if (res.status === 404) {
      stopPolling();
      handleExpiredJob();
      return;
    }

    if (!res.ok) throw new Error();

    const data = await res.json();

    if (typeof data.progress === "number") {
      progressBar.style.width = `${Math.min(100, data.progress)}%`;
    }

    if (data.status === "done") {
      stopPolling();
      loadStems(jobId);
    }

  } catch {
    stopPolling();
    handleExpiredJob();
  }
}

function loadStems(jobId) {
  stemsContainer.innerHTML = "";
  statusText.textContent = "Loading stems…";

  const stems = ["vocals", "drums", "bass", "other"];

  for (const stem of stems) {
    const url = `${API_BASE}/download/${jobId}/${stem}`;
    createStemPlayer(stem, url);
  }

  statusText.textContent = "Separation complete";
}

function createStemPlayer(name, url) {
  const wrapper = document.createElement("div");
  wrapper.className = "stem";

  const label = document.createElement("div");
  label.textContent = name;

  const audio = document.createElement("audio");
  audio.src = url;
  audio.controls = true;

  const source = audioContext.createMediaElementSource(audio);
  const gainNode = audioContext.createGain();
  source.connect(gainNode).connect(audioContext.destination);

  const volume = document.createElement("input");
  volume.type = "range";
  volume.min = 0;
  volume.max = 2;
  volume.step = 0.01;
  volume.value = 1;
  volume.addEventListener("input", () => {
    gainNode.gain.value = volume.value;
  });

  wrapper.appendChild(label);
  wrapper.appendChild(audio);
  wrapper.appendChild(volume);
  stemsContainer.appendChild(wrapper);
}

function handleExpiredJob() {
  resetUI();
  alert("Job expired due to server restart. Please upload again.");
}

function resetUI() {
  stopPolling();
  progressBar.style.width = "0%";
  statusText.textContent = "Idle";
  stemsContainer.innerHTML = "";
  uploadBtn.disabled = true;
}