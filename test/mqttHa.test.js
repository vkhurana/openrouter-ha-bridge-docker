import assert from "node:assert/strict";
import test from "node:test";

import { createMqttClient } from "../src/mqttHa.js";
import { flattenForMqtt } from "../src/openrouterKey.js";

test("createMqttClient accepts the MQTT configuration object", () => {
  const client = createMqttClient({
    url: "mqtt://127.0.0.1:1883",
    username: "user",
    password: "password",
  });

  client.on("error", () => {});
  try {
    assert.equal(client.url.protocol, "mqtt:");
    assert.equal(client.url.hostname, "127.0.0.1");
    assert.equal(client.url.port, "1883");
    assert.equal(client.options.username, "user");
    assert.equal(client.options.password, "password");
  } finally {
    client.end();
  }
});

test("flattenForMqtt calculates monthly limit percentages", () => {
  const state = flattenForMqtt({
    source: "openrouter_api",
    captured_at: "2026-08-05T00:00:00.000Z",
    key: {
      label: "monthly-key",
      is_free_tier: false,
      usage: 30,
      usage_daily: 2,
      usage_weekly: 10,
      usage_monthly: 12.5,
      limit: 50,
      limit_remaining: 20,
      limit_reset: null,
    },
  });

  assert.equal(state.monthly_limit_percent_used, 25);
  assert.equal(state.monthly_limit_percent_remaining, 75);
});

test("flattenForMqtt omits monthly limit percentages without a positive limit", () => {
  const state = flattenForMqtt({
    source: "openrouter_api",
    captured_at: "2026-08-05T00:00:00.000Z",
    key: {
      label: "unlimited-key",
      is_free_tier: false,
      usage: 30,
      usage_daily: 2,
      usage_weekly: 10,
      usage_monthly: 12.5,
      limit: null,
      limit_remaining: null,
      limit_reset: null,
    },
  });

  assert.equal(state.monthly_limit_percent_used, null);
  assert.equal(state.monthly_limit_percent_remaining, null);
});

test("flattenForMqtt derives reset duration and a human-readable reset time", () => {
  const state = flattenForMqtt({
    source: "openrouter_api",
    captured_at: "2026-08-05T00:00:00.000Z",
    key: {
      label: "monthly-key",
      is_free_tier: false,
      usage: 30,
      usage_daily: 2,
      usage_weekly: 10,
      usage_monthly: 12.5,
      limit: 50,
      limit_remaining: 20,
      limit_reset: "2026-08-06T12:00:00.000Z",
    },
  });

  assert.equal(state.monthly_limit_reset_in, 129600);
  assert.match(state.monthly_limit_resets_at, /Aug 6, 2026/);
  assert.match(state.monthly_limit_resets_at, /UTC/);
});

test("flattenForMqtt derives the next monthly reset at midnight UTC", () => {
  const state = flattenForMqtt({
    source: "openrouter_api",
    captured_at: "2026-08-05T16:44:15.723Z",
    key: {
      label: "monthly-key",
      is_free_tier: false,
      usage: 30,
      usage_daily: 2,
      usage_weekly: 10,
      usage_monthly: 12.5,
      limit: 50,
      limit_remaining: 20,
      limit_reset: "monthly",
    },
  });

  assert.equal(state.monthly_limit_reset_in, 2272545);
  assert.match(state.monthly_limit_resets_at, /Sep 1, 2026/);
  assert.match(state.monthly_limit_resets_at, /UTC/);
});
