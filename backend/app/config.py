"""Backend application configuration loaded from environment variables."""

from pathlib import Path
import os
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


LLM_BASE_URL: str = os.getenv("LLM_BASE_URL", "https://api.groq.com/openai/v1")
LLM_API_KEY: str = os.getenv("LLM_API_KEY", "")
LLM_MODEL: str = os.getenv("LLM_MODEL", "llama-3.3-70b-versatile")
MOCK_LLM: bool = _parse_bool(os.getenv("MOCK_LLM"), default=True)

_raw_db_path = os.getenv("DATABASE_PATH", "data/audit_copilot.db")
DATABASE_PATH: Path = (
    Path(_raw_db_path)
    if Path(_raw_db_path).is_absolute()
    else (BASE_DIR / _raw_db_path)
)

POLICY_PATH: Path = BASE_DIR / "data" / "corporate_policy.md"
