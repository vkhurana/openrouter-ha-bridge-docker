import { loadConfig } from "./config.js";
import { fetchOpenrouterKey, flattenForMqtt } from "./openrouterKey.js";
import {
  createMqttClient,
  getDiscoveryShape,
  publishAvailability,
  publishDiscovery,
  publishState,
} from "./mqttHa.js";

const config = loadConfig();
console.log(`Connecting to MQTT: ${config.mqtt.url}`);
console.log("If the connection succeeds, you will see 'MQTT connected.'.");

const client = createMqttClient(config.mqtt);

let discoveryShape = null;
let running = false;

client.on("connect", async () => {
  console.log("MQTT connected.");
  discoveryShape = null;
  try {
    await publishAvailability(client, config, "online");
    await pollOnce();
  } catch (error) {
    console.error(error.message);
  }
});

client.on("error", (error) => {
  console.error(`MQTT error: ${error.message}`);
});

async function pollOnce() {
  if (running) return;
  running = true;

  try {
    const snapshot = await fetchOpenrouterKey(config.openrouter);
    const state = flattenForMqtt(snapshot);

    const nextDiscoveryShape = getDiscoveryShape(state);

    if (nextDiscoveryShape !== discoveryShape) {
      await publishDiscovery(client, config, state);
      discoveryShape = nextDiscoveryShape;
    }

    await publishAvailability(client, config, "online");
    await publishState(client, config, state);

    console.log(
      `Published OpenRouter usage: $${state.usage_all_time} all-time, $${state.usage_daily} today, $${state.usage_weekly} this week, $${state.usage_monthly} this month.`
    );
  } catch (error) {
    await publishAvailability(client, config, "offline").catch(() => {});
    console.error(`Poll failed: ${error.message}`);
  } finally {
    running = false;
  }
}

setInterval(pollOnce, config.pollSeconds * 1000);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await publishAvailability(client, config, "offline").catch(() => {});
    client.end();
    process.exit(0);
  });
}
