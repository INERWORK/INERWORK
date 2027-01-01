import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { Store } from "../src/config.mjs";
import { run } from "../src/device.mjs";
import { capabilities, dispatch } from "../src/dispatch.mjs";
import { checkAddress, isPrivateAddress, normalizeServer } from "../src/endpoints.mjs";
import { Agents } from "../src/ops/agents.mjs";
import { authorizeRoot, resolveShares } from "../src/ops/paths.mjs";
import { systemdUnit, launchAgent } from "../src/service.mjs";
import { startFakeServer } from "./fake-server.mjs";

const CLI = fileURLToPath(new URL("../bin/inerwork-host.mjs", import.meta.url));
const FAKE_ADAPTER = fileURLToPath(new URL("./fake-adapter.mjs", import.meta.url));

function temp(prefix) {
  return realpathSync(mkdtempSync(join(tmpdir(), prefix)));
}

function context(shares, agents = null) {
  return {
    shares: resolveShares(shares),
    agents:
      agents ??
      new Agents({ connection: "c", resume: () => [], saveResume: () => {} }),
  };
}

describe("addresses", () => {
  it("takes encrypted addresses and plain ones only on a private network", () => {
    assert.equal(checkAddress("https://inerwork.example.com", "API").host, "inerwork.example.com");
    assert.ok(checkAddress("http://127.0.0.1:8000", "API"));
    assert.ok(checkAddress("http://100.101.102.103:8000", "API"));
    assert.ok(checkAddress("ws://192.168.1.20:8000", "socket"));
    assert.throws(() => checkAddress("http://inerwork.example.com", "API"), /not on an encrypted address/);
    assert.throws(() => checkAddress("ws://8.8.8.8", "socket"), /not on an encrypted address/);
    assert.ok(checkAddress("http://backend:8000", "API", { allowPlain: true }));
    assert.throws(() => checkAddress("https://user:pw@x.example", "API"), /password/);
    assert.equal(isPrivateAddress("100.128.0.1"), false);
    assert.equal(normalizeServer("inerwork.example.com/chat"), "https://inerwork.example.com");
  });
});

describe("shared folders", () => {
  it("refuses folders nobody shared, wider modes, and paths that climb out", async () => {
    const base = temp("ih-share-");
    const shared = join(base, "work");
    const outside = join(base, "secret");
    mkdirSync(join(shared, "project"), { recursive: true });
    mkdirSync(outside);
    writeFileSync(join(outside, "key.txt"), "nope");
    symlinkSync(outside, join(shared, "escape"));
    const ctx = context([{ path: shared, mode: "read_only" }]);

    assert.equal(await authorizeRoot(ctx.shares, join(shared, "project"), "read_only"), join(shared, "project"));
    await assert.rejects(authorizeRoot(ctx.shares, outside, "read_only"), { kind: "denied" });
    await assert.rejects(authorizeRoot(ctx.shares, shared, "full_access"), { kind: "denied" });
    await assert.rejects(authorizeRoot(ctx.shares, "relative", "read_only"), { kind: "denied" });

    const base64 = Buffer.from("hola").toString("base64");
    await assert.rejects(
      dispatch(ctx, "fs.read", { root: shared, mode: "read_only", path: "../secret/key.txt" }),
      { kind: "denied" },
    );
    await assert.rejects(
      dispatch(ctx, "fs.read", { root: shared, mode: "read_only", path: "escape/key.txt" }),
      { kind: "denied" },
    );
    await assert.rejects(
      dispatch(ctx, "fs.write", { root: shared, mode: "read_only", path: "a.txt", data: base64 }),
      { kind: "read_only" },
    );
    await assert.rejects(
      dispatch(ctx, "shell.run", { root: shared, mode: "read_only", command: "true" }),
      { kind: "read_only" },
    );
    await assert.rejects(
      dispatch(ctx, "fs.read", { root: shared, mode: "read_only", path: "x", computer_grant: "g" }),
      { kind: "denied" },
    );
    await assert.rejects(dispatch(ctx, "screen.capture", { root: shared, mode: "read_only" }), { kind: "denied" });
  });

  it("reads, writes, lists and removes inside a full-access folder and runs commands there", async () => {
    const shared = temp("ih-full-");
    const ctx = context([{ path: shared, mode: "full_access" }]);
    const at = (op, args) => dispatch(ctx, op, { root: shared, mode: "full_access", ...args });

    await at("fs.write", { path: "src/app.txt", data: Buffer.from("hola").toString("base64") });
    assert.equal(Buffer.from((await at("fs.read", { path: "src/app.txt" })).data, "base64").toString(), "hola");
    assert.deepEqual(await at("fs.exists", { path: "src/app.txt" }), { exists: true });
    assert.deepEqual(await at("fs.exists", { path: "nope" }), { exists: false });
    const stat = await at("fs.stat", { path: "src/app.txt" });
    assert.equal(stat.size, 4);
    assert.equal(stat.is_dir, false);
    const listed = await at("fs.list", { path: "src" });
    assert.deepEqual(listed.entries.map((entry) => entry.name), ["app.txt"]);
    await assert.rejects(at("fs.read", { path: "src" }), { kind: "is_dir" });
    await assert.rejects(at("fs.read", { path: "missing.txt" }), { kind: "not_found" });

    const ran = await at("shell.run", { command: ["sh", "-c", "cat src/app.txt; echo \"$GREETING\" >&2; exit 3"], env: { GREETING: "adios" } });
    assert.deepEqual(ran, { exit_code: 3, stdout: "hola", stderr: "adios\n" });
    await assert.rejects(at("shell.run", { command: "sleep 5", timeout: 1 }), { kind: "timeout" });

    await at("fs.remove", { path: "src" });
    assert.deepEqual(await at("fs.exists", { path: "src" }), { exists: false });
    await assert.rejects(at("fs.remove", { path: "." }), { kind: "denied" });
    assert.deepEqual(await dispatch(ctx, "system.info", {}), { platform: process.platform === "darwin" ? "macos" : "linux", version: "0.1.0" });
  });

  it("announces its name, folders and agents", () => {
    assert.deepEqual(capabilities("vps", [{ path: "/srv/work", mode: "full_access" }], ["claude_code"]), {
      sandbox_modes: ["full_access"],
      screen: false,
      routine_grants: false,
      host: { name: "vps", folders: [{ path: "/srv/work", mode: "full_access" }], agents: ["claude_code"] },
    });
  });
});

