# ISEEU AI

**Your Voice. Your Vision.**

ISEEU AI is a bilingual visual assistant for **blind and low-vision individuals**. Take a photo or upload one, choose a task, and get an answer in English or Telugu that you can read or hear.

[Features](#implemented-features) · [Architecture](#system-architecture) · [Quick start](#docker-compose-setup) · [Verification](#verification) · [Privacy and safety](#privacy-and-safety)

## Problem and solution

Labels, signs, and objects often carry information that is easiest to obtain by sight. A person may want to read a package label or identify what's on a table without asking someone nearby. An interface that requires precise visual interaction or assumes English can add friction to that task.

ISEEU AI brings camera capture, photo upload, and image questions into one web interface. It offers keyboard, touch, and voice input, with both text output and optional read-aloud. A person can choose the specific information they need, such as the text on a label or a brief description of a scene.

## Implemented features

| Feature | What it does |
| --- | --- |
| Describe Scene | Requests a short description of the setting and salient visible details, aiming for two to four sentences. |
| Identify Objects | Requests relevant visible object names, one per line. |
| Read Text | Requests a transcription in the original script and reading order. A localized message appears when no text is readable. |
| Ask AI | Answers a specific question about the photo using visible evidence. |
| Check Currency | Estimates the denomination of an Indian banknote or coin and displays a verification warning. |
| Camera and uploads | Captures a still frame or accepts JPEG, PNG, and WebP images up to 8 MB. |
| Voice commands and feedback | After the microphone is activated, a supported command can capture and analyze a frame. The app can speak camera, capture, progress, and error feedback. |
| Answer playback | Presents cleaned plain text for display and speech, with repeat, stop, and automatic read-aloud controls. |
| Trusted contact | Saves a number on the current browser and opens the device dialer from a call link where supported. |

### English and Telugu

English is the first-visit default. The **English / తెలుగు** toggle localizes the interface, updates the document language, and saves the preference in browser storage. The app sends the chosen language with every analysis request. The prompts request conversational prose and preserve relevant brand names and quoted text as printed. Read Text preserves the source language and script.

Speech recognition and playback request `en-IN` or `te-IN`. Telugu playback uses Microsoft Edge’s online neural voice when available, with Shruti first and Mohan as a backup. The backend falls back to local eSpeak NG if Edge is unavailable. If the backend cannot be reached, playback can use a compatible browser voice. English uses browser-native speech. **Speech speed** offers 0.75×–1.5×, with 1× as the default. Select **Read / repeat** if the browser blocks autoplay. Playback errors are announced through a live status region and the answer remains on screen.

### Accessibility

- A skip link and visible focus indicators support keyboard navigation.
- Native buttons, a labeled language radio group, labeled fields, and large touch targets support keyboard and touch input.
- Live status and alert regions announce progress, results, and errors. Automatic speech can be turned off while using a screen reader.
- Upload, task buttons, and typed questions provide a path through the workflow when camera or speech access is unavailable.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Web interface | React, TypeScript, Vite, Tailwind CSS, Lucide |
| Browser capabilities | MediaDevices camera capture, Canvas, Web Speech API, localStorage |
| API and image processing | Python, FastAPI, Uvicorn, Pillow, HTTPX, Edge TTS for Telugu synthesis, eSpeak NG for offline fallback |
| Vision inference | OpenRouter through the OpenAI-compatible Chat Completions client. Optional direct Gemini support. |
| Serving and verification | Docker Compose, Nginx, Node test runner, ESLint, TypeScript, pytest |

## System architecture

```mermaid
flowchart LR
    User["User"] --> UI["React web app"]
    Camera["Camera or photo upload"] --> UI
    UI <-->|"Microphone recognition and read-aloud"| Speech["Browser speech APIs"]
    UI -->|"Recorded speech"| ASR["FastAPI and Faster-Whisper"]
    UI <-->|"Language preference and trusted contact"| Storage["Browser localStorage"]
    UI <-->|"Same-origin /api requests"| Proxy["Vite dev proxy or Nginx"]
    Proxy <-->|"Multipart request and JSON response"| API["FastAPI"]
    API --> Pillow["Pillow validates and normalizes the image"]
    Pillow --> Provider["OpenRouter vision model"]
    Provider -->|"Model answer"| API
    API <-->|"Telugu text and MP3"| Edge["Microsoft Edge online speech"]
    API <-->|"Telugu text and WAV on fallback"| TTS["Local eSpeak NG"]
```

The browser sends the image, selected language, and task to FastAPI. Pillow validates and re-encodes the image before the backend forwards it to the configured provider. Provider credentials stay in the backend environment. The browser prepares the returned text for display and read-aloud.

## Application workflow

```mermaid
flowchart TD
    Start["Choose English or Telugu"] --> Input{"How will you start?"}
    Input -->|"Keyboard or touch"| Manual["Upload a photo or use the camera, then choose a task"]
    Input -->|"Voice"| Voice["Activate the microphone and say a task or question"]
    Manual --> Submit["Submit photo and selected language"]
    Voice --> Image["Use the selected photo or capture a camera frame"]
    Image --> Submit
    Submit --> Result{"Did analysis succeed?"}
    Result -->|"Yes"| Text["Show the result and offer read-aloud"]
    Result -->|"No"| Error["Show a localized error and offer spoken feedback"]
```

For a demo, use a photo of a label you have permission to share, select **Read Text**, and compare the transcription with the original. Try **Ask AI** on the same photo with a specific question. To try voice input, activate the microphone and say “Read text” or “అక్షరాలను చదువు”.

## Repository structure

```text
.
├── frontend/
│   ├── src/               # UI, localized copy, voice commands and answer cleanup
│   ├── tests/             # Frontend unit tests
│   └── nginx.conf         # Production serving and API proxy
├── backend/
│   ├── app/               # FastAPI routes, image normalization and provider client
│   └── tests/             # API tests with mocked provider responses
├── docs/
│   └── verification.md   # API reference and device test checklist
├── docker-compose.yml
└── .env.example           # Credential-free environment template
```

## Prerequisites

- **Docker setup** requires Docker Engine or Docker Desktop with Docker Compose.
- **Local development** requires Node.js 24, npm, and Python 3.12.
- **Live analysis** requires an OpenRouter API key and access to a model that accepts image input through Chat Completions.
- **Camera and voice** require browser permissions and compatible device support. Use localhost for local camera access or HTTPS when opening the app from another device.

## Docker Compose setup

From the repository root, verify that Docker Compose is installed, then create the local configuration if needed. Keep any existing credentials. On Linux or macOS, restrict both credential files to the current user.

```sh
docker compose version
(umask 077; test -f .env || cp .env.example .env)
chmod 600 .env
if test -f .env.save; then chmod 600 .env.save; fi
docker compose up -d --build --wait
docker compose ps
curl -fsS http://127.0.0.1:8080/api/health
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080) and grant camera or microphone access when prompted. Compose publishes the app on loopback only. If the default port is occupied, set `APP_PORT` in `.env` and use the new port in the browser and health check. The example starts with AI analysis disabled. Follow the OpenRouter configuration below to enable analysis. The backend image includes Edge TTS and eSpeak NG. Set `TTS_EDGE_ENABLED=false` in `.env` and run `docker compose up -d --wait` to keep Telugu synthesis on the server.

### First-run speech models

Faster-Whisper downloads each model on first use. The default English model uses about 145 MB of weights and the Telugu model about 248 MB. The first download requires internet access and may take longer than the initial recording request. Starting Compose and passing its health checks does not preload the models. Download both before an offline or time-limited demo.

```sh
docker compose exec -T backend python -c 'import os; from faster_whisper.utils import download_model; download_model(os.environ["ASR_MODEL"]); download_model(os.environ["ASR_TELUGU_MODEL"])'
```

The named `whisper-cache` volume keeps downloaded weights across container rebuilds and ordinary `docker compose down`. Removing the volume requires downloading the models again. After preloading, make one short recording in each language to load the model into memory. See the [speech verification guide](docs/verification.md#english-and-telugu-microphone-recognition) for details.

Stop the demo with `docker compose down`.

### Future public deployment

Before exposing the app beyond the local machine, deploy it behind **HTTPS**, require **authentication** for the API, and enforce **request and concurrency rate limits** for vision, transcription, and synthesis. The current Compose stack is a local demo and does not implement those public-deployment controls.

## OpenRouter configuration

For a new setup, edit the root `.env` locally. Replace the following placeholders with your own key and the exact ID of an image-capable model you can access. If the project is already configured, keep your existing values. [OpenRouter API reference](https://openrouter.ai/docs/api_reference/overview)

```dotenv
AI_PROVIDER=openai
OPENAI_BASE_URL=https://openrouter.ai/api/v1
OPENAI_API_KEY=YOUR_OPENROUTER_API_KEY
AI_MODEL=YOUR_IMAGE_CAPABLE_MODEL_ID
```

The app uses `AI_PROVIDER=openai` and `OPENAI_API_KEY` for its OpenAI-compatible client. In this configuration, the credential is an OpenRouter key. After editing a Compose setup, run `docker compose up -d --wait` to apply the settings.

The health endpoint reports `ai_configured: true` when the required settings are present. Live key validity, model access, quota, and image support require a real analysis request.

## Local installation

Run these commands from the repository root.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
npm --prefix frontend ci
```

For offline Telugu fallback during non-Docker development, install `espeak-ng` on the machine running FastAPI (for example, `sudo apt install espeak-ng` on Ubuntu).

Start FastAPI in one terminal. For live analysis, first export the provider settings in this terminal or load your own trusted, shell-compatible `.env` as shown in the comments.

```sh
# Optional for live analysis when .env is configured
# set -a
# . ./.env
# set +a
.venv/bin/python -m uvicorn --app-dir backend app.main:app --reload --port 8000
```

Start Vite in a second terminal.

```sh
npm --prefix frontend run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite forwards `/api` to FastAPI on port 8000.

## Verification

### Automated checks run for this submission

| Check | Actual result | Scope |
| --- | --- | --- |
| Frontend unit tests | **25 passed** | Bilingual recognition and commands, recorded audio and silence handling, response formatting, playback and retries |
| Backend pytest suite | **36 passed** | Image and audio validation, vision and transcription request handling, provider failures and TTS |
| Frontend lint, TypeScript, and Vite production build | **Passed** | Static checks and production compilation |
| Docker Telugu TTS smoke tests | **Passed** | Rebuilt Compose returned Edge MP3 through Nginx. The backend returned an eSpeak WAV with networking disabled. |
| Docker Compose configuration and health | **Passed** | Credential-free configuration validation and both services healthy after rebuild |

```sh
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run build
(cd backend && ../.venv/bin/python -m pytest -q)
docker compose --env-file .env.example config --quiet
```

### Pending device and live-provider testing

Human-recorded English and Telugu clips were replayed through MediaRecorder and transcribed by Faster-Whisper. Confirm live speech and screen-reader announcements on the intended demo device. Vision and speech output quality vary with the model, recording conditions, and available browser voices. [API reference and device test checklist](docs/verification.md)

## Social impact

ISEEU AI aims to give blind and low-vision people another way to access visual information on their own terms. Everyday examples include reading a package label, identifying items on a desk, and asking a focused question about a photo. English and Telugu support lets users choose a more familiar language for the interface and answers. These are intended benefits. User studies are still needed to measure usefulness and independence in practice.

## Current limitations

- Inference needs connectivity and a configured provider. Model access, rate limits, and latency can affect availability.
- Speech recognition depends on browser support and permissions. Microphone access requires HTTPS or localhost. If the browser recognizer fails, the app can record a new clip and transcribe it on the application server with Faster-Whisper. Select **Record speech** to use the recorder directly. The app includes typed questions and task controls. Native synthesis depends on available voices. The Edge integration uses an unofficial client without an availability guarantee. It may be rate-limited, changed, or discontinued. The offline voice sounds more robotic, and all playback is subject to browser policy.
- The fallback recorder captures up to 10 seconds per clip. The server processes one transcription at a time. Longer Telugu phrases can lose their endings.
- The assistant analyzes still images. Poor lighting, blur, occlusion, or framing can reduce accuracy.
- Generated answers and transcriptions can contain errors. Telugu fluency varies with the configured model and has yet to be evaluated with native speakers.

## Future enhancements

- Co-design and test the workflow with blind and low-vision participants, including Telugu speakers.
- Evaluate real-device speech, screen-reader navigation, and permission recovery across browsers.
- Explore on-device OCR for routine text reading and photo-quality feedback before analysis.
- Build a consented evaluation set for scene descriptions, printed text, and Indian currency to track accuracy over time.

## Privacy and safety

- Analysis sends the selected image and, when applicable, the question to the configured AI provider. Pillow re-encodes the image without its original metadata before forwarding. Avoid submitting sensitive images. OpenRouter's downstream providers have their own data handling and retention practices. Review the account and selected provider settings before using personal content. [OpenRouter privacy policy](https://openrouter.ai/privacy)
- The browser may send microphone audio to its speech service. The Faster-Whisper fallback sends a short recording to the app server for CPU transcription. The app does not retain those recordings or send them to the model download service. When Edge TTS is enabled, the backend sends the text to be spoken to Microsoft’s online speech service. That text can include transcribed or private content. The speech request contains no image, microphone recording, or OpenRouter credentials. Set `TTS_EDGE_ENABLED=false` to keep synthesis on the backend with eSpeak NG. The selected language and trusted contact number are saved in the browser. The app has no account system or application database.
- Keep provider credentials in the backend environment. `.env`, `.env.save`, and common private-key and credential files are ignored by Git. Keep local credential files at mode `600` on Unix. `.env.example` uses empty credential fields.
- AI can miss hazards or misread text. Keep using usual mobility aids and judgment. Confirm currency denominations independently. The model is instructed to avoid authenticity judgments, navigation directions, and face identification.
