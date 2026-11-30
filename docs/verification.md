# API and verification

The React dashboard calls FastAPI through the Vite development proxy or the Nginx container. FastAPI uses Pillow for upload validation and image normalization, then sends the image to the configured provider. The API has a 45-second provider deadline.

| Method and path | Request |
| --- | --- |
| GET /api/health | Returns service status and whether AI settings are present |
| POST /api/analyze | Multipart `image`, `mode` of `scene` or `objects`, optional `language` |
| POST /api/read-text | Multipart `image`, optional `language` |
| POST /api/currency | Multipart `image`, optional `language` |
| POST /api/transcribe | Multipart `audio` and required `language` (`en` or `te`). Returns JSON with `transcript` and `language`. Clips are limited to 2 MiB and 15 seconds. |
| POST /api/tts | JSON body with `text` of 1 to 8,000 characters. Returns an Edge MP3 (`audio/mpeg`) or local WAV (`audio/wav`), with `Cache-Control: no-store`. |
| POST /api/ask | Multipart `image`, `question` up to 500 characters, optional `language` |

Language accepts `te` (default) or `en`. A successful request returns JSON with `answer` and `language`. Validation and provider errors return non-2xx statuses. A health request does not call the upstream provider.

```sh
curl -sS -F 'image=@photo.jpg' -F 'mode=scene' -F 'language=te' http://localhost:8080/api/analyze
```

## Demo device checks

1. Start Compose with the example settings. Confirm both services are healthy and an analysis attempt explains that AI is unconfigured.
2. Add active credentials and try a printed label and a general scene. Verify the response language and the text fallback.
3. Check a sample Indian note, including a blurry view. Verify the warning appears in text and in read-aloud when speech is available.
4. Check Telugu and English microphone commands on the target browser. Deny camera and microphone permissions once to exercise upload and typing fallbacks.
5. Use keyboard-only navigation and a device screen reader such as TalkBack, VoiceOver, or NVDA. Check the skip link, focus visibility, and announcements during loading, success, and errors.
6. Save a trusted contact, reload, confirm the call link opens the dialer, then remove the number.

## Telugu audio on Ubuntu Chrome

