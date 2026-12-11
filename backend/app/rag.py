"""Lightweight TF-IDF + cosine similarity RAG retriever over corporate_policy.md."""

from dataclasses import dataclass
from pathlib import Path
import re
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .config import POLICY_PATH


@dataclass
class PolicySection:
    clause_number: str
    header: str
    content: str


class PolicyRetriever:
    """Chunks corporate_policy.md by '## ' headers and retrieves top sections via TF-IDF."""

    def __init__(self, policy_path: Path | None = None) -> None:
        self.policy_path = policy_path or POLICY_PATH
        self.sections: list[PolicySection] = []
        self._vectorizer: TfidfVectorizer | None = None
        self._matrix = None
        self._load_and_index()

    def _load_and_index(self) -> None:
        if not self.policy_path.exists():
            self.sections = []
            return

        text = self.policy_path.read_text(encoding="utf-8")
        # Split on level-2 markdown headings (`## Section ...`)
        blocks = re.split(r"(?m)^##\s+", text)
        parsed: list[PolicySection] = []
        for block in blocks:
            block = block.strip()
            if not block or block.startswith("# "):
                continue
            lines = block.splitlines()
            header = lines[0].strip()
            body = "\n".join(lines[1:]).strip()
            match = re.match(r"^(Section\s+\d+(?:\.\d+)?)", header, flags=re.IGNORECASE)
            clause_number = match.group(1) if match else header
            parsed.append(PolicySection(clause_number=clause_number, header=header, content=body))

        self.sections = parsed
        if self.sections:
            corpus = [f"{s.header}\n{s.content}" for s in self.sections]
            self._vectorizer = TfidfVectorizer(
                stop_words="english",
                ngram_range=(1, 2),
                lowercase=True,
            )
            self._matrix = self._vectorizer.fit_transform(corpus)

    def search(self, query: str, top_k: int = 3) -> list[dict]:
        """Return top_k matching policy sections with clause numbers, headers, and scores."""
        if not self.sections or self._vectorizer is None or self._matrix is None:
            return []

        q_vec = self._vectorizer.transform([query])
        sims = cosine_similarity(q_vec, self._matrix).flatten()
        ranked_indices = sims.argsort()[::-1][:top_k]

        results = []
        for idx in ranked_indices:
            sec = self.sections[int(idx)]
            results.append(
                {
                    "clause_number": sec.clause_number,
                    "header": sec.header,
                    "score": round(float(sims[int(idx)]), 4),
                    "content": sec.content,
                }
            )
        return results


_retriever: PolicyRetriever | None = None


def get_retriever() -> PolicyRetriever:
    global _retriever
    if _retriever is None:
        _retriever = PolicyRetriever()
    return _retriever


def search_policy_docs(query: str, top_k: int = 3) -> list[dict]:
    """Public helper used by the agent tool to retrieve top corporate policy clauses."""
    return get_retriever().search(query=query, top_k=top_k)
