from contextlib import asynccontextmanager
import logging
import os
import sys
import time
from urllib.parse import urlparse

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api.v1 import (
    analytics,
    assignments,
    auth,
    contact,
    departments,
    government,
    issues,
    ml,
    notifications,
    users,
)
from app.core.config import get_settings
from app.core.database import Base, engine
from app.core.rate_limit import get_client_ip, rate_limiter, resolve_rate_limit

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
    raw_path = request.url.path
    path = f"{raw_path}?{request.url.query}" if request.url.query else raw_path

    rate_rule = None if request.method == "OPTIONS" else resolve_rate_limit(request.method, raw_path)
    rate_limit_headers: dict[str, str] = {}
    if rate_rule is not None:
        tier, limit, window = rate_rule
        ip = get_client_ip(request)
        allowed, remaining, retry_after = rate_limiter.check(f"{tier}:{ip}", limit, window)
        rate_limit_headers = {
            "X-RateLimit-Limit": str(limit),
            "X-RateLimit-Remaining": str(remaining),
        }
        if not allowed:
            elapsed_ms = (time.perf_counter() - start) * 1000
            print(
                f"  \033[33m{request.method}\033[0m {path} \033[33m429\033[0m in {elapsed_ms:.0f}ms [rate-limit:{tier}]",
                flush=True,
            )
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={"detail": f"Rate limit exceeded for {tier} requests. Try again in {retry_after}s."},
                headers={**rate_limit_headers, "Retry-After": str(retry_after)},
            )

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

    for hdr, val in rate_limit_headers.items():
        response.headers[hdr] = val

    elapsed_ms = (time.perf_counter() - start) * 1000
    status_code = response.status_code
    color = "\033[32m" if status_code < 300 else "\033[33m" if status_code < 500 else "\033[31m"
    print(
        f"  {color}{request.method}\033[0m {path} {color}{status_code}\033[0m in {elapsed_ms:.0f}ms",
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
app.include_router(contact.router, prefix=prefix)


if __name__ == "__main__":
    import os
    import uvicorn

    is_dev = settings.ENVIRONMENT == "development"
    uvicorn.run(
        "app.main:app",
        host=os.getenv("HOST", "127.0.0.1" if is_dev else "0.0.0.0"),
        port=int(os.getenv("PORT", "8000")),
        reload=is_dev,
        reload_dirs=["app"],
        reload_excludes=["*.db", "*.db-journal", "*.sqlite", "*.pyc", "__pycache__/*", "tests/*"],
        access_log=False,
    )
