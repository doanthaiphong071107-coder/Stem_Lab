import subprocess
from pathlib import Path
import os

def run_demucs(input_file: Path, output_dir: Path):
    print("AI is working...")

    env = os.environ.copy()
    env["TORCHAUDIO_BACKEND"] = "soundfile"

    subprocess.run(
        ["demucs", "-n", "htdemucs", "-o", str(output_dir), str(input_file)],
        check=True,
        env=env   # 🔴 THIS IS THE CRITICAL PART
    )
