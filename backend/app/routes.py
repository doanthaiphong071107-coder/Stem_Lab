from fastapi import APIRouter, UploadFile, File, HTTPException
from pathlib import Path
import uuid
import shutil

from app.audio_service import run_demucs
from app.file_utils import UPLOAD_DIR, OUTPUT_DIR

router = APIRouter()

@router.post("/process")
async def process_audio(file: UploadFile = File(...)):
    job_id = uuid.uuid4().hex

    # Save uploaded file
    input_path = UPLOAD_DIR / f"{job_id}{Path(file.filename).suffix}"
    with open(input_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    # Run Demucs
    run_demucs(input_path, OUTPUT_DIR)

    job_folder = OUTPUT_DIR / "htdemucs" / job_id

    if not job_folder.exists():
        raise HTTPException(status_code=500, detail="Processing failed")

    stems = [p.stem for p in job_folder.glob("*.wav")]

    return {
        "job_id": job_id,
        "stems": stems
    }
@router.get("/jobs/{job_id}")
def list_stems(job_id: str):
    job_folder = OUTPUT_DIR / "htdemucs" / job_id

    if not job_folder.exists():
        raise HTTPException(status_code=404, detail="Job not found")

    stems = [p.stem for p in job_folder.glob("*.wav")]

    return {
        "job_id": job_id,
        "stems": stems
    }
from fastapi.responses import FileResponse

@router.get("/download/{job_id}/{stem}")
def download_stem(job_id: str, stem: str):
    file_path = OUTPUT_DIR / "htdemucs" / job_id / f"{stem}.wav"

    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")

    return FileResponse(
        path=file_path,
        media_type="audio/wav",
        filename=f"{stem}.wav"
    )
