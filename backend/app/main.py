from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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

app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="CivicFix: Smart Public Issue Reporting and Resolution Platform API",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Health"])
def health_check() -> dict[str, str]:
    return {"status": "ok", "environment": settings.ENVIRONMENT}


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
    )
