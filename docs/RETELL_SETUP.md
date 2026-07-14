# Retell AI Agent Setup Guide

This project exposes a **custom function webhook** that Retell calls mid-conversation to fetch live weather.

Official docs: [Custom Function](https://docs.retellai.com/build/single-multi-prompt/custom-function)

---

## 1. Create a Retell account

1. Go to [https://retell.ai](https://retell.ai) → Sign up
2. Verify email
3. Dashboard → **API Keys** → copy your API key
4. Optional: set `RETELL_API_KEY` in your webhook `.env` for signature verification

---

## 2. Deploy this webhook first

You need a public HTTPS URL before wiring the agent:

```bash
# After setting WEATHER_API_KEY in Vercel/Render env vars
vercel --prod
# Webhook: https://YOUR_APP.vercel.app/get-weather
```

Verify:

```bash
curl https://YOUR_APP.vercel.app/health
curl -X POST https://YOUR_APP.vercel.app/get-weather \
  -H "Content-Type: application/json" \
  -d '{"name":"get_weather","args":{"city":"London"}}'
```

---

## 3. Create the agent

1. Retell Dashboard → **Agents** → **Create Agent**
2. Choose **Single Prompt** (recommended for this demo)
3. Configure:

| Setting | Value |
|--------|--------|
| Name | Weather Assistant |
| Voice | Rachel, Daniel, or any clear professional voice |
| Language | English |
| Responsiveness / temperature | Balanced (~0.7) |

4. Paste the system prompt from [`SYSTEM_PROMPT.md`](./SYSTEM_PROMPT.md)

---

## 4. Add the custom function

1. In the agent editor → **Tools** / **Functions** → **+ Add** → **Custom Function**
2. Configure:

| Field | Value |
|------|--------|
| Name | `get_weather` |
| Description | Get the current weather for a city. Call this whenever the user asks about weather and has provided a city name. |
| Method | `POST` |
| URL | `https://YOUR_APP.vercel.app/get-weather` |
| Timeout | `10000` ms (10s) recommended |
| Speak during execution | **On** (e.g. "Let me check that for you") |
| Speak after execution | **On** |

### Parameter JSON schema

```json
{
  "type": "object",
  "required": ["city"],
  "properties": {
    "city": {
      "type": "string",
      "description": "City name to look up weather for, e.g. London, New York, Paris, Tokyo"
    },
    "units": {
      "type": "string",
      "description": "Temperature units: metric for Celsius (default) or imperial for Fahrenheit",
      "enum": ["metric", "imperial"]
    }
  }
}
```

### Payload mode

- **Payload: args only** = OFF (default): body is `{ name, call, args }` — **supported**
- **Payload: args only** = ON: body is `{ city, units }` — **also supported**

### Optional headers

```
Content-Type: application/json
```

If you set `REQUIRE_RETELL_SIGNATURE=true` on the server, Retell automatically sends `X-Retell-Signature` — do not invent this header yourself.

### Response variables (optional)

You can map dynamic variables from the JSON response, for example:

| Variable | JSON path |
|---------|-----------|
| `weather_city` | `data.city` |
| `weather_temp` | `data.temperature` |
| `spoken` | `spokenResponse` |

---

## 5. Prompt tip (required for reliable tool use)

Add this line to the agent prompt (already included in `SYSTEM_PROMPT.md`):

```
When the user provides a city name for a weather question, call the get_weather function immediately.
```

---

## 6. Test in dashboard

1. Click **Test** / web call in the Retell dashboard
2. Say: **"What's the weather in London?"**
3. Confirm:
   - Agent acknowledges and calls `get_weather`
   - Webhook returns in under ~2 seconds
   - Agent speaks temperature and conditions
4. Say: **"What about Atlantis?"** → graceful not-found message
5. Check your server logs / `/monitoring` for the request

---

## 7. Phone number (optional for full demo)

1. Retell Dashboard → **Phone Numbers**
2. Buy or connect a number
3. Bind it to your Weather Assistant agent
4. Call from your mobile and record the demo

---

## 8. Expected webhook payloads

### From Retell (standard)

```json
{
  "name": "get_weather",
  "call": {
    "call_id": "call_xxx",
    "agent_id": "agent_xxx"
  },
  "args": {
    "city": "London",
    "units": "metric"
  }
}
```

### Successful response (your server)

```json
{
  "success": true,
  "data": {
    "city": "London",
    "country": "GB",
    "temperature": 18,
    "feelsLike": 16,
    "humidity": 65,
    "windSpeed": 3.2,
    "condition": "Clouds",
    "description": "partly cloudy",
    "units": "metric",
    "spokenResponse": "Currently in London, GB, it's 18 degrees Celsius and partly cloudy..."
  },
  "spokenResponse": "Currently in London, GB, it's 18 degrees Celsius and partly cloudy...",
  "cached": false,
  "latencyMs": 420
}
```

Retell stringifies this JSON and injects it into the LLM context so the agent can speak naturally.

---

## 9. Security checklist

- [ ] `WEATHER_API_KEY` only in host env vars (never committed)
- [ ] Optional: set `RETELL_API_KEY` + `REQUIRE_RETELL_SIGNATURE=true` in production
- [ ] Optional: allowlist Retell IP `100.20.5.228` on firewall if you lock down the host
- [ ] Rate limiting enabled (default 60 req/min)

---

## 10. Troubleshooting

| Symptom | Fix |
|--------|-----|
| Agent never calls function | Strengthen prompt; ensure function name is `get_weather` and description is clear |
| 401 from webhook | Signature required but request unsigned — set `REQUIRE_RETELL_SIGNATURE=false` for testing |
| CONFIG_ERROR | Missing `WEATHER_API_KEY` on deploy platform |
| City always not found | Wait ~10 min after creating OpenWeatherMap key; ensure free Current Weather API is enabled |
| Slow (>2s) | Check region of deploy; enable cache (default 120s TTL); confirm OWM latency |
