"""Optional local speech processing for the self-hosted profile."""
import io
import json
import os
import shutil
import subprocess
import wave
from functools import lru_cache
from fastapi import HTTPException

@lru_cache(maxsize=1)
def vosk_model(path):
    from vosk import Model
    return Model(path)

def transcribe_wav(raw: bytes) -> str:
    path = os.getenv("VOSK_MODEL_PATH","")
    if not path or not os.path.isdir(path):
        raise HTTPException(503,"Vosk model is not configured")
    try:
        from vosk import KaldiRecognizer
    except ImportError:
        raise HTTPException(503,"Vosk runtime is not installed") from None
    try:
        with wave.open(io.BytesIO(raw),"rb") as stream:
            if stream.getnchannels()!=1 or stream.getsampwidth()!=2 or stream.getframerate()!=16000:
                raise HTTPException(422,"Use mono 16 kHz 16-bit PCM WAV for Vosk")
            if stream.getnframes()>16000*60:
                raise HTTPException(413,"Recording exceeds 60 seconds")
            recognizer=KaldiRecognizer(vosk_model(path),16000)
            parts=[]
            while True:
                chunk=stream.readframes(4000)
                if not chunk:
                    break
                if recognizer.AcceptWaveform(chunk):
                    parts.append(json.loads(recognizer.Result()).get("text",""))
            parts.append(json.loads(recognizer.FinalResult()).get("text",""))
            text=" ".join(p for p in parts if p).strip()
    except (wave.Error, EOFError):
        raise HTTPException(422,"Invalid WAV recording") from None
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503,"Vosk transcription unavailable") from None
    if not text:
        raise HTTPException(422,"No speech recognized")
    return text

def synthesize(text: str) -> bytes:
    executable=shutil.which("espeak-ng")
    if not executable:
        raise HTTPException(503,"eSpeak NG is not installed")
    try:
        # Pass user text via stdin, never as a command or a shell expression.
        result=subprocess.run([executable,"--stdout","--stdin","-v","en"],
                              input=text.encode("utf-8"),capture_output=True,
                              timeout=15,check=True)
    except (OSError,subprocess.SubprocessError):
        raise HTTPException(503,"Read-aloud synthesis unavailable") from None
    return result.stdout
