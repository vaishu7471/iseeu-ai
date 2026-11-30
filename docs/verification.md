# API and verification

The React dashboard calls FastAPI through the Vite development proxy or the Nginx container. FastAPI uses Pillow for upload validation and image normalization, then sends the image to the configured provider. The API has a 45-second provider deadline.

| Method and path | Request |
| --- | --- |
| GET /api/health | Returns service status and whether AI settings are present |
| POST /api/analyze | Multipart `image`, `mode` of `scene` or `objects`, optional `language` |
| POST /api/read-text | Multipart `image`, optional `language` |
| POST /api/currency | Multipart `image`, optional `language` |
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
