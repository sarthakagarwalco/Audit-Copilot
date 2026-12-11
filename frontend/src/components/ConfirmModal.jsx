import React, { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  tone = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) {
  const cancelBtnRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => cancelBtnRef.current?.focus());
    const onKey = (e) => {
      if (e.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const confirmCls =
    tone === 'danger'
      ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
      : 'bg-[#1E40AF] text-white hover:bg-[#1E3A8A]';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#0F172A]/45"
        onClick={() => !loading && onCancel()}
        aria-hidden="true"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        aria-describedby="confirm-modal-desc"
        className="animate-modal-in relative z-10 w-full max-w-md rounded-md border border-[#DCE1E8] bg-white p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`h-4 w-4 shrink-0 ${
                tone === 'danger' ? 'text-[#B91C1C]' : 'text-[#B45309]'
              }`}
              aria-hidden="true"
            />
            <h2 id="confirm-modal-title" className="text-sm font-semibold text-[#111827]">
              {title}
            </h2>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Cancel action"
            className="rounded border border-[#CBD3DF] p-1 text-[#475569] hover:bg-[#ECEFF3] hover:text-[#111827]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <p id="confirm-modal-desc" className="mt-2.5 text-xs leading-relaxed text-[#475569]">
          {description}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="min-h-[34px] rounded border border-[#CBD3DF] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
          >
            Keep Current State
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`min-h-[34px] rounded px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${confirmCls}`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
