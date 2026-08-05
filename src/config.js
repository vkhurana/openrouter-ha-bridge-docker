import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;

    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) process.env[key] = value;
  }
}

function intEnv(name, fallback) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig() {
  loadDotEnv(path.resolve(process.cwd(), ".env"));

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error(
      "OPENROUTER_API_KEY is required. Set it in .env or as an environment variable."
    );
  }

  return {
    openrouter: {
      apiKey,
      keyUrl: "https://openrouter.ai/api/v1/key",
    },
    mqtt: {
      url: process.env.MQTT_URL || "mqtt://homeassistant.local:1883",
      username: process.env.MQTT_USERNAME || undefined,
      password: process.env.MQTT_PASSWORD || undefined,
      baseTopic: process.env.MQTT_BASE_TOPIC || "openrouter/usage",
      discoveryPrefix: process.env.HA_DISCOVERY_PREFIX || "homeassistant",
    },
    device: {
      id: process.env.DEVICE_ID || "openrouter_usage",
      name: process.env.DEVICE_NAME || "OpenRouter Usage",
    },
    pollSeconds: intEnv("POLL_SECONDS", 60),
  };
}
