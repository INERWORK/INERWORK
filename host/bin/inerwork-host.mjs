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
import { readyAgents, rememberingYes, runCli } from "../src/signin.mjs";
import { start } from "../src/start.mjs";

const SCRIPT = realpathSync(fileURLToPath(import.meta.url));
// The pinned adapters' lockfile: beside the script where the console's installer
// put it, or the desktop app's own in a checkout.
const BESIDE = join(dirname(SCRIPT), "runtime-lock");
const RUNTIME_LOCK = existsSync(BESIDE) ? BESIDE : join(dirname(SCRIPT), "..", "..", "desktop", "runtime");

const HELP = `Inerwork Host ${VERSION}

Usage: inerwork-host <command> [options]

  start [server] [--code CODE] [--name NAME] [--yes] [--no-service] [--no-login]
        Everything below in one go: link this machine, share ~/inerwork, set up and
        sign in to Claude Code or Codex, and keep it running. Safe to run again.
  pair <server> [--code CODE] [--name NAME] [--yes]
        Link this machine to your account on an Inerwork server. Create the code in
        the console: Settings > Servers > Add a server (valid for ten minutes).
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
                            As root, install --user NAME makes a system unit that runs as NAME.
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

/** Link this machine; `confirm` is asked with the account the code signs in as, before the code is spent. */
async function link(store, { address, code, name, apiUrl, wsUrl, allowPlain = false, confirm }) {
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
  const account = await previewCode(fetch, endpoints, code, next.name);
  if (!(await confirm(account, server))) throw new Error("Not paired.");
  const previous = store.session();
  if (previous?.refresh_token) await logout(fetch, endpoints, previous.refresh_token, next.name);
  store.forgetSession();
  const tokens = await redeemCode(fetch, endpoints, code, next.name);
  await labelSession(fetch, endpoints, tokens.access_token, next.name);
  store.saveHost({ ...next, connection: randomUUID() });
  store.saveSession({
    refresh_token: tokens.refresh_token,
    account: { id: account.id, email: account.email, full_name: account.full_name ?? null },
    server,
    paired_at: new Date().toISOString(),
  });
  return { account, name: next.name };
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
  const typed = code ?? (await ask("Pairing code (console: Settings > Servers > Add a server): "));
  const linked = await link(store, {
    address,
    code: typed,
    name,
    apiUrl,
    wsUrl,
    allowPlain,
    confirm: async (account, server) => {
      console.log(`\nThis code signs in as ${account.full_name ? `${account.full_name} <${account.email}>` : account.email} on ${server}.`);
      console.log("Agents of that account will be able to work in the folders you share on this machine.");
      return yes || ["y", "yes", "s", "si", "sí"].includes((await ask("Allow? [y/N] ")).toLowerCase());
    },
  });
  console.log(`\nPaired as "${linked.name}". Next: inerwork-host share add <folder> --full-access, then inerwork-host serve`);
}

async function begin(store, args) {
  const options = {
    code: option(args, "--code"),
    name: option(args, "--name"),
    apiUrl: option(args, "--api-url"),
    allowPlain: flag(args, "--allow-plain-http"),
    yes: flag(args, "--yes"),
    // An image or a supervisor that already runs `serve` says so.
    service: flag(args, "--no-service") || process.env.INERWORK_HOST_MANAGED === "1" ? false : undefined,
    login: flag(args, "--no-login") ? false : undefined,
  };
  return start(store, { ...options, server: args[0] }, {
    ask,
    say: (message) => console.log(message),
    link,
    isSetUp: () => availableAgents(store.host().adapters).length > 0,
    setup: () => setup([], () => {}),
    ready: () => readyAgents(store.host().adapters),
    login: (agent) => runCli(agent, "login").status === 0,
    installService: () => service.install(SCRIPT),
  });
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
    console.log(`Shared ${path} (${mode}). A running \`serve\` picks it up within a minute.`);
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

function setup(args, say = console.log) {
  const from = option(args, "--from") ?? RUNTIME_LOCK;
  const target = runtimeDir();
  for (const file of ["package.json", "package-lock.json"]) {
    if (!existsSync(join(from, file))) throw new Error(`No ${file} in ${from}. Use --from <inerwork>/desktop/runtime`);
  }
  mkdirSync(target, { recursive: true });
  for (const file of ["package.json", "package-lock.json"]) copyFileSync(join(from, file), join(target, file));
  for (const file of ["platform-bridge.mjs", "platform-bridge.mts", "platform-http.mjs"]) {
    if (existsSync(join(from, file))) copyFileSync(join(from, file), join(target, file));
  }
  say(`Installing the pinned adapters into ${target} ...`);
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const result = spawnSync(npm, ["ci", "--ignore-scripts", "--include=optional", "--no-audit", "--no-fund", "--loglevel=error"], {
    cwd: target,
    stdio: "inherit",
    env: { ...process.env, NPM_CONFIG_UPDATE_NOTIFIER: "false", NPM_CONFIG_REGISTRY: "https://registry.npmjs.org/" },
  });
  if (result.status !== 0) throw new Error("npm could not install the adapters.");
  say(`Ready: ${availableAgents().join(", ") || "none"}. Sign in with: inerwork-host login claude (or codex)`);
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
      const signedIn = runCli(agent, "status", "ignore").status === 0;
      console.log(`  ${label}: ${signedIn ? "signed in" : `not signed in (inerwork-host login ${agent})`}`);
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
      if (!told) log("Not linked yet. In Inerwork: Settings > Servers > Add a server, and paste the command here.");
      told = true;
      await new Promise((resolve) => setTimeout(resolve, 5000));
      continue;
    }
    told = false;
    const host = store.host();
    const agents = new Agents({
      configured: host.adapters,
      connection: host.connection ?? "unpaired",
      resume: () => store.resume(),
      saveResume: (entries) => store.saveResume(entries),
    });
    const context = { shares: [], agents };
    // Read again on every heartbeat: a folder shared or an account signed in while
    // this runs is offered in the console without a restart.
    const signedIn = rememberingYes();
    const hello = async () => {
      const now = store.host();
      context.shares = resolveShares(now.shares);
      const ready = await readyAgents(now.adapters, signedIn);
      return { type: "hello", version: VERSION, capabilities: capabilities(now.name, context.shares, ready) };
    };
    const first = await hello();
    if (context.shares.length === 0) log("No folder is shared yet; agents can do nothing here until you share one.");
    if (first.capabilities.host.agents.length === 0) log("Nobody is signed in to Claude Code or Codex here yet: inerwork-host login claude");
    log(`Serving ${context.shares.length} folder(s) for ${host.server} as "${host.name}".`);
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
    case "start":
      return begin(store, args);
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
      const user = option(args, "--user");
      if (action === "install" && user) return void service.installForUser(SCRIPT, user);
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
