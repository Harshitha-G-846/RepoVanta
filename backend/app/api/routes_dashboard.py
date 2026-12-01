from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.schemas.repository import DashboardStats
from app.services.repository_service import RepositoryService

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

@router.get("/stats", response_model=DashboardStats)
def get_dashboard_statistics(db: Session = Depends(get_db)):
    """
    Returns live statistics computed directly from MySQL.
    Never returns hardcoded or fabricated numbers.
    """
    return RepositoryService.get_dashboard_stats(db)
