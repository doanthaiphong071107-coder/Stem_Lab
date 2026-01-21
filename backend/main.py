from fastapi import FastAPI, UploadFile, File, Request
from fastapi.responses import HTMLResponse, FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pathlib import Path
import uuid
import shutil
import threading
import time
import subprocess

app = FastAPI()

PROJECT_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR = PROJECT_ROOT / "frontend"
STORAGE_DIR = PROJECT_ROOT / "storage"

STORAGE_DIR.mkdir(exist_ok=True)

app.mount("/frontend", StaticFiles(directory=FRONTEND_DIR), name="frontend")
templates = Jinja2Templates(directory=FRONTEND_DIR)

jobs = {}


@app.get("/", response_class=HTMLResponse)
async def index(request: Request):
    return templates.TemplateResponse("index.html", {"request": request})


@app.post("/process")
async def process_audio(file: UploadFile = File(...)):
    job_id = str(uuid.uuid4())
    job_dir = STORAGE_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)

    input_path = job_dir / file.filename
    with open(input_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    jobs[job_id] = {
        "status": "processing",
        "stems": []
    }

    threading.Thread(
        target=run_demucs,
        args=(job_id, input_path),
        daemon=True
    ).start()

    return {"job_id": job_id}

def run_demucs(job_id: str, input_path: Path):
    try:
        output_dir = STORAGE_DIR / job_id / "stems"

        command = [
            "demucs",
            "-n", "htdemucs",
            "-o", str(output_dir),
            str(input_path)
        ]

        subprocess.run(command, check=True)

        model_dir = output_dir / "htdemucs"
        track_dir = next(model_dir.iterdir())

        stems = {
            "vocals": track_dir / "vocals.wav",
            "drums":  track_dir / "drums.wav",
            "bass":   track_dir / "bass.wav",
            "other":  track_dir / "other.wav"
        }

        jobs[job_id]["status"] = "completed"
        jobs[job_id]["stems"] = stems

    except Exception as e:
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["error"] = str(e)

@app.get("/jobs/{job_id}")
async def job_status(job_id: str):
    if job_id not in jobs:
        return JSONResponse({"status": "not_found"}, status_code=404)
    return jobs[job_id]


@app.get("/download/{job_id}/{stem}")
async def download_stem(job_id: str, stem: str):
    if job_id not in jobs:
        return JSONResponse({"error": "job not found"}, status_code=404)

    if jobs[job_id]["status"] != "completed":
        return JSONResponse({"error": "job not completed"}, status_code=400)

    stem_path = jobs[job_id]["stems"].get(stem)
    if not stem_path or not stem_path.exists():
        return JSONResponse({"error": "stem not found"}, status_code=404)

    return FileResponse(
        stem_path,
        media_type="audio/wav",
        filename=f"{stem}.wav"
    )