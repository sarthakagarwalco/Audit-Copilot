import React, { useEffect, useState } from 'react';
import { X, Upload, FileSpreadsheet, Loader2, Download } from 'lucide-react';
import { uploadTransactionsCsv } from '../api/client';

const SAMPLE_CSV = [
  'tx_id,invoice_no,vendor_id,vendor_name,vendor_risk_tier,vendor_is_approved,employee_id,department,category,amount,tx_timestamp,description,approval_status',
  'TX-99001,INV-CSV-101,VND-9001,Cobalt Edge Advisory,High,0,EMP-310,Finance,Consulting & Advisory,4890.00,2026-12-08T10:15:00Z,Advisory phase 1 split engagement,Pending',
  'TX-99002,INV-CSV-102,VND-9001,Cobalt Edge Advisory,High,0,EMP-310,Finance,Consulting & Advisory,4920.00,2026-12-08T16:40:00Z,Advisory phase 2 split engagement,Missing',
  'TX-99003,INV-CSV-103,VND-1001,Apex Systems,Low,1,EMP-214,IT,Cloud & SaaS,2850.00,2026-12-06T23:45:00Z,Late-night weekend cloud capacity top-up,Missing',
].join('\n');

export default function CsvUploadModal({ open, onClose, onUploaded }) {
  const [csvText, setCsvText] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setError('');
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
      setError('Please select a CSV file or paste CSV rows first.');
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
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Upload Transactions CSV"
        className="relative z-10 flex w-full max-w-2xl flex-col rounded-lg border border-slate-800 bg-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Upload Transactions CSV</h2>
              <p className="text-xs text-slate-400">
                Ingest custom expense ledger rows and immediately run deterministic screening
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV upload modal"
            className="rounded-md border border-slate-800 p-1.5 text-slate-400 hover:border-slate-700 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          {error && (
            <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">
              <Upload className="h-3.5 w-3.5 text-sky-400" />
              Choose .csv file
              <input
                id="csv-file-input"
                name="csv_file"
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCsvText(SAMPLE_CSV)}
                className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-sky-300 hover:bg-slate-800"
              >
                Load Sample Anomaly CSV
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                <Download className="h-3 w-3" />
                Template
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="csv-textarea" className="block text-[11px] font-medium text-slate-400">
              Required columns: <span className="font-mono text-slate-300">tx_id, invoice_no, vendor_id, employee_id, department, category, amount, tx_timestamp, description</span>
            </label>
            <textarea
              id="csv-textarea"
              name="csv_text"
              rows={8}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Paste CSV header and transaction rows here..."
              className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 p-3 font-mono text-[11px] text-slate-200 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              id="csv-replace-existing"
              name="replace_existing"
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-sky-500"
            />
            Replace existing transactions before importing (unchecked appends to current ledger)
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Importing &amp; Screening...
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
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
