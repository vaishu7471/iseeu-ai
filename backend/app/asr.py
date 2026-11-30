import logging
import os
from functools import lru_cache
from io import BytesIO
from threading import Lock

from fastapi import HTTPException

DEFAULT_TELUGU_MODEL = "ukta-app/whisper-telugu-ct2"
MAX_BYTES = 2 * 1024 * 1024
MAX_SECONDS = 15
SAMPLE_RATE = 16_000
inference = Lock()
logger = logging.getLogger(__name__)


def model_name(language: str) -> str:
    multilingual = os.getenv("ASR_MODEL", "base")
    return os.getenv("ASR_TELUGU_MODEL", DEFAULT_TELUGU_MODEL) if language == "te" else multilingual


@lru_cache(maxsize=2)
def model(name: str):
    from faster_whisper import WhisperModel

    options = {"device": "cpu", "compute_type": "int8", "cpu_threads": 4}
    try:
        return WhisperModel(name, local_files_only=True, **options)
    except Exception:
        return WhisperModel(name, **options)


def decode(audio: bytes):
    import av
    import numpy as np

    pcm = bytearray()
    resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
    try:
        with av.open(BytesIO(audio)) as container:
            if not container.streams.audio:
                raise ValueError("Missing audio stream")
            for frame in container.decode(audio=0):
                for mono in resampler.resample(frame):
                    pcm.extend(mono.to_ndarray().tobytes())
                    if len(pcm) > MAX_SECONDS * SAMPLE_RATE * 2:
                        raise HTTPException(413, "Audio must be at most 15 seconds.")
            for mono in resampler.resample(None):
                pcm.extend(mono.to_ndarray().tobytes())
    except (av.error.FFmpegError, ValueError, EOFError) as error:
        raise HTTPException(422, "Could not decode the recording.") from error
    if len(pcm) > MAX_SECONDS * SAMPLE_RATE * 2:
        raise HTTPException(413, "Audio must be at most 15 seconds.")
    return np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768


def transcribe(audio: bytes, language: str) -> str:
    if not inference.acquire(blocking=False):
        raise HTTPException(429, "The transcriber is busy. Try again shortly.")
    try:
        samples = decode(audio)
        if samples.size < SAMPLE_RATE // 4:
            return ""
        # Telugu script can require substantially more tokens than English.
        options = (
            {"max_new_tokens": 300, "without_timestamps": True, "beam_size": 1, "temperature": 0}
            if language == "te" else {"max_new_tokens": 128}
        )
        try:
            segments, _ = model(model_name(language)).transcribe(
                samples, language=language, task="transcribe", vad_filter=True,
                condition_on_previous_text=False, **options,
            )
            text = " ".join(segment.text.strip() for segment in segments).strip()[:500].strip()
            return text if any(character.isalnum() for character in text) else ""
        except Exception as error:
            logger.exception("Speech transcription failed for language %s", language)
            raise HTTPException(503, "The transcription model is temporarily unavailable.") from error
    finally:
        inference.release()
