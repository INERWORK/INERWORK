// `agent.*` operations: Claude Code and Codex running on this host.
//
// The server speaks the Agent Client Protocol; this host only starts the
// agent's official ACP adapter in a shared folder and carries its lines: what
// the server sends goes to the adapter's stdin, what the adapter writes comes
// back on `agent.poll`. The adapter runs as the user that runs the host and
// uses that user's own sign-in to Claude Code or Codex, made on this machine
// with `inerwork-host login`. The host never reads, copies or sends that
// sign-in anywhere.

import { spawn } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { Refusal } from "./refusal.mjs";
import { killTree } from "./shell.mjs";

export const BUILTIN = ["claude_code", "codex"];
const MAX_SESSIONS = 8;
const MAX_LINE = 4 << 20;
const BUFFER_LIMIT = 16 << 20;
const STDERR_TAIL = 8 << 10;
const MAX_WAIT_MS = 25_000;
const POLL_LINES = 256;

const ENTRY = {
  claude_code: "node_modules/@agentclientprotocol/claude-agent-acp/dist/index.js",
  codex: "node_modules/@agentclientprotocol/codex-acp/dist/index.js",
};

/** Where `inerwork-host setup` installs the pinned adapters, unless the owner points elsewhere. */
export function runtimeDir(env = process.env) {
  if (env.INERWORK_HOST_RUNTIME) return env.INERWORK_HOST_RUNTIME;
  const data = env.XDG_DATA_HOME || join(homedir(), ".local", "share");
  return join(data, "inerwork-host", "runtime");
}

/** How to start one harness's adapter: configured by the owner, or the pinned one. */
export function launchFor(agent, configured = null, env = process.env) {
  const own = configured?.[agent];
  if (own && typeof own.command === "string") {
    return { command: own.command, args: Array.isArray(own.args) ? own.args.map(String) : [], path: null };
  }
  const runtime = runtimeDir(env);
  const entry = join(runtime, ENTRY[agent]);
  if (!existsSync(entry)) return null;
  const path = [dirname(process.execPath), join(runtime, "node_modules", ".bin"), env.PATH ?? ""].join(delimiter);
  return { command: process.execPath, args: [entry], path };
}

/**
 * The process that gives one run its Inerwork tools (the one the desktop app uses): it
 * starts the adapter and offers it a loopback MCP server, whose calls travel back on
 * the same lines as everything else. `.mjs` where a console serves it, `.mts` from a
 * checkout, which Node runs by itself from 22.18.
 */
export function platformBridge(env = process.env) {
  const found = ["platform-bridge.mjs", "platform-bridge.mts"].map((name) => join(runtimeDir(env), name)).find((path) => existsSync(path));
  // The bridge runs only when it is the program Node was given, by its real path.
  return found ? realpathSync(found) : null;
}

export function availableAgents(configured = null, env = process.env) {
  return BUILTIN.filter((agent) => launchFor(agent, configured, env) !== null);
}

class Output {
  constructor() {
    this.base = 0;
    this.items = [];
    this.bytes = 0;
    this.stderr = Buffer.alloc(0);
    this.exit = null;
    this.waiters = new Set();
  }

  push(line) {
    this.items.push(line);
    this.bytes += line.length;
    while (this.bytes > BUFFER_LIMIT && this.items.length > 0) {
      this.bytes -= this.items.shift().length;
      this.base += 1;
    }
    this.notify();
  }

  keepStderr(chunk) {
    this.stderr = Buffer.concat([this.stderr, chunk]);
    if (this.stderr.length > STDERR_TAIL) this.stderr = this.stderr.subarray(this.stderr.length - STDERR_TAIL);
  }

  end() {
    return this.base + this.items.length;
  }

  since(cursor) {
    if (cursor < this.base) throw new Refusal("io", "The agent wrote more than the host keeps; its output was lost.");
    const start = cursor - this.base;
    const lines = this.items.slice(start, start + POLL_LINES);
    return { lines, next: cursor + lines.length };
  }

