import React, { useEffect, useState } from 'react';
import { X, BookOpen, Search, Loader2 } from 'lucide-react';
import { fetchPolicyDocument } from '../api/client';

export default function PolicyModal({ open, onClose }) {
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError('');
    fetchPolicyDocument()
      .then((data) => setPolicy(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [open]);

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
  const sections = (policy?.sections || []).filter(
    (s) =>
      !q ||
      s.header.toLowerCase().includes(q) ||
      s.clause_number.toLowerCase().includes(q) ||
      s.content.toLowerCase().includes(q)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Corporate Procurement and Expense Policy Viewer"
        className="relative z-10 flex max-h-[85vh] w-full max-w-3xl flex-col rounded-lg border border-slate-800 bg-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Corporate Procurement &amp; Expense Policy
              </h2>
              <p className="font-mono text-[11px] text-slate-400">
                {policy?.filename || 'corporate_policy.md'} · RAG Reference Corpus
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close policy viewer"
            className="rounded-md border border-slate-800 p-1.5 text-slate-400 hover:border-slate-700 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-slate-800 bg-slate-950/60 px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              id="policy-search"
              name="policy_search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search policy clauses (e.g., split-billing, $5,000, duplicate, weekend)..."
              className="w-full rounded-md border border-slate-700 bg-slate-900 py-1.5 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-sky-400" />
              Loading policy clauses...
            </div>
          ) : error ? (
            <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          ) : sections.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">
              No policy clauses match &ldquo;{query}&rdquo;.
            </p>
          ) : (
            sections.map((sec) => (
              <article
                key={sec.header}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-300">
                    {sec.clause_number}
                  </span>
                  <h3 className="text-xs font-semibold text-slate-100">{sec.header}</h3>
                </div>
                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                  {sec.content}
                </p>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
