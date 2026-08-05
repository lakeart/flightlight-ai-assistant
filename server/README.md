# Flight Proxy

The QuickApp calls this local proxy for domestic one-way flight searches.

## Start

```powershell
npm.cmd run flight-server
```

The service listens on `0.0.0.0:8787`. The current QuickApp development URL is configured as `http://192.168.43.102:8787` in `src/helper/flightConfig.js`. Update it whenever the computer's LAN address changes.

The proxy uses the installed Microsoft Edge by default. Override it when needed:

```powershell
$env:BROWSER_EXECUTABLE='C:\path\to\browser.exe'
npm.cmd run flight-server
```

Set `$env:HEADLESS='false'` only for local visual debugging.

## Endpoints

- `GET /health`
- `POST /api/flights/search`

Example body:

```json
{
  "origin": "北京",
  "destination": "上海",
  "departure_date": "2026-06-21",
  "departure_time_start": "06:00",
  "departure_time_end": "12:00",
  "adults": 1,
  "cabin": "economy"
}
```

## Provider limitations

The adapters do not bypass CAPTCHA, login, access controls, or anti-bot challenges. If a provider blocks automated access or changes its page structure, the response contains a warning and an exact provider search link instead of fabricated flight data or prices.
