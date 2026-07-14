/**
 * Weather webhook routes for Retell AI custom functions.
 */

const express = require('express');
const { fetchWeather } = require('../weather');
const { extractCityAndUnits } = require('../extractCity');
const { recordRequest } = require('../stats');
const logger = require('../logger');
const { verifyRetellSignature } = require('../middleware/retellAuth');

const router = express.Router();

/**
 * POST /get-weather
 * Retell custom function target. Always returns HTTP 200 with a body the LLM can speak,
 * so the agent can gracefully handle failures mid-call.
 */
router.post('/get-weather', verifyRetellSignature, async (req, res) => {
  const started = Date.now();

  logger.info('Webhook received', {
    path: '/get-weather',
    bodyKeys: Object.keys(req.body || {}),
    hasArgs: Boolean(req.body?.args),
    functionName: req.body?.name,
    callId: req.body?.call?.call_id,
  });

  try {
    const { city, units, functionName, callId } = extractCityAndUnits(req.body);

    logger.info('Parsed weather request', { city, units, functionName, callId });

    const result = await fetchWeather(city, units);
    const latencyMs = Date.now() - started;

    if (!result.success) {
      recordRequest({
        success: false,
        latencyMs,
        city,
        errorMessage: result.code,
      });

      logger.warn('Weather request failed', {
        city,
        code: result.code,
        latencyMs,
      });

      // Return 200 so Retell still feeds the message to the LLM
      return res.status(200).json({
        success: false,
        error_code: result.code,
        message: result.message,
        // Flat spoken field for simpler LLM consumption
        spokenResponse: result.message,
        latencyMs,
      });
    }

    recordRequest({ success: true, latencyMs, city: result.data.city });

    logger.info('Weather request succeeded', {
      city: result.data.city,
      temperature: result.data.temperature,
      cached: result.cached,
      latencyMs,
    });

    // Shape optimized for Retell: LLM receives JSON stringified result
    return res.status(200).json({
      success: true,
      data: result.data,
      spokenResponse: result.data.spokenResponse,
      cached: result.cached,
      latencyMs,
    });
  } catch (error) {
    const latencyMs = Date.now() - started;
    recordRequest({
      success: false,
      latencyMs,
      city: null,
      errorMessage: error.message,
    });

    logger.error('Unhandled webhook error', {
      error: error.message,
      stack: error.stack,
      latencyMs,
    });

    return res.status(200).json({
      success: false,
      error_code: 'INTERNAL_ERROR',
      message:
        "I apologize, but I'm unable to fetch the weather right now. Please try again later.",
      spokenResponse:
        "I apologize, but I'm unable to fetch the weather right now. Please try again later.",
      latencyMs,
    });
  }
});

/**
 * GET /test-weather?city=London&units=metric
 * Manual browser/curl testing without Retell payload shape.
 */
router.get('/test-weather', async (req, res) => {
  const started = Date.now();
  const city = req.query.city || 'London';
  const units = req.query.units || process.env.WEATHER_UNITS || 'metric';

  const result = await fetchWeather(city, units);
  const latencyMs = Date.now() - started;

  if (!result.success) {
    recordRequest({ success: false, latencyMs, city, errorMessage: result.code });
    return res.status(result.code === 'CITY_NOT_FOUND' ? 404 : 502).json({
      ...result,
      latencyMs,
    });
  }

  recordRequest({ success: true, latencyMs, city: result.data.city });
  return res.json({ ...result, latencyMs });
});

module.exports = router;
