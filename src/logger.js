/**
 * Structured logger for webhook debugging and production observability.
 * Writes to stdout (captured by Vercel/Render logs) and optionally to a local file.
 */

const fs = require('fs');
const path = require('path');

const LOG_LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const CURRENT_LEVEL = LOG_LEVELS[process.env.LOG_LEVEL || 'info'] ?? LOG_LEVELS.info;
const WRITE_FILE = process.env.LOG_TO_FILE === 'true';
const LOG_DIR = path.join(process.cwd(), 'logs');
const LOG_FILE = path.join(LOG_DIR, 'weather-agent.log');

function ensureLogDir() {
  if (!WRITE_FILE) return;
  try {
    if (!fs.existsSync(LOG_DIR)) {
      fs.mkdirSync(LOG_DIR, { recursive: true });
    }
  } catch {
    // Ignore filesystem errors on serverless (read-only FS)
  }
}

function serialize(entry) {
  return JSON.stringify(entry);
}

function write(level, message, data = {}) {
  if ((LOG_LEVELS[level] ?? 20) < CURRENT_LEVEL) return;

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    service: 'retell-weather-webhook',
    ...data,
  };

  const line = serialize(entry);
  // Structured JSON logs for platforms; also human-readable prefix
  const consoleFn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  consoleFn(line);

  if (WRITE_FILE) {
    try {
      ensureLogDir();
      fs.appendFileSync(LOG_FILE, `${line}\n`);
    } catch {
      // Serverless / read-only FS — stdout only
    }
  }
}

const logger = {
  debug(message, data) {
    write('debug', message, data);
  },
  info(message, data) {
    write('info', message, data);
  },
  warn(message, data) {
    write('warn', message, data);
  },
  error(message, data) {
    write('error', message, data);
  },
};

module.exports = logger;
