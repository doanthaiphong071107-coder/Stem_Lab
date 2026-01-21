const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

const fileInput = document.getElementById("audio-file");
const selectBtn = document.getElementById("select-btn");
const uploadBtn = document.getElementById("upload-btn");
const progressBar = document.getElementById("progress-bar");
const statusText = document.getElementById("status-text");
const stemsContainer = document.getElementById("stems-container");

let selectedFile = null;

selectBtn.onclick = () => fileInput.click();

fileInput.onchange = () => {
  selectedFile = fileInput.files[0];
  if (!selectedFile) return;
  statusText.textContent = selectedFile.name;
  uploadBtn.disabled = false;
};

uploadBtn.onclick = () => {
  if (!selectedFile) {
    statusText.textContent = "Please select a file first";
    return;
  }

  uploadBtn.disabled = true;
  progressBar.style.width = "0%";
  statusText.textContent = "Uploading…";

  const formData = new FormData();
  formData.append("file", selectedFile);

  const xhr = new XMLHttpRequest();
  xhr.open("POST", "/process");

  xhr.upload.onprogress = e => {
    if (e.lengthComputable) {
      progressBar.style.width = (e.loaded / e.total * 100) + "%";
    }
  };

  xhr.onload = () => {
    if (xhr.status !== 200) {
      statusText.textContent = "Upload failed";
      uploadBtn.disabled = false;
      return;
    }
    const { job_id } = JSON.parse(xhr.responseText);
    statusText.textContent = "Processing…";
    pollJob(job_id);
  };

  xhr.send(formData);
};

function pollJob(jobId) {
  const timer = setInterval(async () => {
    const res = await fetch(`/jobs/${jobId}`);
    const data = await res.json();

    if (data.status === "completed") {
      clearInterval(timer);
      progressBar.style.width = "100%";
      statusText.textContent = "Done";
      renderStems(jobId);
    }

    if (data.status === "failed") {
      clearInterval(timer);
      statusText.textContent = "Processing failed";
      uploadBtn.disabled = false;
    }
  }, 1000);
}

function renderStems(jobId) {
  stemsContainer.innerHTML = "";

  const stems = [
    { name: "vocals", label: "V", cls: "vocals" },
    { name: "drums",  label: "D", cls: "drums" },
    { name: "bass",   label: "B", cls: "bass" },
    { name: "other",  label: "O", cls: "other" }
  ];

  stems.forEach(stem => {
    const row = document.createElement("div");
    row.className = "stem-row";

    row.innerHTML = `
      <div class="stem-icon ${stem.cls}">${stem.label}</div>
      <div class="stem-main">
        <canvas class="spectrogram" width="800" height="80"></canvas>
        <div class="controls">
          <button class="play-btn">▶</button>
          <input type="range" class="volume" min="0" max="1" step="0.01" value="1">
          <input type="range" class="timeline" min="0" max="1" step="0.001" value="0">
          <span class="time">0:00 / 0:00</span>
          <div class="speed-control">
            <input type="range" min="0.25" max="2" step="0.01" value="1">
            <span>1.00×</span>
          </div>
        </div>
      </div>
      <a class="download-btn" href="/download/${jobId}/${stem.name}">⬇</a>
    `;

    stemsContainer.appendChild(row);
    setupStem(row, jobId, stem.name);
  });
}

function setupStem(row, jobId, stemName) {
  const audio = new Audio(`/download/${jobId}/${stemName}`);
  audio.crossOrigin = "anonymous";

  const source = audioCtx.createMediaElementSource(audio);
  const analyser = audioCtx.createAnalyser();
  const gain = audioCtx.createGain();

  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.8;

  source.connect(analyser);
  analyser.connect(gain);
  gain.connect(audioCtx.destination);

  const canvas = row.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const data = new Uint8Array(analyser.frequencyBinCount);

  function draw() {
    requestAnimationFrame(draw);
    analyser.getByteFrequencyData(data);

    ctx.drawImage(canvas, -1, 0);
    ctx.fillStyle = "black";
    ctx.fillRect(canvas.width - 1, 0, 1, canvas.height);

    let avg = data.reduce((a, b) => a + b, 0) / data.length;
    const h = (avg / 255) * canvas.height;
    const hue = 240 - (avg / 255) * 240;

    ctx.fillStyle = `hsl(${hue},100%,50%)`;
    ctx.fillRect(canvas.width - 1, canvas.height - h, 1, h);
  }

  draw();

  const playBtn = row.querySelector(".play-btn");
  const volume = row.querySelector(".volume");
  const timeline = row.querySelector(".timeline");
  const timeLabel = row.querySelector(".time");
  const speed = row.querySelector(".speed-control input");
  const speedLabel = row.querySelector(".speed-control span");

  const fmt = s => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  audio.onloadedmetadata = () => {
    timeline.max = audio.duration;
    timeLabel.textContent = `0:00 / ${fmt(audio.duration)}`;
  };

  audio.ontimeupdate = () => {
    timeline.value = audio.currentTime;
    timeLabel.textContent = `${fmt(audio.currentTime)} / ${fmt(audio.duration)}`;
  };

  timeline.oninput = () => {
    audio.currentTime = timeline.value;
  };

  playBtn.onclick = async () => {
    if (audioCtx.state === "suspended") await audioCtx.resume();
    if (audio.paused) {
      audio.play();
      playBtn.textContent = "⏸";
    } else {
      audio.pause();
      playBtn.textContent = "▶";
    }
  };

  volume.oninput = e => gain.gain.value = e.target.value;

  speed.oninput = e => {
    audio.playbackRate = e.target.value;
    speedLabel.textContent = `${(+e.target.value).toFixed(2)}×`;
  };
}