Chrome may expose no Telugu native voices on Ubuntu. ISEEU AI sends Telugu text to its backend, which uses the open-source `edge-tts` client for Microsoft Edge’s online speech service. It tries `te-IN-ShrutiNeural` first at the voice’s normal speaking rate. If that voice returns no audio, it tries `te-IN-MohanNeural`. Network errors and an eight-second online deadline fall back to eSpeak NG, with a short delay before trying Edge again. If the backend is unavailable, the browser can use a compatible native voice. [Chromium Linux speech implementation](https://chromium.googlesource.com/chromium/src/+/HEAD/content/browser/speech/tts_linux.cc) · [Edge TTS client](https://github.com/rany2/edge-tts)

The Edge endpoint is unofficial and requires no app API key or paid subscription. It may throttle requests or change without notice. It receives the text being spoken, which may include OCR or sensitive content. It receives no photos, microphone recordings, or OpenRouter secrets as part of TTS. Set `TTS_EDGE_ENABLED=false` in `.env` and run `docker compose up -d --wait` to use server-local eSpeak NG exclusively for the TTS endpoint. [eSpeak NG voice list](https://github.com/espeak-ng/espeak-ng/blob/master/docs/languages.md)

Build the stack with `docker compose up --build --wait`. The endpoint can be exercised without vision credentials.

```sh
curl --fail-with-body -sS http://localhost:8080/api/tts \
  -H 'Content-Type: application/json' \
  -d '{"text":"నమస్కారం. ఇది తెలుగు ధ్వని పరీక్ష."}' \
  --output /tmp/iseeu-telugu-audio \
  --write-out 'HTTP %{http_code} %{content_type} (%{size_download} bytes)\n'
```

1. Check for `audio/mpeg` with Edge enabled and `audio/wav` with it disabled. The browser plays either format.
2. Analyze a Telugu photo in Ubuntu Chrome with read-aloud enabled. Listen for pronunciation and conversational pace at 1×. Use the keyboard to select 0.75×, 1.25×, and 1.5×. Check that changes to speed do not generate a new request.
3. Try **Read / repeat** and **Stop audio**, including during download. Switch languages during playback and verify English still uses the browser voice.
4. With a screen reader, verify the speech speed control is labeled and that playback errors are announced when browser autoplay is blocked or synthesis fails.

The live Edge catalog listed both voices, and each produced MP3 audio. The rebuilt Compose stack returned HTTP 200 with a 24 kHz MP3 through Nginx. With networking disabled, the backend returned HTTP 200 with a 22.05 kHz WAV.

These browser listening and assistive-technology checks are separate from the live endpoint and automated tests. [Chrome autoplay policy](https://developer.chrome.com/blog/autoplay)

## English and Telugu microphone recognition

Open the app on HTTPS or on loopback, for example `http://localhost:8080` on the demo computer. A phone accessing the app over a plain HTTP LAN address needs an HTTPS deployment for microphone and camera access. Select **English** (`en-IN`) or **తెలుగు** (`te-IN`), allow microphone access for the site, and speak after the listening status appears. If access is denied, reset the browser's site permission and check the OS microphone permission and input settings. The OS input meter should move while you speak.

- With no image selected, ask “What is on the table?” or “బల్లపై ఏముంది?” Confirm that the transcript appears, the camera captures a frame, and the response is read aloud. Ask another question and confirm it uses the same image. Capture a new photo to change the scene.
- Try “Take a photo” and “ఫోటో తీయండి” to replace the image, “Read text” and “అక్షరాలను చదువు” to invoke OCR, and “Close camera” and “కెమెరా ఆపండి” to close the camera.
- Try silence, denied permission, a disconnected input, an unavailable speech service, and stopping during recognition. Confirm the microphone can be started again. With read-aloud enabled, start the microphone during playback and verify that the app stops its speech before listening. Check status, transcript, and error announcements with the demo device's screen reader.

The browser may send audio to its own recognition service. If browser recognition fails and the microphone is available, the app can open a fresh recording. Select **Record speech** to use the app's recorder directly. Speak when the recording status appears, then select **Finish recording** or wait for the ten-second limit. The app releases the microphone before transcription and routes the returned text through the same question and command workflow.

The recorder sends the clip over the app connection to FastAPI. Faster-Whisper transcribes it on the server CPU in INT8 mode. The app does not retain clips or send them to Hugging Face. Hugging Face supplies the public model files. A recognized question and selected image still go to the configured vision provider, and Telugu read-aloud uses the synthesis service described above.

Compose uses multilingual Whisper `base` for English (145 MB weights) and a Telugu-tuned Whisper `small` checkpoint for Telugu (248 MB weights). Each is downloaded on first use and kept in the `whisper-cache` Docker volume across container rebuilds. For a demo, download the model in advance, then run one recording to load the model into the service process. `ASR_MODEL` and `ASR_TELUGU_MODEL` can point to other CTranslate2-compatible models. Setting both to `base` shares one download, with lower Telugu accuracy. [Faster-Whisper CPU INT8 and model loading](https://github.com/SYSTRAN/faster-whisper)

```sh
docker compose exec -T backend python -c 'import os; from faster_whisper.utils import download_model; download_model(os.environ["ASR_MODEL"]); download_model(os.environ["ASR_TELUGU_MODEL"])'
curl --fail-with-body -F 'audio=@sample.wav;type=audio/wav' -F 'language=te' http://localhost:8080/api/transcribe
```

The server handles one transcription at a time. A busy transcriber or a cold model download can require a retry. Use a quiet room and a short utterance. Compare the displayed transcript with what you said before relying on the answer.

A local Compose smoke benchmark used five human-recorded FLEURS development clips per language, encoded as WebM/Opus. After normalizing case and punctuation, English word error rate was 14.7% with a 2.13 s median endpoint request, and Telugu word error rate was 21.2% with a 10.81 s median. The recordings ranged from 3.84 to 7.98 seconds. Request timings exclude recording time, the initial weight download, vision inference and TTS. This small sample does not establish accuracy for noisy rooms, conversational questions, or all accents. Some longer Telugu sentences lost their endings. [FLEURS dataset and recording methodology](https://huggingface.co/datasets/google/fleurs)

### Diagnose a quiet microphone

In Ubuntu Sound settings, select the USB device under Input and watch the input level while speaking. `wpctl status` shows the default source, and `wpctl get-volume @DEFAULT_AUDIO_SOURCE@` reports the software gain and mute state. A single 00% meter reading during a pause cannot establish a hardware fault.

In the app, allow microphone permission, choose **Record speech**, and confirm the **Recorded from** label and **Microphone input level** while speaking. Browser permission may be needed before device names appear. Choose the USB entry under **Microphone input** and record again to use that exact device. Selecting a named device routes listening through the recorder. The meter reads the same stream that MediaRecorder encodes. Several quiet samples produce a local silent-recording error without an upload. When audio reaches the server but no speech is recognized, the app reports that separately.

Errors use the screen-reader alert region as their only announcement channel. App read-aloud continues for status updates and answers.
