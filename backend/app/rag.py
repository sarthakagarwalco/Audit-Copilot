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
        blocks = re.split(r"(?m)^##\s+", text)
        parsed = []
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
        if not self.sections or self._vectorizer is None or self._matrix is None:
            return []

        q_vec = self._vectorizer.transform([query])
        sims = cosine_similarity(q_vec, self._matrix).flatten()
        ranked = sims.argsort()[::-1][:top_k]

        return [
            {
                "clause_number": self.sections[int(idx)].clause_number,
                "header": self.sections[int(idx)].header,
                "score": round(float(sims[int(idx)]), 4),
                "content": self.sections[int(idx)].content,
            }
            for idx in ranked
        ]


_retriever: PolicyRetriever | None = None


def get_retriever() -> PolicyRetriever:
    global _retriever
    if _retriever is None:
        _retriever = PolicyRetriever()
    return _retriever


def search_policy_docs(query: str, top_k: int = 3) -> list[dict]:
    return get_retriever().search(query=query, top_k=top_k)
