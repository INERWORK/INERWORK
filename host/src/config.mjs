// Where Inerwork Host keeps what it knows: the server, the shared folders and
// the session it was paired with. Everything stays in one folder of the user
// that runs the host, readable only by that user.

import { randomUUID } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { join } from "node:path";

export const VERSION = "0.1.0";

export const MODES = ["read_only", "workspace_write", "full_access"];

export function homeDir(env = process.env) {
  if (env.INERWORK_HOST_HOME) return env.INERWORK_HOST_HOME;
  if (process.platform === "win32" && env.APPDATA) return join(env.APPDATA, "inerwork-host");
  return join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "inerwork-host");
}

function ensureDir(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (process.platform !== "win32") chmodSync(dir, 0o700);
}

function readJson(path, fallback) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
  try {
    return JSON.parse(text);
  } catch {
    // A file that no longer parses is set aside, never silently overwritten.
    renameSync(path, `${path}.invalid`);
    return fallback;
  }
}

/** Write through a private temporary file and rename it, so a crash never leaves half a file. */
export function writePrivate(path, value) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  renameSync(temporary, path);
}

export class Store {
  constructor(dir = homeDir()) {
    this.dir = dir;
    ensureDir(dir);
    this.hostPath = join(dir, "host.json");
    this.sessionPath = join(dir, "session.json");
    this.resumePath = join(dir, "resume.json");
  }

  /** Server address, host name, shared folders and agent launch settings. */
  host() {
    const host = readJson(this.hostPath, {});
    return {
      server: host.server ?? null,
      api_url: host.api_url ?? null,
      ws_url: host.ws_url ?? null,
      allow_plain_http: host.allow_plain_http === true,
      name: host.name || hostname().slice(0, 64),
      shares: Array.isArray(host.shares) ? host.shares : [],
      adapters: host.adapters ?? null,
      connection: host.connection ?? null,
    };
  }

  saveHost(host) {
    writePrivate(this.hostPath, host);
  }

  updateHost(change) {
    const host = this.host();
    const next = change(host) ?? host;
    this.saveHost(next);
    return next;
  }

  /** The paired session: its refresh token and the account it signs in as. */
  session() {
    return readJson(this.sessionPath, null);
  }

  saveSession(session) {
    writePrivate(this.sessionPath, session);
  }

  forgetSession() {
    rmSync(this.sessionPath, { force: true });
    rmSync(this.resumePath, { force: true });
  }

  /** Remembered coding-agent sessions, so a later task resumes the same conversation. */
  resume() {
    const value = readJson(this.resumePath, []);
    return Array.isArray(value) ? value : [];
  }

  saveResume(entries) {
    writePrivate(this.resumePath, entries.slice(-200));
  }
}
