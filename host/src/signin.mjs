// Claude Code's and Codex's own sign-in, made on this machine by its owner. This
// module starts the official CLIs and asks them whether somebody is signed in;
// it never opens, reads or copies what they store.

import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { availableAgents, runtimeDir } from "./ops/agents.mjs";

export const CLI_AGENTS = { claude: "claude_code", codex: "codex" };
const STATUS_TIMEOUT_MS = 20_000;

export function cli(agent, runtime = runtimeDir()) {
  if (agent === "claude") {
    const os = process.platform === "darwin" ? "darwin" : process.platform === "win32" ? "win32" : "linux";
    const arch = process.arch === "arm64" ? "arm64" : "x64";
    const binary = join(runtime, "node_modules", `@anthropic-ai/claude-agent-sdk-${os}-${arch}`, process.platform === "win32" ? "claude.exe" : "claude");
    return { command: binary, login: ["auth", "login"], status: ["auth", "status"] };
  }
  if (agent === "codex") {
    return {
      command: process.execPath,
      prefix: [join(runtime, "node_modules", "@openai", "codex", "bin", "codex.js")],
      login: ["login", "--device-auth"],
      status: ["login", "status"],
    };
  }
  throw new Error("Choose claude or codex");
}

export function runCli(agent, which, stdio = "inherit") {
  const tool = cli(agent);
  if (!existsSync(tool.prefix?.[0] ?? tool.command)) throw new Error(`${agent} is not set up here. Run: inerwork-host setup`);
  return spawnSync(tool.command, [...(tool.prefix ?? []), ...tool[which]], { stdio, encoding: "utf8" });
}

/** Whether the CLI itself says somebody is signed in; `exit 0` is its yes. */
function asks(agent) {
  const tool = cli(agent);
  if (!existsSync(tool.prefix?.[0] ?? tool.command)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const child = spawn(tool.command, [...(tool.prefix ?? []), ...tool.status], { stdio: "ignore", timeout: STATUS_TIMEOUT_MS });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

/**
 * The coding agents that can answer now: set up here and signed in. An adapter the
 * owner configured with a command of their own is theirs to sign in, so it counts.
 */
export async function readyAgents(configured = null, signedIn = asks) {
  const found = [];
  for (const [name, agent] of Object.entries(CLI_AGENTS)) {
    if (!availableAgents(configured).includes(agent)) continue;
    if (configured?.[agent] || (await signedIn(name))) found.push(agent);
  }
  return found;
}

/** `asks`, keeping a yes for a while: a running host looks often and each look starts the CLI. */
export function rememberingYes(ask = asks, keepMs = 10 * 60_000, now = Date.now) {
  const until = new Map();
  return async (agent) => {
    if ((until.get(agent) ?? 0) > now()) return true;
    const yes = await ask(agent);
    if (yes) until.set(agent, now() + keepMs);
    else until.delete(agent);
    return yes;
  };
}
