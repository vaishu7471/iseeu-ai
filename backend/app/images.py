from io import BytesIO

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps

MAX_BYTES = 8 * 1024 * 1024
FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}


def normalize(raw: bytes, mime: str) -> bytes:
    with Image.open(BytesIO(raw), formats=list(FORMATS)) as source:
        if FORMATS[source.format] != mime or source.width * source.height > 24_000_000:
            raise ValueError("Invalid format or dimensions")
        if getattr(source, "is_animated", False):
            raise ValueError("Animated image")
        image = ImageOps.exif_transpose(source).convert("RGB")
        image.thumbnail((2560, 2560))
        output = BytesIO()
        image.save(output, "JPEG", quality=92)
        return output.getvalue()


async def read_image(upload: UploadFile) -> bytes:
    if upload.content_type not in FORMATS.values():
        raise HTTPException(415, "Choose a JPEG, PNG, or WebP image.")
    raw = await upload.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "Choose an image smaller than 8 MB.")
    from starlette.concurrency import run_in_threadpool

    try:
        return await run_in_threadpool(normalize, raw, upload.content_type)
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as error:
        raise HTTPException(422, "The image is invalid, animated, or too large in pixel dimensions.") from error
