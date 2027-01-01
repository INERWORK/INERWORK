#!/usr/bin/env node
// Inerwork Host: turns this server, VPS or computer into a place where your
// Inerwork agents work - in the folders you share, with Claude Code and Codex
// signed in here by you. See host/README.md.

import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

import { labelSession, logout, previewCode, redeemCode } from "../src/api.mjs";
import { MODES, Store, VERSION } from "../src/config.mjs";
import { run } from "../src/device.mjs";
import { capabilities } from "../src/dispatch.mjs";
import { discover, normalizeServer } from "../src/endpoints.mjs";
import { Agents, availableAgents, runtimeDir } from "../src/ops/agents.mjs";
import { resolveShares } from "../src/ops/paths.mjs";
import * as service from "../src/service.mjs";

const SCRIPT = realpathSync(fileURLToPath(import.meta.url));
const REPO_RUNTIME = join(dirname(SCRIPT), "..", "..", "desktop", "runtime");

const HELP = `Inerwork Host ${VERSION}

Usage: inerwork-host <command> [options]

  pair <server> [--code CODE] [--name NAME] [--yes]
        Link this machine to your account on an Inerwork server. Create the code in
        the console: Settings > Mobile app > Show a code (valid for one minute).
        --api-url URL        talk to the API at URL instead of asking the console
        --allow-plain-http   accept http:// on a network you control (same Docker network)
  share add <folder> [--full-access | --read-only]
        Let your agents work in <folder>. Full access runs commands and coding agents
        there as this user; read only lets them read files.
  share remove <folder>     Stop sharing <folder>.
  share list                The shared folders.
  setup [--from DIR]        Install the pinned Claude Code and Codex adapters.
  login claude|codex        Sign in to Claude Code or Codex on this machine, as you.
  serve [--wait]            Stay connected and do the work the server asks for.
                            --wait keeps waiting for a pairing (for Docker and services).
  status                    The server, account, shared folders and agents.
  service install|uninstall|status
                            Keep \`serve\` running (systemd user unit or LaunchAgent).
  unpair                    End this host's session on the server and forget it.
`;

function option(args, name) {
  const index = args.indexOf(name);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (value === undefined || value.startsWith("--")) throw new Error(`${name} needs a value`);
  args.splice(index, 2);
  return value;
}

function flag(args, name) {
  const index = args.indexOf(name);
  if (index === -1) return false;
  args.splice(index, 1);
  return true;
}

async function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

async function pair(store, args) {
  const code = option(args, "--code");
  const name = option(args, "--name");
  const apiUrl = option(args, "--api-url");
  const wsUrl = option(args, "--ws-url");
  const allowPlain = flag(args, "--allow-plain-http");
  const yes = flag(args, "--yes");
  const [address] = args;
  if (!address) throw new Error("Name the server: inerwork-host pair https://inerwork.example.com");
  const server = normalizeServer(address);
  const host = store.host();
  const next = {
    ...host,
    server,
    api_url: apiUrl ?? null,
    ws_url: wsUrl ?? null,
    allow_plain_http: allowPlain,
    name: (name ?? host.name).slice(0, 64),
  };
  const endpoints = await discover(next);
  const typed = code ?? (await ask("Pairing code (Settings > Mobile app > Show a code): "));
  const account = await previewCode(fetch, endpoints, typed, next.name);
  console.log(`\nThis code signs in as ${account.full_name ? `${account.full_name} <${account.email}>` : account.email} on ${server}.`);
  console.log("Agents of that account will be able to work in the folders you share on this machine.");
  if (!yes) {
    const answer = (await ask("Allow? [y/N] ")).toLowerCase();
    if (!["y", "yes", "s", "si", "sí"].includes(answer)) throw new Error("Not paired.");
  }
  const previous = store.session();
  if (previous?.refresh_token) await logout(fetch, endpoints, previous.refresh_token, next.name);
  store.forgetSession();
  const tokens = await redeemCode(fetch, endpoints, typed, next.name);
  await labelSession(fetch, endpoints, tokens.access_token, next.name);
  store.saveHost({ ...next, connection: randomUUID() });
  store.saveSession({
    refresh_token: tokens.refresh_token,
    account: { id: account.id, email: account.email, full_name: account.full_name ?? null },
    server,
    paired_at: new Date().toISOString(),
  });
  console.log(`\nPaired as "${next.name}". Next: inerwork-host share add <folder> --full-access, then inerwork-host serve`);
}

