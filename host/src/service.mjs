// `inerwork-host service install`: keep `inerwork-host serve` running as the
// same user, through a systemd user unit on Linux or a LaunchAgent on macOS.

import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";

const UNIT = "inerwork-host.service";
const LABEL = "app.inerwork.host";

function systemdQuote(value) {
  return /^[\w@%+=:,./-]+$/.test(value) ? value : `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
}

function xmlEscape(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// `--wait`: a host signed out from the console waits for a new link instead of
// being restarted over and over by its supervisor.
export function systemdUnit({ node, script, env, user }) {
  const lines = [
    "[Unit]",
    "Description=Inerwork Host - runs your agents' work on this machine",
    "After=network-online.target",
    "Wants=network-online.target",
    "",
    "[Service]",
    ...(user ? [`User=${user}`] : []),
    `ExecStart=${[node, script, "serve", "--wait"].map(systemdQuote).join(" ")}`,
    ...Object.entries(env).map(([key, value]) => `Environment=${systemdQuote(`${key}=${value}`)}`),
    "Restart=on-failure",
    "RestartSec=10",
    "",
    "[Install]",
    `WantedBy=${user ? "multi-user.target" : "default.target"}`,
    "",
  ];
  return lines.join("\n");
}

export function launchAgent({ node, script, env, log }) {
  const environment = Object.entries(env)
    .map(([key, value]) => `      <key>${xmlEscape(key)}</key><string>${xmlEscape(value)}</string>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
  <dict>
    <key>Label</key><string>${LABEL}</string>
    <key>ProgramArguments</key>
    <array>
      <string>${xmlEscape(node)}</string>
      <string>${xmlEscape(script)}</string>
      <string>serve</string>
      <string>--wait</string>
    </array>
    <key>EnvironmentVariables</key>
    <dict>
${environment}
    </dict>
    <key>RunAtLoad</key><true/>
    <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
    <key>StandardOutPath</key><string>${xmlEscape(log)}</string>
    <key>StandardErrorPath</key><string>${xmlEscape(log)}</string>
  </dict>
</plist>
`;
}

function serviceEnv() {
  const env = {};
  for (const key of ["INERWORK_HOST_HOME", "INERWORK_HOST_RUNTIME", "PATH"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return env;
}

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  return result.status === 0;
}

export function install(script) {
  const node = process.execPath;
  if (process.platform === "linux") {
    const dir = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "systemd", "user");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, UNIT), systemdUnit({ node, script, env: serviceEnv() }));
    run("systemctl", ["--user", "daemon-reload"]);
    const ok = run("systemctl", ["--user", "enable", "--now", UNIT]);
    console.log(`Installed ${join(dir, UNIT)}.`);
    // Without lingering, a systemd user unit ends when its owner logs out.
    const name = userInfo().username;
    if (spawnSync("loginctl", ["enable-linger", name], { stdio: "ignore" }).status !== 0) {
      console.log(`To keep it running after you log out: sudo loginctl enable-linger ${name}`);
    }
    return ok;
  }
  if (process.platform === "darwin") {
    const dir = join(homedir(), "Library", "LaunchAgents");
    mkdirSync(dir, { recursive: true });
    const path = join(dir, `${LABEL}.plist`);
    const log = join(homedir(), "Library", "Logs", "inerwork-host.log");
    writeFileSync(path, launchAgent({ node, script, env: serviceEnv(), log }));
    const domain = `gui/${process.getuid()}`;
    spawnSync("launchctl", ["bootout", domain, path], { stdio: "ignore" });
    const ok = run("launchctl", ["bootstrap", domain, path]);
    console.log(`Installed ${path}. Logs: ${log}`);
    return ok;
  }
  console.log("Running as a service is not available on Windows yet. Keep `inerwork-host serve` open, or use Docker.");
  return false;
}

/**
 * A system unit that runs the host as a dedicated account, for a server whose
 * owner works as root: agents then never run as root.
 */
export function installForUser(script, user) {
  if (process.platform !== "linux" || process.getuid() !== 0) throw new Error("--user needs root on Linux");
  if (!/^[a-z_][a-z0-9_-]{0,31}$/.test(user) || user === "root") throw new Error("Name an account that is not root");
  const env = {};
  for (const key of ["INERWORK_HOST_HOME", "INERWORK_HOST_RUNTIME"]) if (process.env[key]) env[key] = process.env[key];
  const path = join("/etc/systemd/system", UNIT);
  writeFileSync(path, systemdUnit({ node: process.execPath, script, env, user }));
  run("systemctl", ["daemon-reload"]);
  const ok = run("systemctl", ["enable", "--now", UNIT]) && run("systemctl", ["restart", UNIT]);
  if (!ok) throw new Error("systemd could not start the host. See: journalctl -u inerwork-host");
  console.log(`Installed ${path}.`);
  return ok;
}

export function uninstall() {
  if (process.platform === "linux") {
    run("systemctl", ["--user", "disable", "--now", UNIT]);
    rmSync(join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "systemd", "user", UNIT), { force: true });
    return true;
  }
  if (process.platform === "darwin") {
    const path = join(homedir(), "Library", "LaunchAgents", `${LABEL}.plist`);
    if (existsSync(path)) spawnSync("launchctl", ["bootout", `gui/${process.getuid()}`, path], { stdio: "inherit" });
    rmSync(path, { force: true });
    return true;
  }
  return false;
}

export function status() {
  if (process.platform === "linux") return run("systemctl", ["--user", "status", "--no-pager", UNIT]);
  if (process.platform === "darwin") return run("launchctl", ["print", `gui/${process.getuid()}/${LABEL}`]);
  console.log("No service on this platform.");
  return false;
}
