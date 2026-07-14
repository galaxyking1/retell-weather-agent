/**
 * Retell AI Weather Webhook Server
 *
 * Public endpoints:
 *   POST /get-weather     — Retell custom function (live weather)
 *   GET  /health          — health check
 *   GET  /stats           — monitoring metrics
 *   GET  /test-weather    — manual test
 *   GET  /monitoring      — simple dashboard
 */

require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const logger = require('./logger');
const { getStats } = require('./stats');
const { captureRawBody } = require('./middleware/retellAuth');
const weatherRoutes = require('./routes/weather');

const app = express();
const PORT = process.env.PORT || 3000;
const startedAt = Date.now();

// Security headers (relaxed CSP for simple monitoring page)
app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);

app.use(
  cors({
    origin: true,
    methods: ['GET', 'POST', 'OPTIONS'],
  })
);

// Rate limit webhook to protect OpenWeatherMap free tier
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.RATE_LIMIT_PER_MINUTE) || 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "I'm receiving a lot of requests right now. Please try again in a moment.",
  },
});

// JSON with raw body capture for Retell signature verification
app.use(
  express.json({
    limit: '256kb',
    verify: captureRawBody,
  })
);

app.use(express.urlencoded({ extended: true }));

// Request timing log
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    logger.debug('HTTP request', {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - start,
    });
  });
  next();
});

// Static monitoring UI
app.use(express.static(path.join(__dirname, '..', 'public')));

// Health
app.get('/health', (_req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    service: 'Weather Webhook for Retell AI',
    uptimeMs: Date.now() - startedAt,
    version: require('../package.json').version,
    weatherApiConfigured: Boolean(
      process.env.WEATHER_API_KEY && !process.env.WEATHER_API_KEY.includes('your_openweathermap')
    ),
  });
});

// Stats for monitoring dashboard
app.get('/stats', (_req, res) => {
  res.json(getStats());
});

// Monitoring page alias
app.get('/monitoring', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'monitoring.html'));
});

// Weather routes (webhook + test)
app.use(webhookLimiter, weatherRoutes);

// Root
app.get('/', (_req, res) => {
  res.json({
    service: 'Retell AI Weather Agent Webhook',
    docs: 'See README.md',
    endpoints: {
      health: 'GET /health',
      weatherWebhook: 'POST /get-weather',
      testWeather: 'GET /test-weather?city=London',
      stats: 'GET /stats',
      monitoring: 'GET /monitoring',
    },
  });
});

// 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.path}`,
  });
});

// Error handler
app.use((err, _req, res, _next) => {
  logger.error('Express error', { error: err.message, stack: err.stack });
  res.status(500).json({
    success: false,
    message: "I apologize, but something went wrong. Please try again later.",
  });
});

// Local / long-running host
if (require.main === module) {
  app.listen(PORT, () => {
    logger.info('Weather webhook server started', {
      port: PORT,
      env: process.env.NODE_ENV || 'development',
      health: `http://localhost:${PORT}/health`,
      test: `http://localhost:${PORT}/test-weather?city=London`,
      webhook: `http://localhost:${PORT}/get-weather`,
    });
  });
}

// Vercel / serverless export
module.exports = app;
