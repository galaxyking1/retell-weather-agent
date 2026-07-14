/**
 * Extract city (+ optional units) from Retell custom function payloads.
 *
 * Standard Retell body:
 *   { name: "get_weather", call: {...}, args: { city: "London" } }
 *
 * Payload: args only:
 *   { city: "London" }
 *
 * Also accepts flat { city } and nested variations for robustness.
 */

function extractCityAndUnits(body = {}) {
  const args = body.args && typeof body.args === 'object' ? body.args : {};

  const city =
    args.city ||
    args.location ||
    args.city_name ||
    body.city ||
    body.location ||
    body.city_name ||
    null;

  let units =
    args.units ||
    body.units ||
    process.env.WEATHER_UNITS ||
    'metric';

  // Normalize common spoken unit requests
  const u = String(units).toLowerCase();
  if (['f', 'fahrenheit', 'imperial', 'us'].includes(u)) {
    units = 'imperial';
  } else {
    units = 'metric';
  }

  return {
    city: city ? String(city).trim() : null,
    units,
    functionName: body.name || null,
    callId: body.call?.call_id || body.call?.callId || null,
  };
}

module.exports = { extractCityAndUnits };
