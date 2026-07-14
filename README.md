# Retell AI Weather Agent

Production-grade **voice weather assistant** for [Retell AI](https://retell.ai): mid-call custom function → your webhook → [OpenWeatherMap](https://openweathermap.org/api) → natural spoken reply.

Built as a Yokeru-style technical test demonstrating **webhook integration**, **real-time API calls**, **error handling**, **logging**, and **monitoring**.

```
Caller ──voice──► Retell AI ──POST /get-weather──► Your Webhook ──► OpenWeatherMap
                     ▲                                    │
                     └──────── spokenResponse + JSON ─────┘
```

![Architecture](docs/architecture.svg)

---

## Features

- Real-time weather via voice (Retell custom function)
- Multi-city support with natural language city extraction (by Retell LLM)
- Sub-2-second webhook target (cache + 4s upstream timeout)
- Graceful errors: missing city, invalid city, timeout, auth/config failures
- Structured JSON logging for production debugging
- Health check, stats API, and monitoring dashboard
- Optional Retell `X-Retell-Signature` verification
- Rate limiting + security headers
- Deployable to Vercel, Render, or Railway

---

## Quick start

### 1. Prerequisites

- Node.js 18+
- [OpenWeatherMap](https://openweathermap.org/api) free API key
- [Retell AI](https://retell.ai) account (for the voice agent)
- Optional: [Vercel CLI](https://vercel.com/docs/cli) for deploy

### 2. Install

```bash
git clone https://github.com/galaxyking1/retell-weather-agent.git
cd retell-weather-agent
npm install
cp .env.example .env
```

Edit `.env`:

```env
WEATHER_API_KEY=your_openweathermap_api_key
PORT=3000
WEATHER_UNITS=metric
```

### 3. Run locally

```bash
npm start
# or: npm run dev
```

| Endpoint | Description |
|----------|-------------|
| `GET /health` | Health check |
| `POST /get-weather` | Retell webhook |
| `GET /test-weather?city=London` | Manual test |
| `GET /stats` | Metrics JSON |
| `GET /monitoring` | Dashboard UI |

### 4. Smoke test

```bash
# Terminal 1
npm start

# Terminal 2
npm run test:local
```

### 5. Manual curl

```bash
# Health
curl http://localhost:3000/health

# Retell-shaped payload
curl -X POST http://localhost:3000/get-weather \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"get_weather\",\"args\":{\"city\":\"London\"}}"

# Args-only payload
curl -X POST http://localhost:3000/get-weather \
  -H "Content-Type: application/json" \
  -d "{\"city\":\"Tokyo\",\"units\":\"metric\"}"
```

---

## Deploy

### Vercel (recommended)

```bash
npm i -g vercel
vercel login
vercel --prod
```

Set environment variables in the Vercel dashboard (or CLI):

```bash
vercel env add WEATHER_API_KEY
# optional:
vercel env add RETELL_API_KEY
vercel env add REQUIRE_RETELL_SIGNATURE
```

Webhook URL:

```text
https://YOUR_PROJECT.vercel.app/get-weather
```

### Render

1. New **Web Service** from this repo  
2. Build: `npm install`  
3. Start: `node src/server.js`  
4. Env: `WEATHER_API_KEY`  
5. Webhook: `https://YOUR_APP.onrender.com/get-weather`

### Railway

1. New project from repo  
2. Start command: `npm start`  
3. Set `WEATHER_API_KEY`  
4. Use the generated public URL + `/get-weather`

---

## Retell AI configuration

Full step-by-step: **[docs/RETELL_SETUP.md](docs/RETELL_SETUP.md)**  
System prompt: **[docs/SYSTEM_PROMPT.md](docs/SYSTEM_PROMPT.md)**

### Custom function (summary)

| Field | Value |
|-------|--------|
| Name | `get_weather` |
| Method | `POST` |
| URL | `https://YOUR_APP.vercel.app/get-weather` |
| Parameters | `city` (string, required), `units` (metric \| imperial) |
| Speak during / after | On |

Parameter schema:

```json
{
  "type": "object",
  "required": ["city"],
  "properties": {
    "city": {
      "type": "string",
      "description": "City name, e.g. London, New York, Paris"
    },
    "units": {
      "type": "string",
      "enum": ["metric", "imperial"],
      "description": "metric = Celsius, imperial = Fahrenheit"
    }
  }
}
```

---

## Project structure

```text
retell-weather-agent/
├── src/
│   ├── server.js              # Express app (Vercel entry)
│   ├── weather.js             # OpenWeatherMap client + cache
│   ├── logger.js              # Structured JSON logging
│   ├── stats.js               # In-memory metrics
│   ├── extractCity.js         # Retell payload parsing
│   ├── middleware/retellAuth.js
│   └── routes/weather.js      # POST /get-weather
├── public/monitoring.html
├── scripts/smoke-test.js
├── docs/
│   ├── RETELL_SETUP.md
│   ├── SYSTEM_PROMPT.md
│   ├── PROPOSAL_TEMPLATE.md
│   └── architecture.svg
├── package.json
├── vercel.json
├── .env.example
└── README.md
```

---

## Error handling

| Scenario | Behavior |
|----------|----------|
| No city in payload | Friendly prompt to provide a city |
| City not found (404) | Ask to check spelling |
| Upstream timeout | Ask to try again shortly |
| Missing API key | Config error message (no crash) |
| Unexpected errors | Generic apology; always HTTP 200 to Retell so the LLM can speak |

Webhook responses always include a speakable `message` / `spokenResponse` so the agent degrades gracefully mid-call.

---

## Performance

| Target | Approach |
|--------|----------|
| &lt; 2s webhook | 4s axios timeout, in-memory cache (default 120s TTL) |
| Cold starts | Keep health checks warm; cache after first hit |
| Free-tier OWM | Rate limit 60 req/min (configurable) |

Measure with:

```bash
curl -w "time_total=%{time_total}\n" -o /dev/null -s \
  -X POST https://YOUR_APP.vercel.app/get-weather \
  -H "Content-Type: application/json" \
  -d '{"args":{"city":"London"}}'
```

---

## Security

- API keys via environment variables only
- Optional Retell signature verification (`REQUIRE_RETELL_SIGNATURE=true`)
- `helmet` security headers
- Rate limiting on weather routes
- Input size limits on JSON body
- Optional Retell IP allowlist: `100.20.5.228`

---

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `WEATHER_API_KEY` | Yes | OpenWeatherMap API key |
| `PORT` | No | Default `3000` |
| `WEATHER_UNITS` | No | `metric` (default) or `imperial` |
| `WEATHER_CACHE_TTL_SECONDS` | No | Default `120` |
| `WEATHER_API_TIMEOUT_MS` | No | Default `4000` |
| `RETELL_API_KEY` | No | For signature verification |
| `REQUIRE_RETELL_SIGNATURE` | No | `true` in production |
| `WEBHOOK_SECRET` | No | Bypass secret for manual tests |
| `RATE_LIMIT_PER_MINUTE` | No | Default `60` |
| `LOG_LEVEL` | No | `debug` \| `info` \| `warn` \| `error` |

---

## Testing checklist

- [ ] Valid city (London, New York, Tokyo)
- [ ] Phrasings: "How's the weather in …", "Temperature in …"
- [ ] Invalid city → graceful spoken error
- [ ] No city → agent asks for city
- [ ] Webhook &lt; 2s (warm)
- [ ] Logs show request + latency
- [ ] `/health` and `/monitoring` work on deploy
- [ ] Real Retell web call or phone call

---

## Yokeru submission

See **[docs/PROPOSAL_TEMPLATE.md](docs/PROPOSAL_TEMPLATE.md)** for proposal wording, links checklist, and demo video outline.

---

## Author

**Great Alabi King**  
- Email: redelix333@gmail.com  
- GitHub: [github.com/galaxyking1](https://github.com/galaxyking1)  
- Portfolio: https://e1q2x5sjcne1-d.space-z.ai  

## License

MIT
