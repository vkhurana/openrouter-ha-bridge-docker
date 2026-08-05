import { SimpleMqttClient } from "./simpleMqtt.js";

const SENSOR_DEFS = [
  [
    "key_label",
    "OpenRouter Key Label",
    null,
    "mdi:credit-card-outline",
  ],
  [
    "key_is_free_tier",
    "OpenRouter Key Plan",
    null,
    "mdi:badge-account",
  ],
  [
    "usage_all_time",
    "OpenRouter USD Used (All Time)",
    "$",
    "mdi:cash-usd",
  ],
  [
    "usage_daily",
    "OpenRouter USD Used (Today)",
    "$",
    "mdi:cash-usd",
  ],
  [
    "usage_weekly",
    "OpenRouter USD Used (Week)",
    "$",
    "mdi:cash-usd",
  ],
  [
    "usage_monthly",
    "OpenRouter USD Used (Month)",
    "$",
    "mdi:cash-usd",
  ],
  [
    "key_limit",
    "OpenRouter Per-Key Limit",
    "$",
    "mdi:cash-clock",
  ],
  [
    "key_limit_remaining",
    "OpenRouter Per-Key Remaining",
    "$",
    "mdi:cash-check",
  ],
  [
    "monthly_limit_percent_used",
    "OpenRouter Monthly Limit Used",
    "%",
    "mdi:chart-donut",
  ],
  [
    "monthly_limit_percent_remaining",
    "OpenRouter Monthly Limit Remaining",
    "%",
    "mdi:chart-donut-outline",
  ],
  [
    "monthly_limit_reset_in",
    "OpenRouter Monthly Limit Reset In",
    "s",
    "mdi:timer-sand",
    "duration",
  ],
  [
    "monthly_limit_resets_at",
    "OpenRouter Monthly Limit Resets At",
    null,
    "mdi:calendar-clock",
  ],
  [
    "key_limit_reset",
    "OpenRouter Key Limit Reset",
    null,
    "mdi:calendar-clock",
  ],
];

export function createMqttClient(mqttConfig) {
  return new SimpleMqttClient(mqttConfig.url, {
    username: mqttConfig.username,
    password: mqttConfig.password,
  });
}

export function getDiscoveryShape(state) {
  return SENSOR_DEFS.map(([key]) => state[key] != null).join(":");
}

function discoveryTopic(config, key) {
  return `${config.mqtt.discoveryPrefix}/sensor/${config.device.id}/${key}/config`;
}

function stateTopic(config) {
  return `${config.mqtt.baseTopic}/state`;
}

function availabilityTopic(config) {
  return `${config.mqtt.baseTopic}/availability`;
}

export async function publishDiscovery(client, config, state) {
  const device = {
    identifiers: [config.device.id],
    name: config.device.name,
    manufacturer: "OpenRouter",
    model: "Key Usage Bridge",
  };

  for (const [key, name, unit, icon, deviceClass] of SENSOR_DEFS) {
    const topic = discoveryTopic(config, key);

    // An empty retained discovery config tells Home Assistant to remove an
    // entity that was previously announced but is no longer in the API data.
    if (state[key] == null) {
      await publish(client, topic, "", true);
      continue;
    }

    const payload = {
      name,
      unique_id: `${config.device.id}_${key}`,
      state_topic: stateTopic(config),
      availability_topic: availabilityTopic(config),
      value_template: `{{ value_json.${key} }}`,
      json_attributes_topic: stateTopic(config),
      device,
      icon,
    };

    if (unit) payload.unit_of_measurement = unit;
    if (deviceClass) payload.device_class = deviceClass;

    await publish(client, topic, payload, true);
  }
}

export async function publishAvailability(client, config, status) {
  await publish(client, availabilityTopic(config), status, true);
}

export async function publishState(client, config, state) {
  await publish(client, stateTopic(config), state, true);
}

function publish(client, topic, payload, retain = false) {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    client.publish(topic, body, { qos: 0, retain }, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}
