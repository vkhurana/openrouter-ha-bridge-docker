import { EventEmitter } from "node:events";
import net from "node:net";

function encodeString(value) {
  const body = Buffer.from(String(value), "utf8");
  const len = Buffer.alloc(2);
  len.writeUInt16BE(body.length, 0);
  return Buffer.concat([len, body]);
}

function encodeRemainingLength(length) {
  const bytes = [];
  do {
    let encoded = length % 128;
    length = Math.floor(length / 128);
    if (length > 0) encoded |= 128;
    bytes.push(encoded);
  } while (length > 0);
  return Buffer.from(bytes);
}

function packet(typeAndFlags, variableHeader, payload = Buffer.alloc(0)) {
  const remaining = variableHeader.length + payload.length;
  return Buffer.concat([
    Buffer.from([typeAndFlags]),
    encodeRemainingLength(remaining),
    variableHeader,
    payload,
  ]);
}

function connectPacket(options) {
  const clientId =
    options.clientId || `or-${Math.random().toString(16).slice(2)}`;
  const keepaliveSeconds = options.keepaliveSeconds || 60;
  let flags = 0b00000010;
  const payload = [encodeString(clientId)];

  if (options.username) {
    flags |= 0b10000000;
    payload.push(encodeString(options.username));
  }
  if (options.password) {
    flags |= 0b01000000;
    payload.push(encodeString(options.password));
  }

  const variableHeader = Buffer.concat([
    encodeString("MQTT"),
    Buffer.from([4, flags, keepaliveSeconds >> 8, keepaliveSeconds & 0xff]),
  ]);

  return packet(0x10, variableHeader, Buffer.concat(payload));
}

function publishPacket(topic, message, retain) {
  const fixedHeader = retain ? 0x31 : 0x30;
  return packet(fixedHeader, encodeString(topic), Buffer.from(message, "utf8"));
}

export class SimpleMqttClient extends EventEmitter {
  constructor(url, options = {}) {
    super();
    this.url = new URL(url);
    if (this.url.protocol !== "mqtt:") {
      throw new Error("Built-in MQTT client only supports mqtt:// URLs.");
    }
    this.options = options;
    this.queue = [];
    this.connected = false;
    this.ended = false;
    this.receiveBuffer = Buffer.alloc(0);
    this.keepaliveSeconds = options.keepaliveSeconds || 60;
    this.keepaliveTimer = null;
    this.reconnectTimer = null;
    this.connect();
  }

  connect() {
    if (this.ended) return;

    const host = this.url.hostname;
    const port = Number(this.url.port || 1883);
    this.socket = net.createConnection({ host, port }, () => {
      this.socket.write(connectPacket({ ...this.options, keepaliveSeconds: this.keepaliveSeconds }));
    });
    this.socket.setTimeout(15000, () => {
      this.emit(
        "error",
        new Error(`MQTT connection timed out: ${host}:${port}`)
      );
      this.socket.destroy();
    });

    this.socket.on("data", (chunk) => this.handleData(chunk));

    this.socket.on("error", (error) => this.emit("error", error));
    this.socket.on("close", () => {
      this.connected = false;
      this.stopKeepalive();
      this.receiveBuffer = Buffer.alloc(0);
      if (!this.ended) {
        this.reconnectTimer = setTimeout(() => this.connect(), 5000);
      }
    });
  }

  handleData(chunk) {
    this.receiveBuffer = Buffer.concat([this.receiveBuffer, chunk]);

    while (this.receiveBuffer.length >= 2) {
      let remainingLength = 0;
      let multiplier = 1;
      let index = 1;
      let encoded;

      do {
        if (index >= this.receiveBuffer.length) return;
        encoded = this.receiveBuffer[index++];
        remainingLength += (encoded & 0x7f) * multiplier;
        if (index === 5 && encoded & 0x80) {
          this.protocolError("invalid remaining length");
          return;
        }
        multiplier *= 128;
      } while (encoded & 0x80);

      const packetLength = index + remainingLength;
      if (this.receiveBuffer.length < packetLength) return;
      const fixedHeader = this.receiveBuffer[0];
      const body = this.receiveBuffer.subarray(index, packetLength);
      this.receiveBuffer = this.receiveBuffer.subarray(packetLength);
      this.handlePacket(fixedHeader >> 4, body);
    }
  }

  handlePacket(packetType, body) {
    if (packetType !== 2) return;

    if (body.length !== 2) {
      this.protocolError("invalid CONNACK packet");
      return;
    }

    const returnCode = body[1];
    if (returnCode !== 0) {
      this.emit(
        "error",
        new Error(`MQTT broker rejected the login. CONNACK code: ${returnCode}`)
      );
      this.socket.destroy();
      return;
    }

    this.socket.setTimeout(0);
    this.connected = true;
    this.startKeepalive();
    this.emit("connect");
    this.flush();
  }

  protocolError(message) {
    this.emit("error", new Error(`MQTT protocol error: ${message}`));
    this.socket.destroy();
  }

  startKeepalive() {
    this.stopKeepalive();
    const intervalMs = Math.max(1, Math.floor(this.keepaliveSeconds * 500));
    this.keepaliveTimer = setInterval(() => {
      if (this.connected && !this.socket.destroyed) {
        this.socket.write(Buffer.from([0xc0, 0x00]));
      }
    }, intervalMs);
  }

  stopKeepalive() {
    if (this.keepaliveTimer) clearInterval(this.keepaliveTimer);
    this.keepaliveTimer = null;
  }

  publish(topic, message, options = {}, callback = () => {}) {
    const job = { topic, message, retain: Boolean(options.retain), callback };
    if (!this.connected) {
      this.queue.push(job);
      return;
    }
    this.writePublish(job);
  }

  writePublish(job) {
    this.socket.write(
      publishPacket(job.topic, job.message, job.retain),
      job.callback
    );
  }

  flush() {
    const pending = this.queue.splice(0);
    for (const job of pending) this.writePublish(job);
  }

  end() {
    this.ended = true;
    this.stopKeepalive();
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;

    if (this.socket && !this.socket.destroyed) {
      this.socket.write(Buffer.from([0xe0, 0x00]));
      this.socket.end();
    }
  }
}