async function collect(ctx, id, cursor, count) {
  const lines = [];
  let next = cursor;
  while (lines.length < count) {
    const answer = await dispatch(ctx, "agent.poll", { id, cursor: next, wait_ms: 5000 });
    lines.push(...answer.lines);
    next = answer.cursor;
    if (answer.exit !== null) break;
  }
  return { lines, cursor: next };
}

describe("coding agents", () => {
  it("carries lines both ways, remembers a session and stops the adapter", async (t) => {
    const shared = temp("ih-agent-");
    const saved = [];
    const agents = new Agents({
      configured: { claude_code: { command: process.execPath, args: [FAKE_ADAPTER] } },
      connection: "conn",
      resume: () => saved,
      saveResume: (entries) => {
        saved.splice(0, saved.length, ...entries);
      },
    });
    t.after(() => agents.closeAll());
    const ctx = context([{ path: shared, mode: "full_access" }], agents);
    const args = { root: shared, mode: "full_access" };
    await assert.rejects(dispatch(ctx, "agent.open", { ...args, agent: "codex" }), { kind: "denied" });
    await assert.rejects(dispatch(ctx, "agent.open", { ...args, agent: "custom", custom_agent_id: "x" }), { kind: "denied" });

    const opened = await dispatch(ctx, "agent.open", { ...args, agent: "claude_code", resume_key: "k1" }, "call-1");
    assert.equal(opened.protocol, "acp");
    assert.equal(opened.session_id, null);
    await dispatch(ctx, "agent.send", { id: opened.id, message: { jsonrpc: "2.0", id: 1, method: "ping" } });
    const polled = await collect(ctx, opened.id, 0, 2);
    assert.deepEqual(polled.lines.map((line) => JSON.parse(line)), [
      { ready: true, cwd: shared },
      { echo: { jsonrpc: "2.0", id: 1, method: "ping" } },
    ]);
    assert.equal(polled.cursor, 2);
    await dispatch(ctx, "agent.remember", { id: opened.id, session_id: "sess_1" });
    await assert.rejects(dispatch(ctx, "agent.remember", { id: opened.id, session_id: "../bad" }), { kind: "denied" });
    await dispatch(ctx, "agent.close", { id: opened.id });
    await assert.rejects(dispatch(ctx, "agent.poll", { id: opened.id, cursor: 2 }), { kind: "not_found" });

    const again = await dispatch(ctx, "agent.open", { ...args, agent: "claude_code", resume_key: "k1" }, "call-2");
    assert.equal(again.session_id, "sess_1");
    const fresh = await dispatch(ctx, "agent.open", { ...args, agent: "claude_code", resume_key: "k1", fresh_session: true }, "call-3");
    assert.equal(fresh.session_id, null);
    agents.cancelCall("call-3");
    await assert.rejects(dispatch(ctx, "agent.poll", { id: fresh.id }), { kind: "not_found" });
    await dispatch(ctx, "agent.send", { id: again.id, message: { exit: 7 } });
    let answer;
    let cursor = 0;
    do {
      answer = await dispatch(ctx, "agent.poll", { id: again.id, cursor, wait_ms: 5000 });
      cursor = answer.cursor;
    } while (answer.exit === null);
    assert.equal(answer.exit, 7);
    agents.closeAll();
  });

  it("will not start an agent in a read-only folder", async () => {
    const shared = temp("ih-agent-ro-");
    const agents = new Agents({
      configured: { claude_code: { command: process.execPath, args: [FAKE_ADAPTER] } },
      connection: "conn",
      resume: () => [],
      saveResume: () => {},
    });
    const ctx = context([{ path: shared, mode: "read_only" }], agents);
    await assert.rejects(dispatch(ctx, "agent.open", { root: shared, mode: "full_access", agent: "claude_code" }), { kind: "denied" });
    await assert.rejects(agents.run("agent.open", shared, "read_only", { agent: "claude_code" }), { kind: "denied" });
  });
});

