"""FastAPI application entrypoint for the ARQAU MVP.

Keep this entrypoint self-contained: the release branch intentionally contains
only the middleware and support modules required by the deployed MVP.
"""

import asyncio
from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect

from app.core import database
from app.api.v1 import api_router
from app.config import get_settings
from app.core.body_limit import BodyLimitMiddleware
from app.models import Base
from app.services.email_service import run_worker, stop_worker

settings = get_settings()

# Stable Vercel alias for the investor/demo release branch. Unlike a
# deployment-specific preview hostname, this alias remains constant across
# commits, so browser requests keep passing CORS after each preview deploy.
PREVIEW_CORS_ORIGINS = (
    "https://arqau-git-release-v10-demo-rauanserikov77-9300s-projects.vercel.app",
    "https://arqau-cnw17slq4-rauanserikov77-9300s-projects.vercel.app",
)
allowed_cors_origins = list(dict.fromkeys([
    *settings.cors_origins_list,
    *PREVIEW_CORS_ORIGINS,
]))

logging.basicConfig(
    level=logging.INFO if settings.environment == "production" else logging.DEBUG,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("arqau.api")


async def require_schema() -> None:
    """Without tables the server would start, look healthy and fail on every request."""
    async with database.engine.connect() as conn:
        present = await conn.run_sync(lambda sync: set(inspect(sync).get_table_names()))
    if missing := sorted(set(Base.metadata.tables) - present):
        raise RuntimeError(
            f"The database has no table {', '.join(missing)}. "
            "In the backend folder run: python -m alembic upgrade head"
        )


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker, stop = None, asyncio.Event()
    try:
        # Alembic alone manages the schema. In production it runs before Uvicorn.
        if settings.environment != "production":
            await require_schema()

        if not settings.openai_api_key:
            logger.warning("OPENAI_API_KEY is not set; AI endpoints will use their configured fallback.")
        if settings.environment == "production" and settings.email_provider != "resend":
            logger.warning("EMAIL_PROVIDER is not set to resend; invitations and notifications are not sent.")
        worker = asyncio.create_task(run_worker(stop))
        yield
    finally:
        if worker:
            await stop_worker(worker, stop)
        await database.dispose_engine()


app = FastAPI(title="ARQAU API", version="0.1.0", lifespan=lifespan)

# Reject oversized request payloads before CORS/auth/route processing.
app.add_middleware(BodyLimitMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_cors_origins,
    # Vercel assigns a new hostname to each Preview deployment. Restrict the
    # regex to this project's Preview hostname pattern so chat preflight
    # requests keep working across redeploys without opening CORS globally.
    allow_origin_regex=r"^https://arqau-[a-z0-9-]+-rauanserikov77-9300s-projects\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/health/live")
async def health_live():
    return {"status": "ok"}


app.include_router(api_router)
