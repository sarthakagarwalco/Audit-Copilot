import React, { useEffect, useRef, useState } from 'react';
import { X, BookOpen, Search, Loader2 } from 'lucide-react';
import { fetchPolicyDocument } from '../api/client';
import { splitInlineCodeParts, stripSectionPrefix } from '../utils/auditFormat';

function renderInlinePolicyText(text) {
  return splitInlineCodeParts(text).map((part, idx) =>
    part.isCode ? (
      <code
        key={idx}
        className="rounded border border-[#DCE1E8] bg-[#F4F5F7] px-1.5 py-0.5 font-mono text-xs font-medium text-[#111827]"
      >
        {part.text}
      </code>
    ) : (
      <React.Fragment key={idx}>{part.text}</React.Fragment>
    )
  );
}

function PolicyBody({ content }) {
  const lines = String(content || '').split(/\r?\n/);
  const blocks = [];
  let listBuffer = [];

  const flushList = () => {
    if (listBuffer.length > 0) {
      blocks.push({ type: 'list', items: listBuffer });
      listBuffer = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList();
      continue;
    }
    if (trimmed.startsWith('- ')) {
      listBuffer.push(trimmed.slice(2));
    } else {
      flushList();
      blocks.push({ type: 'p', text: trimmed });
    }
  }
  flushList();

  return (
    <div className="mt-2.5 max-w-[70ch] space-y-2 text-[13px] leading-relaxed text-[#334155]">
      {blocks.map((blk, i) =>
        blk.type === 'list' ? (
          <ul key={i} className="list-disc space-y-1 pl-5 text-[#334155]">
            {blk.items.map((item, j) => (
              <li key={j}>{renderInlinePolicyText(item)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{renderInlinePolicyText(blk.text)}</p>
        )
      )}
    </div>
  );
}

export default function PolicyModal({ open, initialQuery = '', onClose }) {
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery || '');
    setError('');
    requestAnimationFrame(() => searchInputRef.current?.focus());
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open || policy) return;
    let cancelled = false;
    setLoading(true);
    fetchPolicyDocument()
      .then((data) => {
        if (!cancelled) setPolicy(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, policy]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const allSections = policy?.sections || [];
  const sections = allSections.filter(
    (s) =>
      !q ||
      s.header.toLowerCase().includes(q) ||
      s.clause_number.toLowerCase().includes(q) ||
      s.content.toLowerCase().includes(q)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#0F172A]/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Corporate Procurement and Expense Policy Viewer"
        className="animate-modal-in relative z-10 flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-md border border-[#DCE1E8] bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#DCE1E8] bg-[#F8FAFC] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">
                Corporate Procurement &amp; Expense Policy
              </h2>
              <p className="font-mono text-xs text-[#475569]">
                {policy?.filename || 'corporate_policy.md'} · {allSections.length} indexed clauses
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close policy viewer"
            className="rounded border border-[#CBD3DF] bg-white p-1.5 text-[#475569] hover:bg-[#ECEFF3] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-[#DCE1E8] bg-white px-5 py-3">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#525E70]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              id="policy-search"
              name="policy_search"
              type="text"
              aria-label="Filter corporate policy clauses"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter policy clauses (e.g., Section 2.2, split-billing, $5,000, weekend)..."
              className="w-full rounded border border-[#CBD3DF] bg-white py-1.5 pl-9 pr-3 text-base text-[#111827] placeholder:text-[#525E70] focus:border-[#1E40AF] focus:outline-none sm:text-xs"
            />
          </div>
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded border border-[#CBD3DF] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#1E40AF] hover:bg-[#EFF6FF]"
            >
              Show all
            </button>
          )}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto bg-[#F4F5F7] px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#475569]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#1E40AF]" aria-hidden="true" />
              Loading policy clauses...
            </div>
          ) : error ? (
            <div className="rounded border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
              {error}
            </div>
          ) : sections.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#475569]">
              <p>No policy clauses match &ldquo;{query}&rdquo;.</p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-2 rounded border border-[#CBD3DF] bg-white px-3 py-1 font-medium text-[#1E40AF] hover:bg-[#EFF6FF]"
              >
                Reset search
              </button>
            </div>
          ) : (
            sections.map((sec) => (
              <article
                key={sec.header}
                className="rounded-md border border-[#DCE1E8] bg-white p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-mono text-xs font-semibold text-[#1E40AF]">
                    {sec.clause_number}
                  </span>
                  <h3 className="text-sm font-semibold text-[#111827]">
                    {stripSectionPrefix(sec.header)}
                  </h3>
                </div>
                <PolicyBody content={sec.content} />
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
