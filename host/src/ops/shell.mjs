// `shell.run`: a command in a shared folder, as the user that runs the host.
//
// The host has no operating-system sandbox yet, so commands run only in a
// folder shared with full access: the owner chose that when sharing it, the
// way the desktop app's "Full access" mode runs commands as the person.

import { spawn } from "node:child_process";
import { Refusal } from "./refusal.mjs";

const OUTPUT_LIMIT = 1 << 20;

function quote(part) {
  return /^[\w@%+=:,./-]+$/.test(part) ? part : `'${part.replaceAll("'", `'\\''`)}'`;
}

export function commandLine(command) {
  if (typeof command === "string" && command.length > 0) return command;
  if (Array.isArray(command) && command.length > 0 && command.every((part) => typeof part === "string")) {
    return command.map(quote).join(" ");
  }
  throw new Refusal("denied", "No command was named.");
}

function environment(extra) {
  const env = { ...process.env };
  // The host's own location and tokens are nobody else's business.
  delete env.INERWORK_HOST_HOME;
  if (extra && typeof extra === "object") {
    for (const [key, value] of Object.entries(extra)) {
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && typeof value === "string") env[key] = value;
    }
  }
  return env;
}

function collector() {
  const chunks = [];
  let size = 0;
  return {
    push(chunk) {
      const room = OUTPUT_LIMIT - size;
      if (room <= 0) return;
      const kept = chunk.subarray(0, room);
      chunks.push(kept);
      size += kept.length;
    },
    text() {
      return Buffer.concat(chunks).toString("utf8");
    },
  };
}

export function killTree(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  try {
    if (process.platform === "win32") child.kill();
    else process.kill(-child.pid, "SIGKILL");
  } catch {
    // Already gone.
  }
}

export function shell(root, mode, args, signal) {
  if (mode === "read_only") throw new Refusal("read_only", "Commands do not run in a read-only folder.");
  if (mode !== "full_access") {
    throw new Refusal("denied", "This host runs commands only in folders shared with full access.");
  }
  const line = commandLine(args.command);
  const timeout = Math.max(1, Math.min(Number(args.timeout) || 600, 24 * 3600));
  return new Promise((resolve, reject) => {
    const windows = process.platform === "win32";
    const child = spawn(windows ? "cmd.exe" : "/bin/sh", windows ? ["/d", "/s", "/c", line] : ["-c", line], {
      cwd: root,
      env: environment(args.env),
      stdio: ["ignore", "pipe", "pipe"],
      detached: !windows,
      windowsHide: true,
    });
    const out = collector();
    const err = collector();
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => err.push(chunk));
    const timer = setTimeout(() => {
      killTree(child);
      reject(new Refusal("timeout", `The command ran past ${timeout} seconds and was stopped.`));
    }, timeout * 1000);
    const stop = () => killTree(child);
    signal?.addEventListener("abort", stop, { once: true });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new Refusal("io", `The command could not start: ${error.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
      resolve({ exit_code: code ?? -1, stdout: out.text(), stderr: err.text() });
    });
  });
}
