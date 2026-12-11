import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Upload, FileSpreadsheet, Loader2, Download, AlertTriangle } from 'lucide-react';
import { uploadTransactionsCsv } from '../api/client';

const SAMPLE_CSV = [
  'tx_id,invoice_no,vendor_id,vendor_name,vendor_risk_tier,vendor_is_approved,employee_id,department,category,amount,tx_timestamp,description,approval_status',
  'TX-99001,INV-CSV-101,VND-9001,Cobalt Edge Advisory,High,0,EMP-310,Finance,Consulting & Advisory,4890.00,2026-12-08T10:15:00Z,Advisory phase 1 split engagement,Pending',
  'TX-99002,INV-CSV-102,VND-9001,Cobalt Edge Advisory,High,0,EMP-310,Finance,Consulting & Advisory,4920.00,2026-12-08T16:40:00Z,Advisory phase 2 split engagement,Missing',
  'TX-99003,INV-CSV-103,VND-1001,Clearwater Solutions,Low,1,EMP-214,IT,Cloud & SaaS,2850.00,2026-12-06T23:45:00Z,Late-night weekend cloud capacity top-up,Missing',
].join('\n');

export default function CsvUploadModal({ open, onClose, onUploaded }) {
  const [csvText, setCsvText] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setReplaceExisting(false);
    requestAnimationFrame(() => closeBtnRef.current?.focus());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !uploading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, uploading, onClose]);

  const csvSummary = useMemo(() => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return { rows: 0, columns: 0 };
    const cols = lines[0].split(',').filter(Boolean).length;
    return { rows: Math.max(0, lines.length - 1), columns: cols };
  }, [csvText]);

  if (!open) return null;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setError('');
    e.target.value = '';
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'audit_copilot_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!csvText.trim()) {
      setError('Select a .csv file, load the sample batch, or paste CSV rows before importing.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const res = await uploadTransactionsCsv({
        csv_text: csvText,
        replace_existing: replaceExisting,
      });
      onUploaded?.(res);
      setCsvText('');
      setReplaceExisting(false);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#0F172A]/45"
        onClick={() => !uploading && onClose()}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import Transactions CSV"
        className="animate-modal-in relative z-10 flex w-full max-w-2xl flex-col overflow-hidden rounded-md border border-[#DCE1E8] bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#DCE1E8] bg-[#F8FAFC] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">Import Transactions CSV</h2>
              <p className="text-xs text-[#475569]">
                Append or replace ledger transactions and immediately re-run deterministic screening
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            disabled={uploading}
            onClick={onClose}
            aria-label="Close CSV import dialog"
            className="rounded border border-[#CBD3DF] bg-white p-1.5 text-[#475569] hover:bg-[#ECEFF3] hover:text-[#111827] disabled:opacity-45"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          {error && (
            <div
              role="alert"
              className="rounded border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <input
                ref={fileInputRef}
                id="csv-file-input"
                name="csv_file"
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-[#CBD3DF] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#ECEFF3]"
              >
                <Upload className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                Choose .csv file
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCsvText(SAMPLE_CSV);
                  setError('');
                }}
                className="min-h-[34px] rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1.5 text-xs font-medium text-[#1E40AF] hover:bg-[#DBEAFE]"
              >
                Load Sample Anomaly CSV
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex min-h-[34px] items-center gap-1 rounded border border-[#CBD3DF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                Template
              </button>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="csv-textarea" className="text-xs font-medium text-[#475569]">
                Required columns:{' '}
                <span className="font-mono text-[#111827]">
                  tx_id, invoice_no, vendor_id, employee_id, department, category, amount, tx_timestamp, description
                </span>
              </label>
              {csvSummary.rows > 0 && (
                <span className="font-mono text-xs font-medium text-[#1E40AF] tabular-nums">
                  {csvSummary.rows} {csvSummary.rows === 1 ? 'row' : 'rows'} detected
                </span>
              )}
            </div>
            <textarea
              id="csv-textarea"
              name="csv_text"
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Paste CSV header and transaction rows here..."
              className="mt-1.5 w-full rounded border border-[#CBD3DF] bg-[#F8FAFC] p-3 font-mono text-base text-[#111827] placeholder:text-[#525E70] focus:border-[#1E40AF] focus:bg-white focus:outline-none sm:text-xs"
            />
          </div>

          <div className="rounded border border-[#DCE1E8] bg-[#F8FAFC] p-3">
            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#111827]">
              <input
                id="csv-replace-existing"
                name="replace_existing"
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#CBD3DF] text-[#1E40AF]"
              />
              <span>
                <strong className="font-semibold">Replace existing ledger</strong> before importing
                <span className="block text-xs text-[#475569]">
                  Unchecked appends rows to the current dataset. Re-screening clears open/prior review states.
                </span>
              </span>
            </label>
            {replaceExisting && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#991B1B]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Replacing deletes all existing transactions, anomalies, and saved investigations.
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#DCE1E8] pt-3">
            <button
              type="button"
              disabled={uploading}
              onClick={onClose}
              className="min-h-[36px] rounded border border-[#CBD3DF] bg-white px-3.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-45"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded bg-[#1E40AF] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E3A8A] disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Importing &amp; Screening...
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Import &amp; Run Screen
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