  notify() {
    for (const wake of this.waiters) wake();
    this.waiters.clear();
  }

  changed(ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.waiters.delete(done);
        resolve();
      }, ms);
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      this.waiters.add(done);
    });
  }
}

function acceptsReference(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function resumeKey(key, root, connection, agent) {
  return createHash("sha256").update(JSON.stringify([key, root, connection, agent])).digest("hex");
}

export class Agents {
  /**
   * @param {{ configured?: object, connection: string, resume: () => object[], saveResume: (e: object[]) => void, spawnImpl?: typeof spawn }} options
   */
  constructor({ configured = null, connection, resume, saveResume, spawnImpl = spawn, env = process.env }) {
    this.configured = configured;
    this.connection = connection;
    this.readResume = resume;
    this.saveResume = saveResume;
    this.spawn = spawnImpl;
    this.env = env;
    this.sessions = new Map();
  }

  async run(op, root, mode, args, callId) {
    switch (op) {
      case "agent.open":
        return this.open(root, mode, args, callId);
      case "agent.send":
        return this.send(args);
      case "agent.poll":
        return this.poll(args);
      case "agent.close":
        return this.close(args);
      case "agent.remember":
        return this.remember(args);
      default:
        throw new Refusal("denied", `This host does not do ${op} yet. Update Inerwork Host.`);
    }
  }

  open(root, mode, args, callId) {
    const agent = args.agent;
    if (!BUILTIN.includes(agent)) {
      throw new Refusal("denied", "This host runs Claude Code and Codex; other ACP agents are not available on it yet.");
    }
    if (args.pi_key || args.gemini_key || args.custom_agent_id) {
      throw new Refusal("denied", "This host does not take vault keys for coding agents; they use their own sign-in here.");
    }
    if (mode !== "full_access") {
      throw new Refusal("denied", "Coding agents run only in a folder shared with full access.");
    }
    if (this.sessions.size >= MAX_SESSIONS) {
      throw new Refusal("denied", `This host already runs ${MAX_SESSIONS} agents; finish one first.`);
    }
    const launch = launchFor(agent, this.configured, this.env);
    if (!launch) {
      throw new Refusal("denied", `${agent === "codex" ? "Codex" : "Claude Code"} is not set up on this host. Run: inerwork-host setup`);
    }
    const env = { ...this.env };
    // The adapter must use its own pinned CLI and never a bridge meant for the desktop.
    for (const name of ["CLAUDE_CODE_EXECUTABLE", "CODEX_PATH", "AGENTICOS_BRIDGE_URL", "AGENTICOS_BRIDGE_TOKEN", "INERWORK_HOST_HOME"]) {
      delete env[name];
    }
    if (launch.path) env.PATH = launch.path;
    if (typeof args.runtime_model === "string" && args.runtime_model.length > 0) {
      if (args.runtime_model.length > 256 || args.runtime_model.startsWith("-") || /[\x00-\x1f\x7f]/.test(args.runtime_model)) {
        throw new Refusal("denied", "Choose a model ID of at most 256 characters without control characters.");
      }
    }
    const bridge = args.platform_tools === true ? platformBridge(this.env) : null;
    if (args.platform_tools === true && !bridge) {
      throw new Refusal("denied", "This host is missing a piece it needs to chat. Run: inerwork-host setup");
    }
    const [command, argv] = bridge
      ? [process.execPath, [bridge, "acp", launch.command, ...launch.args]]
      : [launch.command, launch.args];
    const key = typeof args.resume_key === "string" ? resumeKey(args.resume_key, root, this.connection, agent) : null;
    const remembered = key && !args.fresh_session ? this.readResume().find((item) => item.key === key) : null;
    const child = this.spawn(command, argv, {
      cwd: root,
      env,
      stdio: ["pipe", "pipe", "pipe"],
      detached: process.platform !== "win32",
      windowsHide: true,
    });
    const output = new Output();
    let pending = Buffer.alloc(0);
    let discarding = false;
    child.stdout.on("data", (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      for (let index = pending.indexOf(10); index !== -1; index = pending.indexOf(10)) {
        const line = pending.subarray(0, index).toString("utf8");
        pending = pending.subarray(index + 1);
        if (discarding) discarding = false;
        else output.push(line.endsWith("\r") ? line.slice(0, -1) : line);
      }
      // A line is kept only up to the limit: an adapter that never ends one would otherwise grow without bound.
      if (pending.length > MAX_LINE) {
        pending = Buffer.alloc(0);
        discarding = true;
      }
    });
    // An agent that stopped is reported by `exit`; writing to it must not end the host with it.
    child.stdin.on("error", () => {});
    child.stderr.on("data", (chunk) => output.keepStderr(chunk));
    child.on("error", (error) => {
      output.keepStderr(Buffer.from(`\n${error.message}`));
      output.exit = -1;
      output.notify();
    });
    child.on("close", (code) => {
      output.exit = code ?? -1;
      output.notify();
    });
    const id = randomUUID().replaceAll("-", "");
    this.sessions.set(id, { child, output, key, openedBy: callId, agent, root });
    return {
      id,
      session_id: remembered?.session_id ?? null,
      auth_method: null,
      runtime_name: null,
      model_prefix: null,
      refresh_catalog: false,
      configuration_policy: "session",
      protocol: "acp",
      pi_provider: null,
      gemini_key: false,
      platform_tools_version: bridge ? 1 : 0,
    };
  }

  session(args) {
    const session = this.sessions.get(args.id);
    if (!session) throw new Refusal("not_found", "That agent is not running.");
    return session;
  }

  send(args) {
    const session = this.session(args);
    if (!args.message || typeof args.message !== "object" || Array.isArray(args.message)) {
      throw new Refusal("denied", "An agent message is a JSON object.");
    }
    const line = JSON.stringify(args.message);
    if (line.length > MAX_LINE) throw new Refusal("denied", "That message is too large for an agent.");
    if (!session.child.stdin.writable) throw new Refusal("io", "The agent is not listening.");
    return new Promise((resolve, reject) => {
      session.child.stdin.write(`${line}\n`, (error) =>
        error ? reject(new Refusal("io", `The agent is not listening: ${error.message}`)) : resolve({}),
      );
    });
  }

  async poll(args) {
    const { output } = this.session(args);
    const cursor = Number.isInteger(args.cursor) && args.cursor >= 0 ? args.cursor : 0;
    const wait = Math.min(Math.max(Number(args.wait_ms) || 0, 0), MAX_WAIT_MS);
    const deadline = Date.now() + wait;
    for (;;) {
      const { lines, next } = output.since(cursor);
      const drained = next >= output.end();
      const exit = drained ? output.exit : null;
      if (lines.length > 0 || exit !== null || Date.now() >= deadline) {
        return {
          lines,
          cursor: next,
          exit,
          stderr: exit !== null ? output.stderr.toString("utf8") : null,
        };
      }
      await output.changed(deadline - Date.now());
    }
  }

  close(args) {
    const session = this.sessions.get(args.id);
    if (session) {
      this.sessions.delete(args.id);
      killTree(session.child);
    }
    return {};
  }

  remember(args) {
    const session = this.session(args);
    if (!acceptsReference(args.session_id)) {
      throw new Refusal("denied", "That session reference was not admitted by this runtime.");
    }
    if (session.key) {
      const entries = this.readResume().filter((item) => item.key !== session.key);
      entries.push({ key: session.key, session_id: args.session_id, at: new Date().toISOString() });
      this.saveResume(entries);
    }
    return {};
  }

  /** A cancelled open may have started an agent whose reply nobody saw: stop it. */
  cancelCall(callId) {
    for (const [id, session] of this.sessions) {
      if (session.openedBy === callId) {
        this.sessions.delete(id);
        killTree(session.child);
      }
    }
  }

  closeAll() {
    for (const [id, session] of this.sessions) {
      this.sessions.delete(id);
      killTree(session.child);
    }
  }
}