describe("services", () => {
  it("writes a systemd unit and a LaunchAgent that run serve", () => {
    const unit = systemdUnit({ node: "/usr/bin/node", script: "/opt/host/bin/inerwork-host.mjs", env: { INERWORK_HOST_HOME: "/home/a b/x" } });
    assert.match(unit, /^ExecStart=\/usr\/bin\/node \/opt\/host\/bin\/inerwork-host.mjs serve --wait$/m);
    assert.match(unit, /^Environment="INERWORK_HOST_HOME=\/home\/a b\/x"$/m);
    assert.match(unit, /^Restart=on-failure$/m);
    const plist = launchAgent({ node: "/usr/local/bin/node", script: "/x/host.mjs", env: {}, log: "/tmp/l&g" });
    assert.match(plist, /<string>serve<\/string>\s+<string>--wait<\/string>/);
    assert.match(plist, /l&amp;g/);
  });
});

function runCli(home, args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, ...args], { env: { ...process.env, INERWORK_HOST_HOME: home } });
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (out += chunk));
    child.on("close", (code) => resolve({ code, out }));
  });
}

describe("pairing and serving", () => {
  let server;
  before(async () => {
    server = await startFakeServer();
  });
  after(() => server.close());

  it("pairs with a code, serves the server's calls and stops when the session is revoked", async () => {
    const home = temp("ih-home-");
    const shared = temp("ih-served-");
    writeFileSync(join(shared, "README.md"), "# hola");

    const refused = await runCli(home, ["pair", server.origin, "--code", "wrong", "--yes", "--name", "vps-1"]);
    assert.equal(refused.code, 1);
    assert.match(refused.out, /expired or was already used/);

    const paired = await runCli(home, ["pair", server.origin, "--code", "good-code", "--yes", "--name", "vps-1"]);
    assert.equal(paired.code, 0, paired.out);
    assert.match(paired.out, /signs in as Owner <owner@example.com>/);
    assert.equal(server.state.labelled[0].body.platform, process.platform === "darwin" ? "macos" : "linux");
    assert.match(server.state.labelled[0].agent, /^InerworkHost\/0.1.0 \(\w+; vps-1\)$/);
    const sessionFile = join(home, "session.json");
    if (process.platform !== "win32") assert.equal(statSync(sessionFile).mode & 0o777, 0o600);
    assert.ok(JSON.parse(readFileSync(sessionFile, "utf8")).refresh_token.startsWith("refresh-"));

    const shared1 = await runCli(home, ["share", "add", shared, "--full-access"]);
    assert.equal(shared1.code, 0, shared1.out);

    const store = new Store(home);
    const ctx = context(store.host().shares);
    const running = run({
      store,
      context: ctx,
      hello: () => ({ type: "hello", version: "0.1.0", capabilities: capabilities(store.host().name, ctx.shares, []) }),
      log: () => {},
    });
    const hello = await server.hello();
    assert.equal(hello.capabilities.host.name, "vps-1");
    assert.deepEqual(hello.capabilities.host.folders, [{ path: shared, mode: "full_access" }]);
    assert.match(server.state.subprotocols.at(-1), /^device, access_token\.access-\d+$/);

    const read = await server.call("fs.read", { root: shared, mode: "full_access", path: "README.md", work_context: { kind: "interactive" } });
    assert.equal(Buffer.from(read.value.data, "base64").toString(), "# hola");
    const denied = await server.call("fs.read", { root: "/etc", mode: "read_only", path: "passwd" });
    assert.equal(denied.ok, false);
    assert.equal(denied.kind, "denied");

    server.revoke();
    assert.equal(await running, "revoked");
    assert.equal(store.session(), null);
  });
});
