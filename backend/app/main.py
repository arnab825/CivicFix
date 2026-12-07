from contextlib import asynccontextmanager
import logging
import os
import time
from urllib.parse import urlparse
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api.v1 import (
    analytics,
    assignments,
    auth,
    departments,
    government,
    issues,
    ml,
    notifications,
    users,
)
from app.core.config import get_settings
from app.core.database import Base, engine

settings = get_settings()

# Ensure tables exist in local dev SQLite; production uses Alembic migrations
Base.metadata.create_all(bind=engine)

logger = logging.getLogger("civicfix")


def _db_label() -> str:
    url = settings.DATABASE_URL
    if url.startswith("sqlite"):
        return f"SQLite -> {url.split('///')[-1]}"
    parsed = urlparse(url)
    host = parsed.hostname or "localhost"
    port = parsed.port or 5432
    db_name = parsed.path.lstrip("/") or "postgres"
    provider = "Supabase PostgreSQL" if "supabase" in host else "PostgreSQL"
    return f"{provider} -> {host}:{port}/{db_name}"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db_status = "connected"
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        db_status = f"error ({exc})"

    is_dev = settings.ENVIRONMENT == "development"
    host = os.getenv("HOST", "127.0.0.1" if is_dev else "0.0.0.0")
    port = os.getenv("PORT", "8000")
    display_host = "localhost" if (is_dev and host in {"127.0.0.1", "0.0.0.0"}) else host
    base_url = (
        os.getenv("PUBLIC_URL") or os.getenv("RENDER_EXTERNAL_URL") or f"http://{display_host}:{port}"
    ).rstrip("/")
    label = "Local" if is_dev else "URL"

    print(
        f"\n  \033[1;32mCivicFix API\033[0m  \033[90m({settings.ENVIRONMENT})\033[0m\n"
        f"  \033[32m->\033[0m  {label}:{' ' * (9 - len(label))}\033[36m{base_url}\033[0m\n"
        f"  \033[32m->\033[0m  API:      \033[36m{base_url}{settings.API_V1_PREFIX}\033[0m\n"
        f"  \033[32m->\033[0m  Docs:     \033[36m{base_url}/docs\033[0m\n"
        f"  \033[32m->\033[0m  Database: \033[36m{_db_label()}\033[0m [{db_status}]\n",
        flush=True,
    )
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="CivicFix: Smart Public Issue Reporting and Resolution Platform API",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    start = time.perf_counter()
    path = request.url.path
    if request.url.query:
        path = f"{path}?{request.url.query}"

    try:
        response = await call_next(request)
    except Exception as exc:
        elapsed_ms = (time.perf_counter() - start) * 1000
        print(
            f"  \033[31mERR\033[0m {request.method} {path} \033[31m500\033[0m in {elapsed_ms:.0f}ms - {exc}",
            flush=True,
        )
        logger.exception("Unhandled error on %s %s", request.method, path)
        raise

    elapsed_ms = (time.perf_counter() - start) * 1000
    status = response.status_code
    color = "\033[32m" if status < 300 else "\033[33m" if status < 500 else "\033[31m"
    print(
        f"  {color}{request.method}\033[0m {path} {color}{status}\033[0m in {elapsed_ms:.0f}ms",
        flush=True,
    )
    return response


@app.get("/", tags=["Health"])
def root() -> dict[str, str]:
    return {
        "service": settings.APP_NAME,
        "version": "1.0.0",
        "environment": settings.ENVIRONMENT,
        "status": "running",
        "health": "/health",
        "docs": "/docs",
        "api_prefix": settings.API_V1_PREFIX,
    }


@app.get("/health", tags=["Health"])
def health_check() -> JSONResponse:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return JSONResponse(
            status_code=status.HTTP_200_OK,
            content={
                "status": "ok",
                "environment": settings.ENVIRONMENT,
                "database": "connected",
            },
        )
    except Exception:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "degraded",
                "environment": settings.ENVIRONMENT,
                "database": "disconnected",
            },
        )


prefix = settings.API_V1_PREFIX
app.include_router(auth.router, prefix=prefix)
app.include_router(users.router, prefix=prefix)
app.include_router(departments.router, prefix=prefix)
app.include_router(issues.router, prefix=prefix)
app.include_router(assignments.router, prefix=prefix)
app.include_router(notifications.router, prefix=prefix)
app.include_router(analytics.router, prefix=prefix)
app.include_router(ml.router, prefix=prefix)
app.include_router(government.router, prefix=prefix)


if __name__ == "__main__":
    import os
    import uvicorn

    is_dev = settings.ENVIRONMENT == "development"
    uvicorn.run(
        "app.main:app",
        host=os.getenv("HOST", "127.0.0.1" if is_dev else "0.0.0.0"),
        port=int(os.getenv("PORT", "8000")),
        reload=is_dev,
        access_log=False,
    )
