"""Pydantic v2 request and response models for AuditCopilot API."""

from typing import Any, Literal
from pydantic import BaseModel, Field


RuleType = Literal[
    "DUPLICATE_INVOICE",
    "THRESHOLD_SPLITTING",
    "SPEND_OUTLIER",
    "OFF_HOURS_ENTRY",
]
ReviewStatus = Literal["OPEN", "APPROVED_FALSE_POSITIVE", "ESCALATED"]


class SeedResponse(BaseModel):
    vendors_seeded: int
    transactions_seeded: int
    approvals_seeded: int
    screening: dict[str, Any]


class ScreenResponse(BaseModel):
    total_screened: int
    total_flagged: int
    by_rule: dict[str, int]
    screened_at: str | None = None


class RuleBreakdownItem(BaseModel):
    rule_type: str
    count: int
    total_amount: float


class BenfordPoint(BaseModel):
    digit: str
    expected_pct: float
    actual_pct: float
    count: int


class DashboardSummaryResponse(BaseModel):
    total_spend_audited: float
    total_transactions: int
    total_flagged_value: float
    exception_count: int
    open_exceptions: int
    escalated_cases: int
    approved_false_positives: int
    exception_rate_pct: float
    by_rule_type: list[RuleBreakdownItem]
    benfords_law: list[BenfordPoint]
    departments: list[str]


class AnomalyItem(BaseModel):
    anomaly_id: int
    tx_id: str
    invoice_no: str
    vendor_id: str
    vendor_name: str
    vendor_risk_tier: str
    vendor_is_approved: int
    employee_id: str
    department: str
    category: str
    amount: float
    tx_timestamp: str
    description: str
    rule_type: RuleType
    severity_score: float
    rule_details: str
    review_status: ReviewStatus
    reviewer_notes: str | None = None
    reviewed_at: str | None = None
    has_investigation: bool
    risk_level: str | None = None


class ToolTraceStep(BaseModel):
    step: int
    tool_name: str
    arguments: dict[str, Any]
    result: Any


class InvestigationResponse(BaseModel):
    investigation_id: int
    anomaly_id: int
    risk_level: str
    violated_policy_clause: str
    evidence_summary: str
    recommended_action: str
    tool_trace: list[ToolTraceStep]
    created_at: str
    mode: str = "live"


class ReviewUpdateRequest(BaseModel):
    review_status: Literal["OPEN", "APPROVED_FALSE_POSITIVE", "ESCALATED"]
    reviewer_notes: str = Field(default="", max_length=2000)


class ReviewUpdateResponse(BaseModel):
    anomaly_id: int
    review_status: ReviewStatus
    reviewer_notes: str
    reviewed_at: str | None = None


class SystemStatusResponse(BaseModel):
    mock_llm: bool
    llm_model: str
    policy_clauses: int
    database_exists: bool


class PolicySectionItem(BaseModel):
    clause_number: str
    header: str
    content: str


class PolicyDocumentResponse(BaseModel):
    filename: str
    sections: list[PolicySectionItem]


class CsvUploadRequest(BaseModel):
    csv_text: str = Field(..., min_length=1, max_length=10_000_000)
    replace_existing: bool = False


class CsvUploadResponse(BaseModel):
    transactions_imported: int
    vendors_created: int
    screening: ScreenResponse
