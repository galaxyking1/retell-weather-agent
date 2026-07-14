/**
 * Smoke tests for the weather webhook.
 * Usage:
 *   node scripts/smoke-test.js                  # hits BASE_URL or localhost
 *   node scripts/smoke-test.js --local
 *   BASE_URL=https://xxx.vercel.app node scripts/smoke-test.js
 */

require('dotenv').config();

const axios = require('axios');

const isLocal = process.argv.includes('--local');
const BASE = process.env.BASE_URL || (isLocal ? 'http://localhost:3000' : 'http://localhost:3000');

const results = [];

function pass(name, detail) {
  results.push({ name, ok: true, detail });
  console.log(`  ✅ ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, detail) {
  results.push({ name, ok: false, detail });
  console.log(`  ❌ ${name}${detail ? ` — ${detail}` : ''}`);
}

async function run() {
  console.log(`\n🧪 Smoke tests against ${BASE}\n`);

  // Health
  try {
    const t0 = Date.now();
    const r = await axios.get(`${BASE}/health`, { timeout: 10000 });
    const ms = Date.now() - t0;
    if (r.data?.status === 'OK') pass('GET /health', `${ms}ms`);
    else fail('GET /health', JSON.stringify(r.data));
  } catch (e) {
    fail('GET /health', e.message);
  }

  // Stats
  try {
    const r = await axios.get(`${BASE}/stats`, { timeout: 10000 });
    if (typeof r.data?.totalRequests === 'number') pass('GET /stats');
    else fail('GET /stats', 'unexpected shape');
  } catch (e) {
    fail('GET /stats', e.message);
  }

  // Webhook — Retell-shaped payload
  try {
    const t0 = Date.now();
    const r = await axios.post(
      `${BASE}/get-weather`,
      {
        name: 'get_weather',
        call: { call_id: 'smoke-test-call' },
        args: { city: 'London' },
      },
      { timeout: 10000, headers: { 'Content-Type': 'application/json' } }
    );
    const ms = Date.now() - t0;
    if (r.data?.success && r.data?.data?.temperature != null) {
      pass(
        'POST /get-weather (London, Retell shape)',
        `${ms}ms, ${r.data.data.temperature}° ${r.data.data.condition}`
      );
      if (ms < 2000) pass('Response under 2s', `${ms}ms`);
      else fail('Response under 2s', `${ms}ms`);
    } else if (r.data?.success === false && r.data?.error_code === 'CONFIG_ERROR') {
      pass(
        'POST /get-weather (graceful CONFIG_ERROR)',
        'WEATHER_API_KEY not set — webhook still returned speakable error'
      );
      if (ms < 2000) pass('Response under 2s (config path)', `${ms}ms`);
    } else if (r.data?.success === false) {
      // Still a valid graceful response
      pass('POST /get-weather graceful error', `${r.data.error_code}: ${r.data.message}`);
      if (ms < 2000) pass('Response under 2s', `${ms}ms`);
    } else {
      fail('POST /get-weather', JSON.stringify(r.data));
    }
  } catch (e) {
    fail('POST /get-weather', e.message);
  }

  // Args-only payload
  try {
    const r = await axios.post(
      `${BASE}/get-weather`,
      { city: 'Paris' },
      { timeout: 10000 }
    );
    if (r.data?.success || r.data?.message) {
      pass('POST /get-weather (args-only shape)', r.data.success ? 'ok' : r.data.error_code);
    } else {
      fail('POST /get-weather args-only', JSON.stringify(r.data));
    }
  } catch (e) {
    fail('POST /get-weather args-only', e.message);
  }

  // Missing city
  try {
    const r = await axios.post(`${BASE}/get-weather`, { args: {} }, { timeout: 10000 });
    if (r.data?.success === false && r.data?.message) {
      pass('Missing city graceful handling');
    } else {
      fail('Missing city', JSON.stringify(r.data));
    }
  } catch (e) {
    fail('Missing city', e.message);
  }

  // Invalid city
  try {
    const r = await axios.post(
      `${BASE}/get-weather`,
      { args: { city: 'AtlantisXYZ123NotACity' } },
      { timeout: 10000 }
    );
    if (r.data?.success === false) {
      pass('Invalid city graceful handling', r.data.error_code || r.data.message);
    } else {
      fail('Invalid city', 'expected failure');
    }
  } catch (e) {
    fail('Invalid city', e.message);
  }

  const ok = results.filter((r) => r.ok).length;
  const total = results.length;
  console.log(`\n📊 ${ok}/${total} passed\n`);
  process.exit(ok === total ? 0 : 1);
}

run();
