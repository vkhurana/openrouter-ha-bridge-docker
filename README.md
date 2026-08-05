# OpenRouter Home Assistant MQTT Bridge

Publish OpenRouter key usage to Home Assistant over MQTT.

**OpenRouter Home Assistant MQTT Bridge** reads your OpenRouter key information from the `/api/v1/key` endpoint, normalizes it, and publishes Home Assistant MQTT Discovery entities for spending sensors.

It is designed to be lightweight: there are no npm package dependencies, and the Docker setup runs the bridge with zero external libraries.

---

## Features

- Publishes OpenRouter key usage to Home Assistant via MQTT.
- Creates Home Assistant sensors automatically with MQTT Discovery.
- Tracks all-time, daily, weekly, and monthly USD spending.
- Tracks per-key spending cap, remaining cap, and reset time.
- Removes discovery entities when a previously available API field disappears.
- Publishes retained state and availability topics for reliable Home Assistant restarts.
- Publishes key label and plan (free tier status).
- Runs without npm dependencies.

---

## Screenshots

Home Assistant MQTT device and sensor entities:

<img src="docs/images/pic-1.png" alt="OpenRouter usage sensors in Home Assistant" width="640">

---

## Home Assistant entities

The bridge publishes these sensors:

| Sensor | Example |
| --- | --- |
| `OpenRouter Key Label` | `my-key` |
| `OpenRouter Key Plan` | `false` |
| `OpenRouter USD Used (All Time)` | `$3.42` |
| `OpenRouter USD Used (Today)` | `$0.12` |
| `OpenRouter USD Used (Week)` | `$0.85` |
| `OpenRouter USD Used (Month)` | `$3.42` |
| `OpenRouter Per-Key Limit` | `$50.00` |
| `OpenRouter Per-Key Remaining` | `$46.58` |
| `OpenRouter Monthly Limit Used` | `25%` |
| `OpenRouter Monthly Limit Remaining` | `75%` |
| `OpenRouter Monthly Limit Reset In` | `129600 s` |
| `OpenRouter Monthly Limit Resets At` | `Aug 6, 2026, 12:00 PM UTC` |
| `OpenRouter Key Limit Reset` | `2025-01-15T00:00:00Z` |

All sensor values come from the retained JSON state payload on `openrouter/usage/state`, with bridge availability published on `openrouter/usage/availability`.

---

## How it works

1. The bridge reads the `OPENROUTER_API_KEY` environment variable.
2. It requests key information from the OpenRouter `/api/v1/key` endpoint.
3. It normalizes the response into simple values suitable for MQTT state payloads.
4. It publishes MQTT Discovery configs so Home Assistant creates the sensors automatically.
5. It periodically republishes the current usage state and availability.

Default MQTT topics:

```text
homeassistant/sensor/openrouter_usage/...
openrouter/usage/state
openrouter/usage/availability
```

---

## Requirements

- Linux with Docker and Docker Compose.
- Home Assistant with MQTT enabled.
- A working MQTT broker, such as the Mosquitto add-on.
- A valid OpenRouter API key (`sk-or-v1-...`).

---

## Docker on Linux

1. Copy `.env.example` to `.env`.
2. Edit `.env` with your MQTT settings and OpenRouter API key.
3. Start the bridge:

```sh
docker compose up -d --build
```

View logs:

```sh
docker compose logs -f
```

Stop the bridge:

```sh
docker compose down
```

You can also run the image without Compose:

```sh
docker build -t openrouter-ha-bridge .
docker run -d \
  --name openrouter-ha-bridge \
  --restart unless-stopped \
  --env-file .env \
  openrouter-ha-bridge
```

---

## Manual start

If Node.js is installed and available in your terminal:

```sh
node src/index.js
```

Or through npm:

```sh
npm start
```

---

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | (required) | Your OpenRouter API key (`sk-or-v1-...`). |
| `MQTT_URL` | `mqtt://homeassistant.local:1883` | MQTT broker URL. The built-in MQTT client supports `mqtt://`. |
| `MQTT_USERNAME` | empty | MQTT username. |
| `MQTT_PASSWORD` | empty | MQTT password. |
| `POLL_SECONDS` | `60` | How often to publish usage updates. |
| `MQTT_BASE_TOPIC` | `openrouter/usage` | MQTT state/availability topic prefix. |
| `HA_DISCOVERY_PREFIX` | `homeassistant` | Home Assistant MQTT discovery prefix. |
| `DEVICE_ID` | `openrouter_usage` | Home Assistant device identifier. |
| `DEVICE_NAME` | `OpenRouter Usage` | Home Assistant device name. |

---

## Example Home Assistant dashboard cards

All-time usage card:

```yaml
type: gauge
entity: sensor.openrouter_usd_used_all_time
name: OpenRouter Total
min: 0
max: 100
severity:
  green: 0
  yellow: 50
  red: 100
```

Per-key remaining card:

```yaml
type: gauge
entity: sensor.openrouter_per_key_remaining
name: OpenRouter Remaining
min: 0
max: 50
severity:
  green: 20
  yellow: 10
  red: 0
```

---

## Repository contents

```text
.
├── .env.example
├── .dockerignore
├── Dockerfile
├── docker-compose.yml
├── README.md
├── package.json
└── src/
    ├── config.js
    ├── index.js
    ├── mqttHa.js
    ├── openrouterKey.js
    └── simpleMqtt.js
```

### Main files

- `src/index.js` — bridge entry point and polling loop.
- `src/config.js` — environment/config loading.
- `src/openrouterKey.js` — OpenRouter key request and normalization.
- `src/mqttHa.js` — Home Assistant MQTT Discovery and state publishing.
- `src/simpleMqtt.js` — minimal MQTT client implementation.

---

## Development / validation

This project has no npm dependencies. To validate JavaScript syntax:

```sh
npm run check
```

The check script runs `node --check` against the source files.

---

## Troubleshooting

### Sensors do not appear in Home Assistant

- Confirm MQTT is enabled in Home Assistant.
- Confirm your MQTT broker URL, username, and password in `.env`.
- Confirm Home Assistant MQTT Discovery is enabled.
- Check the bridge logs for MQTT connection errors.

### Usage values are not updating

- Confirm your `OPENROUTER_API_KEY` is correct.
- Run the bridge manually with `node src/index.js` to see foreground logs.

---

## Security and privacy

- Do not commit `.env`.
- The bridge does not publish your API key or MQTT password to Home Assistant.
- MQTT state payloads contain spending information only.
- All requests go directly from the container to `openrouter.ai`.

---

## Notes and limitations

This project uses the OpenRouter `/api/v1/key` endpoint. It is not a separately documented public API.

Because of that, endpoint paths or response formats may change without notice. If that happens, update the bridge before relying on it for automations or monitoring.
