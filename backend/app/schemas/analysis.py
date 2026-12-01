from pydantic import BaseModel, ConfigDict
from typing import Optional, List, Dict, Any
from datetime import datetime

class AnalysisFindingResponse(BaseModel):
    id: int
    repository_id: int
    tool: str
    finding_type: str
    rule_code: str
    rule_name: Optional[str] = None
    category: Optional[str] = None
    file_path: str
    line_number: Optional[int] = None
    end_line_number: Optional[int] = None
    column_number: Optional[int] = None
    severity: str
    confidence: Optional[str] = None
    message: str
    code_snippet: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class AnalysisFindingsListResponse(BaseModel):
    repository_id: int
    total: int
    skip: int
    limit: int
    findings: List[AnalysisFindingResponse]

class ToolAnalysisResponse(BaseModel):
    success: bool
    tool: str
    repository_id: int
    status: str
    message: str
    findings_count: int
    execution_time: float
    error: Optional[str] = None

class CombinedAnalysisResponse(BaseModel):
    repository_id: int
    overall_status: str
    message: str
    ruff: ToolAnalysisResponse
    bandit: ToolAnalysisResponse
    total_findings: int

class AnalysisSummaryResponse(BaseModel):
    repository_id: int
    repository_name: str
    total_findings: int
    quality_findings: int
    security_findings: int
    high_security_findings: int
    severity_breakdown: Dict[str, int]
    confidence_breakdown: Dict[str, int]
    category_breakdown: Optional[Dict[str, int]] = None
    last_analyzed_at: Optional[str] = None

class AnalysisStatusResponse(BaseModel):
    repository_id: int
    tool: str
    status: str
    message: str
    finding_count: int = 0
    error: Optional[str] = None
    updated_at: str
