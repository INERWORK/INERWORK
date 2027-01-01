// Where a deployment's API and device socket answer, and whether the host may
// talk to them. The device socket carries what the server asks this machine to
// do and the API carries its tokens, so both must be encrypted unless they are
// on this machine or on a private network the owner chose explicitly.

import { isIP } from "node:net";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** 10/8, 172.16/12, 192.168/16, 100.64/10 (Tailscale), fc00::/7 and link-local. */
export function isPrivateAddress(host) {
  const bare = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (LOOPBACK.has(bare) || bare.startsWith("127.")) return true;
  if (isIP(bare) === 4) {
    const [a, b] = bare.split(".").map(Number);
    return (
      a === 10 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254)
    );
  }
  if (isIP(bare) === 6) return /^f[cd]/.test(bare) || bare.startsWith("fe80:");
  return false;
}

export function isLoopback(host) {
  const bare = host.replace(/^\[|\]$/g, "").toLowerCase();
  return LOOPBACK.has(bare) || bare.startsWith("127.");
}

/**
 * Check one address. Plain http/ws is taken for this machine, for a private IP
 * (a LAN, a Tailscale 100.x address) and, with `allowPlain`, for a name the
 * owner configured on purpose (a service on the same Docker network).
 */
export function checkAddress(value, kind, { allowPlain = false } = {}) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`The server named no valid ${kind} address.`);
  }
  if (url.username || url.password) throw new Error(`The ${kind} address must not carry a password.`);
  const secure = kind === "socket" ? "wss:" : "https:";
  const plain = kind === "socket" ? "ws:" : "http:";
  if (url.protocol === secure) return url;
  if (url.protocol === plain && (allowPlain || isPrivateAddress(url.hostname))) return url;
  throw new Error(
    `The server's ${kind} is not on an encrypted address (${url.origin}). Use https, a private network address, or --allow-plain-http for a network you control.`,
  );
}

/** The console's answer to `/api/public/endpoints`, or the addresses the owner set. */
export async function discover(host, fetchImpl = fetch) {
  const allowPlain = host.allow_plain_http;
  if (host.api_url) {
    const api = checkAddress(host.api_url, "API", { allowPlain });
    const ws = checkAddress(host.ws_url || api.href.replace(/^http/, "ws"), "socket", { allowPlain });
    return { api, ws };
  }
  if (!host.server) throw new Error("Pair this host with a server first: inerwork-host pair <address>");
  const server = checkAddress(host.server, "API", { allowPlain });
  const discovery = new URL("/api/public/endpoints", server);
  let answer;
  try {
    const response = await fetchImpl(discovery, { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(String(response.status));
    answer = await response.json();
  } catch {
    throw new Error(`The server at ${server.origin} did not say where its API is.`);
  }
  const api = checkAddress(answer.api_url, "API", { allowPlain });
  const ws = checkAddress(answer.ws_url, "socket", { allowPlain });
  return { api, ws };
}

export function route(endpoints, path) {
  const url = new URL(endpoints.api);
  url.pathname = path;
  url.search = "";
  url.hash = "";
  return url;
}

export function deviceSocket(endpoints) {
  const url = new URL(endpoints.ws);
  url.pathname = "/api/v1/ws/device";
  url.search = "";
  url.hash = "";
  return url;
}

/** A typed address: a bare host means https. */
export function normalizeServer(value) {
  const text = value.trim();
  const withScheme = /^[a-z]+:\/\//i.test(text) ? text : `https://${text}`;
  const url = new URL(withScheme);
  return url.origin;
}
