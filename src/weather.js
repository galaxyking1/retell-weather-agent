/**
 * OpenWeatherMap client with timeout, caching, and spoken-response formatting.
 */

const axios = require('axios');
const logger = require('./logger');

const BASE_URL = 'https://api.openweathermap.org/data/2.5/weather';
const CACHE_TTL_MS = (Number(process.env.WEATHER_CACHE_TTL_SECONDS) || 120) * 1000;
const API_TIMEOUT_MS = Number(process.env.WEATHER_API_TIMEOUT_MS) || 4000;

/** @type {Map<string, { expires: number, payload: object }>} */
const cache = new Map();

function getApiKey() {
  const key = process.env.WEATHER_API_KEY;
  if (!key || key.includes('your_openweathermap')) {
    const err = new Error('WEATHER_API_KEY is not configured');
    err.code = 'CONFIG_ERROR';
    throw err;
  }
  return key;
}

function cacheKey(city, units) {
  return `${city.trim().toLowerCase()}|${units}`;
}

function buildSpokenResponse(data, units) {
  const unitLabel = units === 'imperial' ? 'Fahrenheit' : 'Celsius';
  const windUnit = units === 'imperial' ? 'miles per hour' : 'meters per second';

  return (
    `Currently in ${data.city}, ${data.country}, it's ${data.temperature} degrees ${unitLabel} ` +
    `and ${data.description}. It feels like ${data.feelsLike} degrees, with ${data.humidity}% humidity ` +
    `and wind speed of ${data.windSpeed} ${windUnit}.`
  );
}

function normalizeWeather(apiData, units) {
  const payload = {
    city: apiData.name,
    country: apiData.sys?.country || '',
    temperature: Math.round(apiData.main.temp),
    feelsLike: Math.round(apiData.main.feels_like),
    humidity: apiData.main.humidity,
    windSpeed: apiData.wind?.speed ?? 0,
    condition: apiData.weather?.[0]?.main || 'Unknown',
    description: apiData.weather?.[0]?.description || 'unavailable',
    units,
    fetchedAt: new Date().toISOString(),
  };

  payload.spokenResponse = buildSpokenResponse(payload, units);
  return payload;
}

/**
 * Fetch live weather for a city.
 * @param {string} city
 * @param {string} [units='metric']
 * @returns {Promise<{ success: true, data: object, cached: boolean } | { success: false, code: string, message: string }>}
 */
async function fetchWeather(city, units = process.env.WEATHER_UNITS || 'metric') {
  const normalizedCity = (city || '').trim();
  if (!normalizedCity) {
    return {
      success: false,
      code: 'MISSING_CITY',
      message:
        "I didn't catch which city you're asking about. Could you please tell me the city name?",
    };
  }

  const key = cacheKey(normalizedCity, units);
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) {
    logger.info('Weather cache hit', { city: normalizedCity, units });
    return { success: true, data: cached.payload, cached: true };
  }

  try {
    const appid = getApiKey();
    const started = Date.now();

    const response = await axios.get(BASE_URL, {
      params: {
        q: normalizedCity,
        appid,
        units,
      },
      timeout: API_TIMEOUT_MS,
      validateStatus: (s) => s < 500,
    });

    const elapsed = Date.now() - started;
    logger.info('OpenWeatherMap response', {
      city: normalizedCity,
      status: response.status,
      latencyMs: elapsed,
    });

    if (response.status === 404 || response.data?.cod === '404' || response.data?.cod === 404) {
      return {
        success: false,
        code: 'CITY_NOT_FOUND',
        message:
          "I couldn't find that city. Could you please check the spelling and try again?",
      };
    }

    if (response.status === 401) {
      return {
        success: false,
        code: 'AUTH_ERROR',
        message:
          "I'm unable to access the weather service due to a configuration issue. Please try again later.",
      };
    }

    if (response.status !== 200) {
      return {
        success: false,
        code: 'UPSTREAM_ERROR',
        message:
          "I apologize, but I'm unable to fetch the weather right now. Please try again later.",
      };
    }

    const data = normalizeWeather(response.data, units);
    cache.set(key, { expires: Date.now() + CACHE_TTL_MS, payload: data });

    return { success: true, data, cached: false };
  } catch (error) {
    logger.error('Weather fetch failed', {
      city: normalizedCity,
      code: error.code,
      message: error.message,
      status: error.response?.status,
    });

    if (error.code === 'CONFIG_ERROR') {
      return {
        success: false,
        code: 'CONFIG_ERROR',
        message:
          "I'm unable to access the weather service due to a configuration issue. Please try again later.",
      };
    }

    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return {
        success: false,
        code: 'TIMEOUT',
        message:
          "I'm having trouble reaching the weather service right now. Could you try asking again in a moment?",
      };
    }

    if (error.response?.status === 404) {
      return {
        success: false,
        code: 'CITY_NOT_FOUND',
        message:
          "I couldn't find that city. Could you please check the spelling and try again?",
      };
    }

    return {
      success: false,
      code: 'UNKNOWN_ERROR',
      message:
        "I apologize, but I'm unable to fetch the weather right now. Please try again later.",
    };
  }
}

module.exports = { fetchWeather, buildSpokenResponse };
