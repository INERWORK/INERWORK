// The few API calls a host makes: pairing, refreshing its session, saying what
// it is, and signing out. Tokens never leave this module except into the store.

import { platform as osPlatform } from "node:os";
import { VERSION } from "./config.mjs";
import { route } from "./endpoints.mjs";

export function platform() {
  const name = osPlatform();
  if (name === "darwin") return "macos";
  if (name === "win32") return "windows";
  return "linux";
}

export class Revoked extends Error {}

/** A pairing code that is spent, wrong or too old: another one may be tried. */
class CodeExpired extends Error {
  expired = true;
}

function refuseCode(response) {
  if (response.ok) return;
  if (response.status === 429) throw new Error("Too many attempts. Wait a minute and try again.");
  if (response.status >= 500) throw new Error(`The server answered ${response.status}.`);
  throw new CodeExpired("That code has expired or was already used. Create a new one.");
}

function userAgent(name) {
  // Not a browser name, so the Active sessions list does not call it one.
  return `InerworkHost/${VERSION} (${platform()}; ${name.replace(/[^\w .-]/g, "").slice(0, 64)})`;
}

async function call(fetchImpl, url, { method = "POST", body, token, name }) {
  const headers = { "user-agent": userAgent(name), accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetchImpl(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  return response;
}

export async function previewCode(fetchImpl, endpoints, code, name) {
  const response = await call(fetchImpl, route(endpoints, "/api/v1/auth/pairing-codes/preview"), {
    body: { code },
    name,
  });
  refuseCode(response);
  return response.json();
}

export async function redeemCode(fetchImpl, endpoints, code, name) {
  const response = await call(fetchImpl, route(endpoints, "/api/v1/auth/pairing-codes/redeem"), {
    body: { code },
    name,
  });
  refuseCode(response);
  return response.json();
}

/** Label the session as an Inerwork app on this platform; only such a session may hold a device socket. */
export async function labelSession(fetchImpl, endpoints, accessToken, name) {
  const response = await call(fetchImpl, route(endpoints, "/api/v1/sessions/current/app"), {
    method: "PUT",
    body: { platform: platform(), version: VERSION },
    token: accessToken,
    name,
  });
  if (!response.ok) throw new Error(`The server refused to register this host (${response.status}).`);
}

export async function refresh(fetchImpl, endpoints, refreshToken, name) {
  const response = await call(fetchImpl, route(endpoints, "/api/v1/auth/refresh"), {
    body: { refresh_token: refreshToken },
    name,
  });
  if (response.status === 401 || response.status === 403) throw new Revoked("The server ended this host's session.");
  if (!response.ok) throw new Error(`The server answered ${response.status}.`);
  return response.json();
}

export async function logout(fetchImpl, endpoints, refreshToken, name) {
  try {
    await call(fetchImpl, route(endpoints, "/api/v1/auth/logout"), {
      body: { refresh_token: refreshToken },
      name,
    });
  } catch {
    // Best effort: the local copy is forgotten either way.
  }
}
