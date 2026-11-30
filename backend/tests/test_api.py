from io import BytesIO

import httpx
import pytest
from httpx import AsyncClient
from PIL import Image

from app.main import app
from app import vision

pytestmark = pytest.mark.anyio


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def client():
    async with AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://testserver") as api:
        yield api


@pytest.fixture
def photo():
    output = BytesIO()
    Image.new("RGB", (24, 24)).save(output, "PNG")
    return {"image": ("photo.png", output.getvalue(), "image/png")}


async def test_health_and_unconfigured(client, photo, monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "disabled")
    assert (await client.get("/api/health")).json() == {"status": "ok", "ai_configured": False}
    response = await client.post("/api/analyze", files=photo, data={"mode": "scene"})
    assert response.status_code == 503
    assert "not configured" in response.json()["detail"]


@pytest.mark.parametrize(("file", "status"), [
    (("fake.png", b"not an image", "image/png"), 422),
    (("fake.txt", b"text", "text/plain"), 415),
    (("large.png", b"x" * (8 * 1024 * 1024 + 1), "image/png"), 413),
])
async def test_invalid_images(client, file, status):
    assert (await client.post("/api/read-text", files={"image": file})).status_code == status


@pytest.mark.parametrize(("route", "form"), [
    ("ask", {"question": "  "}),
    ("ask", {"question": "x" * 501}),
    ("analyze", {"mode": "unknown"}),
    ("currency", {"language": "unknown"}),
])
async def test_invalid_form(client, route, form, photo):
    assert (await client.post(f"/api/{route}", files=photo, data=form)).status_code == 422


@pytest.mark.parametrize(("provider", "route", "form"), [
    ("gemini", "read-text", {}),
    ("openai", "read-text", {"language": "en"}),
    ("openai", "ask", {"question": "What do you see?", "language": "en"}),
    ("openai", "analyze", {"mode": "objects"}),
    ("gemini", "analyze", {"mode": "scene", "language": "en"}),
    ("openai", "analyze", {"mode": "scene", "language": "te"}),
    ("gemini", "currency", {}),
])
async def test_provider_request_and_answer(client, provider, route, form, photo, monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", provider)
    monkeypatch.setenv("AI_MODEL", "test-model")
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setenv("OPENAI_BASE_URL", "https://example.test/v1")

    def handler(request):
        import json

        body = json.loads(request.content)
        language = "English" if form.get("language") == "en" else "Telugu"
        instructions = body["systemInstruction"]["parts"][0]["text"] if provider == "gemini" else body["messages"][0]["content"]
        expected_task = {
            "read-text": "Return only extracted visible text verbatim",
            "ask": "Answer the specific question directly",
            "analyze": "Return only relevant visible object names" if form.get("mode") == "objects" else "two to four short sentences",
            "currency": "Identify the likely Indian banknote or coin",
        }
        assert expected_task[route] in instructions
        assert "without Markdown" in instructions
        if route == "read-text":
            assert "original language, script, and reading order" in instructions
            assert "unreadable characters" in instructions and "NO_READABLE_TEXT" in instructions
            assert "Respond in" not in instructions
        else:
            assert f"Respond in natural, conversational {language}" in instructions
            assert "original spelling and script" in instructions
            if language == "Telugu":
                assert "సహజంగా మాట్లాడే తెలుగులో" in instructions
                assert "invented words" in instructions
        if provider == "gemini":
            assert request.url.path.endswith("/test-model:generateContent")
            assert request.headers["x-goog-api-key"] == "test-key"
            assert body["contents"][0]["parts"][1]["inlineData"]["mimeType"] == "image/jpeg"
            return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "Provider answer"}]}}]})
        assert str(request.url) == "https://example.test/v1/chat/completions"
        assert request.headers["authorization"] == "Bearer test-key"
        assert body["messages"][1]["content"][1]["image_url"]["url"].startswith("data:image/jpeg;base64,")
        if "question" in form:
            assert body["messages"][1]["content"][0]["text"] == form["question"]
        return httpx.Response(200, json={"choices": [{"message": {"content": "Provider answer"}}]})

    intercept(monkeypatch, handler)
    response = await client.post(f"/api/{route}", files=photo, data=form)
    assert response.json() == {"answer": "Provider answer", "language": form.get("language", "te")}


@pytest.mark.parametrize(("provider_text", "answer"), [
    ("OPEN 24/7\nస్వాగతం", "OPEN 24/7\nస్వాగతం"),
    ("NO_READABLE_TEXT", ""),
])
async def test_read_text_preserves_script_and_handles_no_text(client, photo, monkeypatch, provider_text, answer):
    monkeypatch.setenv("AI_PROVIDER", "openai")
    monkeypatch.setenv("AI_MODEL", "test-model")
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setenv("OPENAI_BASE_URL", "https://example.test/v1")
    intercept(monkeypatch, lambda request: httpx.Response(
        200, json={"choices": [{"message": {"content": provider_text}}]}
    ))

    response = await client.post("/api/read-text", files=photo, data={"language": "te"})
    assert response.status_code == 200
    assert response.json() == {"answer": answer, "language": "te"}


def intercept(monkeypatch, handler):
    original = httpx.AsyncClient
    monkeypatch.setattr(vision.httpx, "AsyncClient",
                        lambda **kwargs: original(transport=httpx.MockTransport(handler), **kwargs))


@pytest.mark.parametrize(("failure", "status", "message"), [
    (403, 502, "denied access"),
    (429, 429, "quota"),
    (200, 502, "usable answer"),
    (None, 504, "too long"),
])
async def test_provider_failures(client, failure, status, message, photo, monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "openai")
    monkeypatch.setenv("AI_MODEL", "test-model")
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")

    def handler(request):
        if failure is None:
            raise httpx.ReadTimeout("test", request=request)
        return httpx.Response(failure, json={}, headers={"Retry-After": "12"} if failure == 429 else {})

    intercept(monkeypatch, handler)
    response = await client.post("/api/analyze", files=photo, data={"mode": "scene"})
    assert response.status_code == status
    assert message in response.json()["detail"]
    if failure == 429:
        assert response.headers["Retry-After"] == "12"