function share(store, args) {
  const [action, folder] = args;
  if (action === "list" || action === undefined) {
    const shares = store.host().shares;
    if (shares.length === 0) console.log("No folder is shared yet: inerwork-host share add <folder> --full-access");
    for (const item of shares) console.log(`${item.mode.padEnd(12)} ${item.path}`);
    return;
  }
  if (!folder) throw new Error(`Name the folder: inerwork-host share ${action} <folder>`);
  const path = realpathSync(resolve(folder));
  if (action === "add") {
    const mode = flag(args, "--full-access") ? "full_access" : flag(args, "--read-only") ? "read_only" : null;
    if (!mode) throw new Error("Say how far agents may go: --full-access or --read-only");
    if (!MODES.includes(mode)) throw new Error("Unknown mode");
    if (path === "/" || path === realpathSync(resolve(process.env.HOME ?? "/"))) {
      console.log("Warning: sharing your whole home folder or / gives agents everything this user can reach.");
    }
    store.updateHost((host) => ({
      ...host,
      shares: [...host.shares.filter((item) => item.path !== path), { path, mode }],
    }));
    console.log(`Shared ${path} (${mode}). A running \`serve\` picks it up after a restart.`);
    if (mode === "full_access") {
      console.log("Commands and coding agents there run as this user, without asking each time.");
    }
    return;
  }
  if (action === "remove") {
    store.updateHost((host) => ({ ...host, shares: host.shares.filter((item) => item.path !== path) }));
    console.log(`Stopped sharing ${path}.`);
    return;
  }
  throw new Error(`Unknown share action: ${action}`);
}

function setup(args) {
  const from = option(args, "--from") ?? REPO_RUNTIME;
  const target = runtimeDir();
  for (const file of ["package.json", "package-lock.json"]) {
    if (!existsSync(join(from, file))) throw new Error(`No ${file} in ${from}. Use --from <inerwork>/desktop/runtime`);
  }
  mkdirSync(target, { recursive: true });
  for (const file of ["package.json", "package-lock.json"]) copyFileSync(join(from, file), join(target, file));
  console.log(`Installing the pinned adapters into ${target} ...`);
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const result = spawnSync(npm, ["ci", "--ignore-scripts", "--include=optional", "--no-audit", "--no-fund"], {
    cwd: target,
    stdio: "inherit",
    env: { ...process.env, NPM_CONFIG_REGISTRY: "https://registry.npmjs.org/" },
  });
  if (result.status !== 0) throw new Error("npm could not install the adapters.");
  console.log(`Ready: ${availableAgents().join(", ") || "none"}. Sign in with: inerwork-host login claude (or codex)`);
}

