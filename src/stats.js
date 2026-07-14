/**
 * In-memory metrics for the monitoring dashboard.
 * Note: resets on cold start in serverless environments — use for ops visibility, not billing.
 */

const startedAt = Date.now();

const metrics = {
  totalRequests: 0,
  successCount: 0,
  failureCount: 0,
  totalLatencyMs: 0,
  recent: [], // last N interactions
};

const MAX_RECENT = 50;

function recordRequest({ success, latencyMs, city, errorMessage }) {
  metrics.totalRequests += 1;
  metrics.totalLatencyMs += latencyMs;

  if (success) {
    metrics.successCount += 1;
  } else {
    metrics.failureCount += 1;
  }

  metrics.recent.unshift({
    timestamp: new Date().toISOString(),
    success,
    latencyMs,
    city: city || null,
    errorMessage: errorMessage || null,
  });

  if (metrics.recent.length > MAX_RECENT) {
    metrics.recent.length = MAX_RECENT;
  }
}

function formatUptime(ms) {
  const sec = Math.floor(ms / 1000);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function getStats() {
  const total = metrics.totalRequests;
  const avgLatency = total > 0 ? Math.round(metrics.totalLatencyMs / total) : 0;
  const successRate = total > 0 ? Math.round((metrics.successCount / total) * 1000) / 10 : 100;

  return {
    status: 'OK',
    uptime: formatUptime(Date.now() - startedAt),
    uptimeMs: Date.now() - startedAt,
    totalRequests: total,
    successCount: metrics.successCount,
    failureCount: metrics.failureCount,
    successRate,
    avgLatency,
    recent: metrics.recent,
    timestamp: new Date().toISOString(),
  };
}

module.exports = { recordRequest, getStats };
