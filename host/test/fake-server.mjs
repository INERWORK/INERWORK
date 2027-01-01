// A stand-in for an Inerwork server, for tests: the console's endpoint
// discovery, the pairing and session routes, and the device hub's socket.
// The socket side is a minimal RFC 6455 server - text frames only.

import { createHash } from "node:crypto";
import { createServer } from "node:http";

function frame(text) {
  const payload = Buffer.from(text);
  const length = payload.length;
  const head = length < 126 ? Buffer.from([0x81, length]) : length < 65536
    ? Buffer.from([0x81, 126, length >> 8, length & 255])
    : (() => {
        const b = Buffer.alloc(10);
        b[0] = 0x81;
        b[1] = 127;
        b.writeBigUInt64BE(BigInt(length), 2);
        return b;
      })();
  return Buffer.concat([head, payload]);
}

function closeFrame(code) {
  return Buffer.from([0x88, 2, code >> 8, code & 255]);
}

function reader(onText) {
  let buffer = Buffer.alloc(0);
  return (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      if (buffer.length < 2) return;
      const opcode = buffer[0] & 15;
      let length = buffer[1] & 127;
      let offset = 2;
      if (length === 126) {
        if (buffer.length < 4) return;
        length = buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (buffer.length < 10) return;
        length = Number(buffer.readBigUInt64BE(2));
        offset = 10;
      }
      const masked = buffer[1] & 128;
      const maskOffset = offset;
      if (masked) offset += 4;
      if (buffer.length < offset + length) return;
      const payload = Buffer.from(buffer.subarray(offset, offset + length));
      if (masked) for (let i = 0; i < payload.length; i++) payload[i] ^= buffer[maskOffset + (i % 4)];
      buffer = buffer.subarray(offset + length);
      if (opcode === 1) onText(payload.toString("utf8"));
    }
  };
}

export async function startFakeServer() {
  const state = {
    codes: new Map([["good-code", { id: "00000000-0000-0000-0000-000000000001", email: "owner@example.com", full_name: "Owner" }]]),
    refreshTokens: new Set(),
    labelled: [],
    hellos: [],
    subprotocols: [],
    socket: null,
    waiting: new Map(),
    frames: [],
    onHello: null,
  };
  let counter = 0;
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null;
    const json = (status, value) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(value === undefined ? "" : JSON.stringify(value));
    };
    const origin = `http://127.0.0.1:${server.address().port}`;
    switch (`${request.method} ${request.url}`) {
      case "GET /api/public/endpoints":
        return json(200, { api_url: origin, ws_url: origin.replace("http", "ws") });
      case "POST /api/v1/auth/pairing-codes/preview":
        return state.codes.has(body.code) ? json(200, state.codes.get(body.code)) : json(400, {});
      case "POST /api/v1/auth/pairing-codes/redeem": {
        if (!state.codes.has(body.code)) return json(400, {});
        state.codes.delete(body.code);
        const refresh = `refresh-${++counter}`;
        state.refreshTokens.add(refresh);
        return json(200, { access_token: `access-${counter}`, refresh_token: refresh });
      }
      case "POST /api/v1/auth/refresh": {
        if (!state.refreshTokens.delete(body.refresh_token)) return json(401, {});
        const refresh = `refresh-${++counter}`;
        state.refreshTokens.add(refresh);
        return json(200, { access_token: `access-${counter}`, refresh_token: refresh });
      }
      case "PUT /api/v1/sessions/current/app":
        state.labelled.push({ auth: request.headers.authorization, body, agent: request.headers["user-agent"] });
        response.writeHead(204);
        return response.end();
      case "POST /api/v1/auth/logout":
        state.refreshTokens.delete(body.refresh_token);
        response.writeHead(204);
        return response.end();
      default:
        return json(404, {});
    }
  });
  server.on("upgrade", (request, socket) => {
    const key = request.headers["sec-websocket-key"];
    const accept = createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    state.subprotocols.push(request.headers["sec-websocket-protocol"]);
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
        `Sec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: device\r\n\r\n`,
    );
    state.socket = socket;
    socket.on("data", reader((text) => {
      const message = JSON.parse(text);
      state.frames.push(message);
      if (message.type === "hello") {
        state.hellos.push(message);
        state.onHello?.();
      }
      if (message.type === "result") {
        state.waiting.get(message.id)?.(message);
        state.waiting.delete(message.id);
      }
    }));
    socket.on("error", () => {});
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  let calls = 0;
  return {
    state,
    origin: `http://127.0.0.1:${server.address().port}`,
    call(op, args) {
      const id = `call-${++calls}`;
      return new Promise((resolve) => {
        state.waiting.set(id, resolve);
        state.socket.write(frame(JSON.stringify({ type: "call", id, op, args })));
      });
    },
    revoke() {
      state.socket.write(closeFrame(4403));
      state.socket.end();
    },
    hello() {
      return state.hellos.length > 0
        ? Promise.resolve(state.hellos.at(-1))
        : new Promise((resolve) => {
            state.onHello = () => resolve(state.hellos.at(-1));
          });
    },
    close() {
      state.socket?.destroy();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}
