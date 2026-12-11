const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // Ignore non-JSON error bodies and keep HTTP status fallback.
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  return res.json();
}

export function fetchSystemStatus() {
  return request('/api/system/status');
}

export function fetchDashboardSummary() {
  return request('/api/dashboard/summary');
}

export function fetchAnomalies(filters = {}) {
  const params = new URLSearchParams();
  if (filters.rule_type && filters.rule_type !== 'ALL') {
    params.set('rule_type', filters.rule_type);
  }
  if (filters.review_status && filters.review_status !== 'ALL') {
    params.set('review_status', filters.review_status);
  }
  if (filters.department && filters.department !== 'ALL') {
    params.set('department', filters.department);
  }
  const qs = params.toString();
  return request(`/api/anomalies${qs ? `?${qs}` : ''}`);
}

export function runScreening() {
  return request('/api/screen', { method: 'POST' });
}

export function seedAndScreen() {
  return request('/api/seed', { method: 'POST' });
}

export function getInvestigation(anomalyId) {
  return request(`/api/anomalies/${anomalyId}/investigation`);
}

export function runInvestigation(anomalyId) {
  return request(`/api/anomalies/${anomalyId}/investigate`, { method: 'POST' });
}

export function submitReview(anomalyId, { review_status, reviewer_notes }) {
  return request(`/api/anomalies/${anomalyId}/review`, {
    method: 'PATCH',
    body: JSON.stringify({ review_status, reviewer_notes }),
  });
}

export function fetchPolicyDocument() {
  return request('/api/policy');
}

export function uploadTransactionsCsv({ csv_text, replace_existing = false }) {
  return request('/api/upload-csv', {
    method: 'POST',
    body: JSON.stringify({ csv_text, replace_existing }),
  });
}

export function getExportCsvUrl(filters = {}) {
  const params = new URLSearchParams();
  if (filters.rule_type && filters.rule_type !== 'ALL') {
    params.set('rule_type', filters.rule_type);
  }
  if (filters.review_status && filters.review_status !== 'ALL') {
    params.set('review_status', filters.review_status);
  }
  if (filters.department && filters.department !== 'ALL') {
    params.set('department', filters.department);
  }
  if (filters.search && filters.search.trim()) {
    params.set('search', filters.search.trim());
  }
  const qs = params.toString();
  return `${API_BASE}/api/export/csv${qs ? `?${qs}` : ''}`;
}

export function getExportReportUrl(filters = {}) {
  const params = new URLSearchParams();
  const status = filters.review_status || 'ESCALATED';
  params.set('review_status', status);
  if (filters.rule_type && filters.rule_type !== 'ALL') {
    params.set('rule_type', filters.rule_type);
  }
  if (filters.department && filters.department !== 'ALL') {
    params.set('department', filters.department);
  }
  if (filters.search && filters.search.trim()) {
    params.set('search', filters.search.trim());
  }
  return `${API_BASE}/api/export/report?${params.toString()}`;
}
