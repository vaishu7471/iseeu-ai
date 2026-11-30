from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, StringConstraints

from .images import read_image
from . import tts, vision

router = APIRouter(prefix="/api")
Language = Annotated[Literal["te", "en"], Form()]
Photo = Annotated[UploadFile, File()]


@router.get("/health")
async def health():
    return {"status": "ok", "ai_configured": vision.configured()}


async def result(image: UploadFile, language: str, mode: str, question: str = ""):
    answer = await vision.analyze(await read_image(image), mode, language, question)
    return {"answer": answer, "language": language}


@router.post("/analyze")
async def analyze(image: Photo, mode: Annotated[Literal["scene", "objects"], Form()], language: Language = "te"):
    return await result(image, language, mode)


@router.post("/read-text")
async def read_text(image: Photo, language: Language = "te"):
    return await result(image, language, "text")


@router.post("/currency")
async def currency(image: Photo, language: Language = "te"):
    return await result(image, language, "currency")


@router.post("/ask")
async def ask(image: Photo, question: Annotated[str, Form(max_length=500)], language: Language = "te"):
    if not question.strip():
        raise HTTPException(422, "Enter a question about the image.")
    return await result(image, language, "ask", question.strip())


class TeluguSpeech(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=tts.MAX_TEXT_LENGTH)]


@router.post("/tts", response_class=Response, responses={200: {"content": {"audio/mpeg": {}, "audio/wav": {}}}})
async def telugu_speech(request: TeluguSpeech):
    audio, media_type = await tts.synthesize_telugu(request.text)
    return Response(
        audio,
        media_type=media_type,
        headers={"Cache-Control": "no-store", "Content-Language": "te-IN"},
    )
