# API and verification

The React dashboard calls FastAPI through the Vite development proxy or the Nginx container. FastAPI uses Pillow for upload validation and image normalization, then sends the image to the configured provider. The API has a 45-second provider deadline.

| Method and path | Request |
| --- | --- |
| GET /api/health | Returns service status and whether AI settings are present |
| POST /api/analyze | Multipart `image`, `mode` of `scene` or `objects`, optional `language` |
| POST /api/read-text | Multipart `image`, optional `language` |
| POST /api/currency | Multipart `image`, optional `language` |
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
