// YouTube Analytics. Official YouTube Analytics API v2. Requires authorized scope. Never fabricates metrics.
'use strict';
const auth = require('./youtube-auth.cjs');

const ANALYTICS_API = 'https://youtubeanalytics.googleapis.com/v2/reports';
const SCOPE_NEEDED = 'https://www.googleapis.com/auth/yt-analytics.readonly';

async function report({ startDate, endDate, metrics = 'views,likes,comments,estimatedMinutesWatched,averageViewDuration,subscribersGained', dimensions = 'day', ids = 'channel==MINE' } = {}) {
  if (!auth.getConnectionStatus().connected) return { ok: false, connected: false, error: 'not connected', data: null, missingMetrics: ['*'] };
  const token = await auth.getValidAccessToken(); if (!token) return { ok: false, error: 'no token', data: null, missingMetrics: ['*'] };
  const params = new URLSearchParams({ ids, startDate: startDate || '2020-01-01', endDate: endDate || new Date().toISOString().slice(0, 10), metrics, ...(dimensions ? { dimensions } : {}) });
  try {
    const res = await fetch(`${ANALYTICS_API}?${params}`, { headers: { Authorization: 'Bearer ' + token } });
    const json = await res.json();
    if (!res.ok) return { ok: false, status: res.status, error: (json.error && json.error.message) || 'analytics error', data: null, note: 'Requires scope ' + SCOPE_NEEDED + '.', missingMetrics: ['*'] };
    return { ok: true, source: 'youtube-analytics-api', asOf: new Date().toISOString(), data: json };
  } catch (e) { return { ok: false, error: 'network', data: null }; }
}

function dashboard(result) {
  if (!result || !result.ok) return { ok: false, metrics: null, missingMetrics: ['*'], note: 'No analytics data; nothing fabricated.' };
  return { ok: true, data: result.data, summary: summarize(result.data), note: 'Only API-returned metrics; missing values are not filled in.' };
}
function summarize(table) {
  if (!table || !Array.isArray(table.rows)) return null;
  const headers = (table.columnHeaders || []).map(h => h.name);
  const skipSum = new Set(['day', 'video', 'averageViewDuration', 'averageViewPercentage']);
  const totals = {}; headers.forEach(h => { if (!skipSum.has(h)) totals[h] = 0; });
  let n = 0;
  for (const row of table.rows) { n++; row.forEach((v, i) => { const h = headers[i]; if (totals[h] !== undefined && typeof v === 'number') totals[h] += v; }); }
  return { rows: n, totals, note: 'Sums over returned rows; not estimates.' };
}
module.exports = { report, dashboard, SCOPE_NEEDED };
