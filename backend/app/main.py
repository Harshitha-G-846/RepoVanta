import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.database.session import init_db
from app.api.routes_health import router as health_router
from app.api.routes_dashboard import router as dashboard_router
from app.api.routes_repositories import router as repositories_router
from app.api.routes_chat import router as chat_router
from app.api.routes_analysis import router as analysis_router
from app.api.routes_git import router as git_router
from app.api.routes_learning import router as learning_router
from app.api.routes_settings import router as settings_router
from app.api.routes_workspace import router as workspace_router

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger("repovanta")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Ensure MySQL database and all tables are created
    logger.info("Initializing RepoVanta Backend...")
    db_success, msg = init_db()
    if db_success:
        logger.info(f"Database readiness: {msg}")
    else:
        logger.warning(
            f"Database auto-initialization returned: {msg}. "
            "Please ensure MySQL is running with the credentials specified in backend/.env"
        )
    yield
    # Shutdown
    logger.info("RepoVanta Backend shutting down...")

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Understand your codebase. See the bigger picture. AI-powered repository understanding platform.",
    lifespan=lifespan
)

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Routers under /api/v1
app.include_router(health_router, prefix="/api/v1")
app.include_router(dashboard_router, prefix="/api/v1")
app.include_router(repositories_router, prefix="/api/v1")
app.include_router(chat_router, prefix="/api/v1")
app.include_router(analysis_router, prefix="/api/v1")
app.include_router(git_router, prefix="/api/v1")
app.include_router(learning_router, prefix="/api/v1")
app.include_router(settings_router, prefix="/api/v1")
app.include_router(workspace_router, prefix="/api/v1")

@app.get("/")
def root():
    return {
        "app": settings.PROJECT_NAME,
        "tagline": "Understand your codebase. See the bigger picture.",
        "version": settings.VERSION,
        "status": "healthy",
        "docs": "/docs",
        "api_v1": "/api/v1"
    }

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled error processing {request.method} {request.url}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred.", "error": str(exc)}
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host=settings.BACKEND_HOST,
        port=settings.BACKEND_PORT,
        reload=settings.DEBUG
    )
