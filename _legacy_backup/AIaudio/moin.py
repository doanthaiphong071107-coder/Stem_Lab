import os
import subprocess
from fastapi import FastAPI, UploadFile, File
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

# Setup folders
UPLOAD_DIR = "uploads"
OUTPUT_DIR = "output"
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(OUTPUT_DIR, exist_ok=True)

@app.post("/process")
async def process_audio(file: UploadFile = File(...)):
    # Save the file you uploaded
    file_path = os.path.join(UPLOAD_DIR, file.filename)
    with open(file_path, "wb") as f:
        f.write(await file.read())

    # Run Demucs AI
    # This command splits the song into: vocals, drums, bass, other
    print("AI is working...")
    subprocess.run(["demucs", "-n", "htdemucs", "-o", OUTPUT_DIR, file_path])
    
    return {"status": "complete", "folder": OUTPUT_DIR}

# Serve the HTML frontend
app.mount("/", StaticFiles(directory=".", html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)