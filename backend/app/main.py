from fastapi import FastAPI

from .routes import router

app = FastAPI(title="ISEEU AI")
app.include_router(router)
