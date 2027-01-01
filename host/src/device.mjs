// The host's connection to its server: one outbound WebSocket to the device
// hub, opened with the host's own session. Nothing listens on this machine; the
// server reaches it only through this socket, and only for the person who paired it.
//
// The socket reconnects on its own - a network drop, a server restart - and
// stops for good only when the server refuses the session: signed out from
// Active sessions, or past the session's lifetime.

import { labelSession, refresh, Revoked } from "./api.mjs";
import { VERSION } from "./config.mjs";
import { deviceSocket, discover } from "./endpoints.mjs";
import { dispatch } from "./dispatch.mjs";
import { Refusal } from "./ops/refusal.mjs";

const PING_SECONDS = 25;
/** How often the host looks again at what it can offer, and says so when it changed. */
const LOOK_AGAIN_SECONDS = 30;
/** Agents keep running this long after the socket drops, so a short outage does not end a task. */
export const AGENT_GRACE_SECONDS = 300;

export function backoff(failures) {
  return Math.min(1000 * 2 ** Math.min(failures, 6), 60_000);
}

function answer(id, outcome) {
  if (outcome.ok) return { type: "result", id, ok: true, value: outcome.value ?? {} };
  const error = outcome.error;
  const kind = error instanceof Refusal ? error.kind : "io";
  return {
    type: "result",
    id,
    ok: false,
    value: {},
    error: String(error?.message ?? "failed").slice(0, 2000),
    kind: String(kind).slice(0, 32),
  };
}

/**
 * Serve one socket until it ends. Resolves with "revoked" when the server refused
 * the session, otherwise with the reason it ended.
 */
export function serveSocket(socket, context, hello, log = () => {}, lookAgainMs = LOOK_AGAIN_SECONDS * 1000) {
  return new Promise((resolve) => {
    const running = new Map();
    let ping;
    let look;
    let looking = false;
    let said = "";
    const announce = async () => {
      if (looking) return;
      looking = true;
      try {
        const frame = await hello();
        const text = JSON.stringify(frame);
        if (text !== said) {
          said = text;
          send(frame);
        }
      } catch (error) {
        log(`Could not read what this host offers: ${error.message}`);
      } finally {
        looking = false;
      }
    };
    const send = (frame) => {
      if (socket.readyState === 1) socket.send(JSON.stringify(frame));
    };
    socket.addEventListener("open", () => {
      void announce();
      look = setInterval(() => void announce(), lookAgainMs);
      ping = setInterval(() => send({ type: "ping" }), PING_SECONDS * 1000);
      log("connected");
    });
    socket.addEventListener("message", async (event) => {
      let frame;
      try {
        frame = JSON.parse(typeof event.data === "string" ? event.data : Buffer.from(event.data).toString("utf8"));
      } catch {
        return;
      }
      if (frame?.type === "call" && typeof frame.id === "string" && typeof frame.op === "string") {
        const controller = new AbortController();
        running.set(frame.id, controller);
        let outcome;
        try {
          outcome = { ok: true, value: await dispatch(context, frame.op, frame.args ?? {}, frame.id, controller.signal) };
        } catch (error) {
          outcome = { ok: false, error };
        }
        running.delete(frame.id);
        if (!controller.signal.aborted) send(answer(frame.id, outcome));
      } else if (frame?.type === "cancel" && typeof frame.id === "string") {
        running.get(frame.id)?.abort();
        running.delete(frame.id);
        context.agents.cancelCall(frame.id);
      }
    });
    const finish = (reason) => {
      clearInterval(ping);
      clearInterval(look);
      for (const controller of running.values()) controller.abort();
      running.clear();
      resolve(reason);
    };
    socket.addEventListener("close", (event) => {
      // 4403: the session is no longer one that may hold a computer.
      finish(event.code === 4403 ? "revoked" : `closed (${event.code})`);
    });
    socket.addEventListener("error", () => {});
  });
}

/**
 * Keep the host connected until the session is revoked or `stop` fires.
 *
 * @param {{ store: import("./config.mjs").Store, context: object, hello: () => object, fetchImpl?: typeof fetch, WebSocketImpl?: typeof WebSocket, log?: (m: string) => void, stop?: AbortSignal }} options
 */
export async function run({ store, context, hello, fetchImpl = fetch, WebSocketImpl = WebSocket, log = console.log, stop }) {
  let failures = 0;
  let grace = null;
  const sleep = (ms) =>
    new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      stop?.addEventListener("abort", () => {
        clearTimeout(timer);
        resolve();
      }, { once: true });
    });
  while (!stop?.aborted) {
    const host = store.host();
    const session = store.session();
    if (!session?.refresh_token) {
      context.agents.closeAll();
      return "unpaired";
    }
    let ended;
    try {
      const endpoints = await discover(host, fetchImpl);
      const pair = await refresh(fetchImpl, endpoints, session.refresh_token, host.name);
      if (store.session()?.paired_at !== session.paired_at) continue;
      // Saved before it is used: a refresh token works once, and a crash must not lose the new one.
      store.saveSession({ ...session, refresh_token: pair.refresh_token, refreshed_at: new Date().toISOString() });
      await labelSession(fetchImpl, endpoints, pair.access_token, host.name);
      const socket = new WebSocketImpl(deviceSocket(endpoints).href, ["device", `access_token.${pair.access_token}`]);
      const closing = () => socket.close(1000);
      stop?.addEventListener("abort", closing, { once: true });
      const serving = serveSocket(socket, context, hello, log);
      socket.addEventListener("open", () => {
        failures = 0;
        if (grace) {
          clearTimeout(grace);
          grace = null;
        }
      }, { once: true });
      ended = await serving;
      stop?.removeEventListener("abort", closing);
    } catch (error) {
      ended = error instanceof Revoked ? "revoked" : `failed: ${error.message}`;
    }
    // Linked again meanwhile, perhaps to another account: that session is the one to
    // serve now, and the end of the old one must not forget it.
    if (store.session() && store.session().paired_at !== session.paired_at) {
      context.agents.closeAll();
      failures = 0;
      continue;
    }
    if (ended === "revoked") {
      context.agents.closeAll();
      store.forgetSession();
      log("The server ended this host's session. Pair it again: inerwork-host pair <address>");
      return "revoked";
    }
    log(`The connection ended (${ended}); trying again.`);
    if (!grace) {
      grace = setTimeout(() => {
        grace = null;
        context.agents.closeAll();
      }, AGENT_GRACE_SECONDS * 1000);
      grace.unref?.();
    }
    failures += 1;
    await sleep(backoff(failures));
  }
  if (grace) clearTimeout(grace);
  context.agents.closeAll();
  return "stopped";
}
