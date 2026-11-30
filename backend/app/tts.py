import asyncio
import os
from pathlib import Path
from subprocess import DEVNULL, SubprocessError, run
from tempfile import TemporaryDirectory
from threading import BoundedSemaphore
from time import monotonic

import edge_tts
from aiohttp import ClientError
from edge_tts.exceptions import EdgeTTSException, NoAudioReceived
from fastapi import HTTPException
from starlette.concurrency import run_in_threadpool

MAX_TEXT_LENGTH = 8_000
EDGE_VOICES = ("te-IN-ShrutiNeural", "te-IN-MohanNeural")
EDGE_TIMEOUT = 8
EDGE_RETRY_DELAY = 30
_edge_retry_at = 0.0
_slots = BoundedSemaphore(4)


async def edge_audio(text: str, voice: str) -> bytes:
    audio = bytearray()
    async for chunk in edge_tts.Communicate(text, voice, rate="+0%").stream():
        if chunk["type"] == "audio":
            audio.extend(chunk["data"])
    if not audio:
        raise NoAudioReceived("The voice returned no audio.")
    return bytes(audio)


async def synthesize_telugu(text: str) -> tuple[bytes, str]:
    global _edge_retry_at
    if not _slots.acquire(blocking=False):
        raise HTTPException(503, "Text-to-speech is busy. Try again shortly.")
    try:
        edge_enabled = os.getenv("TTS_EDGE_ENABLED", "true").strip().lower() == "true"
        if edge_enabled and monotonic() >= _edge_retry_at:
            try:
                async with asyncio.timeout(EDGE_TIMEOUT):
                    for voice in EDGE_VOICES:
                        try:
                            return await edge_audio(text, voice), "audio/mpeg"
                        except NoAudioReceived:
                            continue
            except (TimeoutError, ClientError, EdgeTTSException):
                # Recover locally without logging any speech text.
                pass
            _edge_retry_at = monotonic() + EDGE_RETRY_DELAY
        return await run_in_threadpool(offline_audio, text), "audio/wav"
    finally:
        _slots.release()


def offline_audio(text: str) -> bytes:
    try:
        with TemporaryDirectory() as directory:
            output = Path(directory) / "speech.wav"
            run(
                ["espeak-ng", "-v", "te", "-b", "1", "-w", str(output), "--stdin"],
                input=text,
                encoding="utf-8",
                stdout=DEVNULL,
                stderr=DEVNULL,
                timeout=10,
                check=True,
            )
            audio = output.read_bytes()
            if len(audio) <= 44 or not audio.startswith(b"RIFF") or audio[8:12] != b"WAVE":
                raise HTTPException(503, "Telugu audio could not be generated.")
            return audio
    except (OSError, SubprocessError) as error:
        raise HTTPException(503, "Telugu audio could not be generated.") from error