async def test_telugu_tts_returns_wav_without_caching(client, monkeypatch):
    from app import tts

    async def synthesize(text):
        assert text == "నమస్కారం"
        return b"RIFF-test-WAVE", "audio/wav"

    monkeypatch.setattr(tts, "synthesize_telugu", synthesize)
    response = await client.post("/api/tts", json={"text": " నమస్కారం "})
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/wav"
    assert response.headers["content-language"] == "te-IN"
    assert response.headers["cache-control"] == "no-store"
    assert response.content == b"RIFF-test-WAVE"


@pytest.mark.parametrize("body", [{}, {"text": " "}, {"text": "x" * 8001}])
async def test_telugu_tts_rejects_invalid_input(client, body):
    assert (await client.post("/api/tts", json=body)).status_code == 422


async def test_telugu_tts_handles_missing_engine(client, monkeypatch):
    from app import tts

    monkeypatch.setenv("TTS_EDGE_ENABLED", "false")

    def unavailable(*args, **kwargs):
        raise FileNotFoundError

    monkeypatch.setattr(tts, "run", unavailable)
    response = await client.post("/api/tts", json={"text": "నమస్కారం"})
    assert response.status_code == 503


async def test_telugu_tts_passes_utf8_as_stdin_to_fixed_voice(client, monkeypatch):
    from pathlib import Path

    from app import tts

    monkeypatch.setenv("TTS_EDGE_ENABLED", "false")

    def run_engine(command, **kwargs):
        assert command[:6] == ["espeak-ng", "-v", "te", "-b", "1", "-w"]
        assert command[-1] == "--stdin"
        assert kwargs["input"] == "నమస్కారం"
        assert kwargs["encoding"] == "utf-8"
        assert kwargs["timeout"] == 10
        Path(command[6]).write_bytes(b"RIFF1234WAVE" + bytes(100))

    monkeypatch.setattr(tts, "run", run_engine)
    response = await client.post("/api/tts", json={"text": "నమస్కారం"})
    assert response.status_code == 200
    assert response.content.startswith(b"RIFF")


@pytest.mark.parametrize("use_mohan", [False, True])
async def test_telugu_tts_prefers_shruti_and_uses_mohan_if_she_returns_no_audio(client, monkeypatch, use_mohan):
    from app import tts

    voices = []

    async def edge_audio(text, voice):
        assert text == "నమస్కారం"
        voices.append(voice)
        if use_mohan and voice == "te-IN-ShrutiNeural":
            raise tts.NoAudioReceived("No audio for requested voice")
        return b"test MP3"

    monkeypatch.setenv("TTS_EDGE_ENABLED", "true")
    monkeypatch.setattr(tts, "_edge_retry_at", 0.0)
    monkeypatch.setattr(tts, "edge_audio", edge_audio)
    response = await client.post("/api/tts", json={"text": "నమస్కారం"})
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/mpeg"
    assert response.headers["cache-control"] == "no-store"
    assert response.content == b"test MP3"
    expected = ["te-IN-ShrutiNeural", "te-IN-MohanNeural"] if use_mohan else ["te-IN-ShrutiNeural"]
    assert voices == expected


@pytest.mark.parametrize("fails_by_timeout", [False, True])
async def test_telugu_tts_network_failure_falls_back_and_skips_repeated_online_attempts(client, monkeypatch, fails_by_timeout):
    import asyncio

    from app import tts

    attempts = []

    async def edge_audio(text, voice):
        attempts.append(voice)
        if fails_by_timeout:
            await asyncio.Event().wait()
        raise tts.ClientError("Service unavailable")

    monkeypatch.setenv("TTS_EDGE_ENABLED", "true")
    monkeypatch.setattr(tts, "_edge_retry_at", 0.0)
    monkeypatch.setattr(tts, "EDGE_TIMEOUT", 0.01)
    monkeypatch.setattr(tts, "edge_audio", edge_audio)
    monkeypatch.setattr(tts, "offline_audio", lambda text: b"test WAV")
    for _ in range(2):
        response = await client.post("/api/tts", json={"text": "నమస్కారం"})
        assert response.status_code == 200
        assert response.headers["content-type"] == "audio/wav"
        assert response.content == b"test WAV"
    assert attempts == ["te-IN-ShrutiNeural"]


async def test_transcribe_passes_recording_and_language(client, monkeypatch):
    from app import asr

    def transcribe(data, language):
        assert data == b"recording"
        assert language == "te"
        return "ఇది ఏమిటి?"

    monkeypatch.setattr(asr, "transcribe", transcribe)
    response = await client.post(
        "/api/transcribe", files={"audio": ("question.webm", b"recording", "audio/webm")},
        data={"language": "te"},
    )
    assert response.status_code == 200
    assert response.json() == {"transcript": "ఇది ఏమిటి?", "language": "te"}


@pytest.mark.parametrize(("content", "mime", "language", "status"), [
    (b"", "audio/webm", "en", 422),
    (b"bad", "image/png", "en", 415),
    (b"bad", "audio/webm", "fr", 422),
    (b"x" * (2 * 1024 * 1024 + 1), "audio/webm", "en", 413),
])
async def test_transcribe_rejects_invalid_upload(client, content, mime, language, status):
    response = await client.post(
        "/api/transcribe", files={"audio": ("recording", content, mime)},
        data={"language": language},
    )
    assert response.status_code == status