function cli(agent) {
  const runtime = runtimeDir();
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

function runCli(agent, which, stdio = "inherit") {
  const tool = cli(agent);
  if (!existsSync(tool.prefix?.[0] ?? tool.command)) throw new Error(`${agent} is not set up here. Run: inerwork-host setup`);
  return spawnSync(tool.command, [...(tool.prefix ?? []), ...tool[which]], { stdio, encoding: "utf8" });
}

function status(store) {
  const host = store.host();
  const session = store.session();
  console.log(`Inerwork Host ${VERSION} - "${host.name}"`);
  console.log(`Server:  ${host.server ?? "not paired"}`);
  console.log(`Account: ${session?.account?.email ?? "not paired"}`);
  console.log(`Folders: ${host.shares.length === 0 ? "none shared" : ""}`);
  for (const item of host.shares) console.log(`  ${item.mode.padEnd(12)} ${item.path}`);
  const agents = availableAgents(host.adapters);
  console.log(`Agents:  ${agents.length === 0 ? "not set up (inerwork-host setup)" : agents.join(", ")}`);
  for (const [agent, label] of [["claude", "Claude Code"], ["codex", "Codex"]]) {
    try {
      const result = runCli(agent, "status", "pipe");
      const text = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim().split("\n")[0];
      console.log(`  ${label}: ${text || `exit ${result.status}`}`);
    } catch {
      // Not set up: said above.
    }
  }
}

/** `INERWORK_HOST_SHARES=/work:full_access,/docs:read_only` shares folders at start, for images and provisioning. */
function shareFromEnvironment(store) {
  const spec = process.env.INERWORK_HOST_SHARES;
  if (!spec) return;
  const wanted = [];
  for (const item of spec.split(",").map((part) => part.trim()).filter(Boolean)) {
    const at = item.lastIndexOf(":");
    const path = at > 0 ? item.slice(0, at) : item;
    const mode = at > 0 ? item.slice(at + 1) : "full_access";
    if (!MODES.includes(mode)) throw new Error(`INERWORK_HOST_SHARES: unknown mode ${mode} for ${path}`);
    mkdirSync(path, { recursive: true });
    wanted.push({ path: realpathSync(path), mode });
  }
  store.updateHost((host) => ({
    ...host,
    shares: [...host.shares.filter((item) => !wanted.some((w) => w.path === item.path)), ...wanted],
  }));
}

async function serve(store, args) {
  const wait = flag(args, "--wait") || process.env.INERWORK_HOST_WAIT === "1";
  const stop = new AbortController();
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => stop.abort());
  const log = (message) => console.log(`${new Date().toISOString()} ${message}`);
  shareFromEnvironment(store);
  let told = false;
  while (!stop.signal.aborted) {
    if (!store.session()) {
      if (!wait) throw new Error("Pair this host first: inerwork-host pair <server>");
      if (!told) log("Not paired yet. Pair it with: inerwork-host pair <server> --code <code>");
      told = true;
      await new Promise((resolve) => setTimeout(resolve, 5000));
      continue;
    }
    told = false;
    const host = store.host();
    const shares = resolveShares(host.shares);
    if (shares.length === 0) log("No folder is shared yet; agents can do nothing here until you share one.");
    const agents = new Agents({
      configured: host.adapters,
      connection: host.connection ?? "unpaired",
      resume: () => store.resume(),
      saveResume: (entries) => store.saveResume(entries),
    });
    const context = { shares, agents };
    const hello = () => ({
      type: "hello",
      version: VERSION,
      capabilities: capabilities(host.name, shares, availableAgents(host.adapters)),
    });
    log(`Serving ${shares.length} folder(s) for ${host.server} as "${host.name}".`);
    const ended = await run({ store, context, hello, log, stop: stop.signal });
    if (ended !== "revoked" || !wait) {
      process.exitCode = ended === "revoked" ? 3 : 0;
      return;
    }
  }
}

async function unpair(store) {
  const host = store.host();
  const session = store.session();
  if (session?.refresh_token && host.server) {
    try {
      await logout(fetch, await discover(host), session.refresh_token, host.name);
    } catch {
      // Forget locally even when the server cannot be reached.
    }
  }
  store.forgetSession();
  console.log("This host is no longer paired.");
}

async function main(argv) {
  const [command, ...args] = argv;
  const store = new Store();
  switch (command) {
    case "pair":
      return pair(store, args);
    case "share":
      return share(store, args);
    case "setup":
      return setup(args);
    case "login": {
      const result = runCli(args[0], "login");
      process.exitCode = result.status ?? 1;
      return;
    }
    case "serve":
      return serve(store, args);
    case "status":
      return status(store);
    case "service": {
      const action = args[0];
      if (action === "install") return void service.install(SCRIPT);
      if (action === "uninstall") return void service.uninstall();
      if (action === "status") return void service.status();
      throw new Error("Use: inerwork-host service install|uninstall|status");
    }
    case "unpair":
      return unpair(store);
    case "version":
    case "--version":
      console.log(VERSION);
      return;
    case undefined:
    case "help":
    case "--help":
    case "-h":
      console.log(HELP);
      return;
    default:
      throw new Error(`Unknown command: ${command}. See: inerwork-host help`);
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(`inerwork-host: ${error.message}`);
  process.exitCode = 1;
});
