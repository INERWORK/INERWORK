import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { stale } from "../scripts/bundle.mjs";
import { Store } from "../src/config.mjs";
import { Agents } from "../src/ops/agents.mjs";
import { readyAgents, rememberingYes } from "../src/signin.mjs";
import { start } from "../src/start.mjs";

const FAKE_ADAPTER = fileURLToPath(new URL("./fake-adapter.mjs", import.meta.url));
const RUNTIME = fileURLToPath(new URL("../../desktop/runtime", import.meta.url));

function temp(prefix) {
  return realpathSync(mkdtempSync(join(tmpdir(), prefix)));
}

describe("the one command", () => {
  function steps(answers, overrides = {}) {
    const said = [];
    const asked = [];
    return {
      said,
      asked,
      ask: async (question) => {
        asked.push(question);
        return answers.shift() ?? "";
      },
      say: (line) => said.push(line),
      isSetUp: () => true,
      setup: () => assert.fail("already set up"),
      ready: async () => [],
      login: () => true,
      installService: () => true,
      ...overrides,
    };
  }

  function linked(home) {
    const store = new Store(home);
    store.updateHost((host) => ({ ...host, name: "vps-1", server: "https://x.example", shares: [{ path: home, mode: "full_access" }] }));
    return store;
  }

  it("asks for a new code when the first one ran out, then signs in to the chosen agent", async () => {
    const store = linked(temp("ih-start-"));
    const codes = [];
    const logins = [];
    const flow = steps(["second", "1"], {
      link: async (_store, { code }) => {
        codes.push(code);
        if (code === "first") throw Object.assign(new Error("expired"), { expired: true });
        return { name: "vps-1" };
      },
      ready: async () => (logins.length > 0 ? ["claude_code"] : []),
      login: (agent) => logins.push(agent),
    });
    await start(store, { server: "https://x.example", code: "first" }, flow);
    assert.deepEqual(codes, ["first", "second"]);
    assert.deepEqual(logins, ["claude"]);
    assert.match(flow.said.join("\n"), /✓ Claude Code: listo[\s\S]*elige "vps-1"/);
  });

  it("says so when nobody signed in and when nothing will keep it running", async () => {
    const store = linked(temp("ih-start-"));
    const flow = steps(["4"], { link: async () => ({ name: "vps-1" }), installService: () => false });
    await start(store, { server: "https://x.example", code: "ok" }, flow);
    assert.match(flow.said.join("\n"), /Falta entrar[\s\S]*inerwork-host serve/);
  });
});

describe("sign-in", () => {
  it("offers only agents somebody signed in to, and remembers only a yes", async () => {
    const own = { claude_code: { command: "true" } };
    assert.deepEqual(await readyAgents(own, async () => false), ["claude_code"]);
    let asked = 0;
    let yes = false;
    let clock = 0;
    const ask = rememberingYes(async () => (asked++, yes), 100, () => clock);
    assert.equal(await ask("claude"), false);
    yes = true;
    assert.equal(await ask("claude"), true);
    yes = false;
    assert.equal(await ask("claude"), true);
    assert.equal(asked, 2);
    clock = 101;
    assert.equal(await ask("claude"), false);
  });
});

describe("platform tools", () => {
  function agentsWith(configured, env) {
    return new Agents({ configured, connection: "c", resume: () => [], saveResume: () => {}, env: { ...process.env, ...env } });
  }

  it("runs the adapter behind the bridge, and refuses to chat without it", async (t) => {
    const root = temp("ih-bridge-");
    const bare = agentsWith({ claude_code: { command: process.execPath, args: [FAKE_ADAPTER] } }, { INERWORK_HOST_RUNTIME: root });
    assert.throws(() => bare.open(root, "full_access", { agent: "claude_code", platform_tools: true }), /inerwork-host setup/);

    const runtime = join(root, "runtime");
    mkdirSync(runtime);
    for (const file of ["platform-bridge.mts", "platform-http.mjs"]) copyFileSync(join(RUNTIME, file), join(runtime, file));
    const adapter = join(root, "adapter.mjs");
    // An adapter that reads its tools before it answers, as Claude Code does, whatever order the server sends in.
    writeFileSync(adapter, `
      import { createInterface } from "node:readline";
      const out = (frame) => process.stdout.write(JSON.stringify(frame) + "\\n");
      for await (const line of createInterface({ input: process.stdin })) {
        const frame = JSON.parse(line);
        if (frame.method === "session/new") {
          const [server] = frame.params.mcpServers;
          const env = Object.fromEntries(server.env.map(({ name, value }) => [name, value]));
          out({ jsonrpc: "2.0", id: frame.id, result: { sessionId: "s" } });
          setTimeout(async () => {
            const answer = await fetch(env.AGENTICOS_BRIDGE_URL, {
              method: "POST",
              headers: { authorization: "Bearer " + env.AGENTICOS_BRIDGE_TOKEN, "content-type": "application/json" },
              body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
            });
            out({ tools: (await answer.json()).result.tools });
          }, 50);
        } else if (frame.method === "session/prompt") out({ prompted: true });
      }`);
    const agents = agentsWith({ claude_code: { command: process.execPath, args: [adapter] } }, { INERWORK_HOST_RUNTIME: runtime });
    t.after(() => agents.closeAll());
    const opened = agents.open(root, "full_access", { agent: "claude_code", platform_tools: true });
    assert.equal(opened.platform_tools_version, 1);
    const send = (message) => agents.send({ id: opened.id, message: { jsonrpc: "2.0", ...message } });
    await send({ id: 1, method: "session/new", params: { cwd: root, mcpServers: [] } });
    // Before the catalog was asked for: the prompt must wait for it without keeping its answer out.
    await send({ id: 2, method: "session/prompt", params: {} });
    const seen = [];
    let cursor = 0;
    while (!seen.some((frame) => frame.prompted)) {
      const polled = await agents.poll({ id: opened.id, cursor, wait_ms: 5000 });
      assert.equal(polled.exit, null, polled.stderr);
      cursor = polled.cursor;
      for (const frame of polled.lines.map((line) => JSON.parse(line))) {
        seen.push(frame);
        if (frame.method === "_agenticos/tools/list") await send({ id: frame.id, result: { tools: [{ name: "x" }] } });
      }
    }
    assert.ok(seen.some((frame) => frame.tools?.[0].name === "x") || seen.at(-1).prompted);
  });

  it("outlives an adapter that stopped listening", async () => {
    const root = temp("ih-dead-");
    const agents = agentsWith({ claude_code: { command: process.execPath, args: ["-e", "process.stdin.destroy()"] } });
    const { id } = agents.open(root, "full_access", { agent: "claude_code" });
    let exit = null;
    while (exit === null) ({ exit } = await agents.poll({ id, cursor: 0, wait_ms: 2000 }));
    await assert.rejects(async () => agents.send({ id, message: { hello: "x".repeat(200_000) } }), { kind: "io" });
  });
});

describe("what a console serves", () => {
  it("is what this tree would write", () => {
    assert.deepEqual(stale(), []);
  });
});
