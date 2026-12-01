import os
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings
from sqlalchemy.engine import URL

# Base backend directory
BASE_DIR = Path(__file__).resolve().parent.parent.parent

class Settings(BaseSettings):
    # App
    PROJECT_NAME: str = "RepoVanta"
    VERSION: str = "0.1.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    BACKEND_HOST: str = "127.0.0.1"
    BACKEND_PORT: int = 8000
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # MySQL Database
    MYSQL_HOST: str = "localhost"
    MYSQL_PORT: int = 3306
    MYSQL_USER: str = "root"
    MYSQL_PASSWORD: str = ""
    MYSQL_DATABASE: str = "repovanta"

    # Groq API
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-120b"

    # Storage paths
    STORAGE_REPOSITORIES_DIR: str = "storage/repositories"
    STORAGE_CHROMA_DIR: str = "storage/chroma"

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def database_url(self) -> URL:
        # Safely construct MySQL URL using sqlalchemy.engine.URL.create
        return URL.create(
            drivername="mysql+pymysql",
            username=self.MYSQL_USER,
            password=self.MYSQL_PASSWORD,
            host=self.MYSQL_HOST,
            port=self.MYSQL_PORT,
            database=self.MYSQL_DATABASE,
            query={"charset": "utf8mb4"},
        )

    @property
    def server_url_no_db(self) -> URL:
        # Safely construct server URL without target database for creation/health checks
        return URL.create(
            drivername="mysql+pymysql",
            username=self.MYSQL_USER,
            password=self.MYSQL_PASSWORD,
            host=self.MYSQL_HOST,
            port=self.MYSQL_PORT,
            query={"charset": "utf8mb4"},
        )

    @property
    def repositories_abs_path(self) -> Path:
        p = Path(self.STORAGE_REPOSITORIES_DIR)
        return p if p.is_absolute() else BASE_DIR / p

    @property
    def chroma_abs_path(self) -> Path:
        p = Path(self.STORAGE_CHROMA_DIR)
        return p if p.is_absolute() else BASE_DIR / p

    model_config = {
        "env_file": str(BASE_DIR / ".env"),
        "env_file_encoding": "utf-8",
        "extra": "ignore"
    }

settings = Settings()
