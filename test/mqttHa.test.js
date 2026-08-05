import assert from "node:assert/strict";
import test from "node:test";

import { createMqttClient } from "../src/mqttHa.js";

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
