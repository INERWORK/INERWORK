// One operation the server asked for, checked against what the owner shared.

import { platform } from "./api.mjs";
import { VERSION } from "./config.mjs";
import { files } from "./ops/files.mjs";
import { authorizeRoot } from "./ops/paths.mjs";
import { Refusal } from "./ops/refusal.mjs";
import { shell } from "./ops/shell.mjs";

export function capabilities(name, shares, agents) {
  const modes = ["read_only", "full_access"].filter((mode) => shares.some((share) => share.mode === mode));
  return {
    sandbox_modes: modes.length > 0 ? modes : ["read_only"],
    screen: false,
    routine_grants: false,
    host: {
      name,
      folders: shares.map((share) => ({ path: share.path, mode: share.mode })),
      agents,
    },
  };
}

/**
 * @param {{ shares: {path: string, mode: string}[], agents: import("./ops/agents.mjs").Agents }} context
 */
export async function dispatch(context, op, args, callId, signal) {
  if (op === "system.info") return { platform: platform(), version: VERSION };
  if (args.computer_grant !== undefined) {
    throw new Refusal("denied", "This host shares folders, not the whole computer. Choose one of its shared folders.");
  }
  if (args.work_context && args.work_context.kind !== "interactive") {
    throw new Refusal("denied", "Scheduled routines cannot use this host yet.");
  }
  const family = op.split(".")[0];
  if (!["fs", "shell", "agent"].includes(family)) {
    throw new Refusal("denied", `This host does not do ${op}. It has no screen, browser or local services.`);
  }
  const mode = args.mode;
  // agent.send, agent.poll and agent.close name a running agent whose folder was checked when it opened.
  if (family === "agent" && op !== "agent.open") return context.agents.run(op, null, mode, args, callId);
  const root = await authorizeRoot(context.shares, args.root, mode);
  if (family === "fs") return files(op, root, mode, args);
  if (op === "shell.run") return shell(root, mode, args, signal);
  if (op === "agent.open") return context.agents.run(op, root, mode, args, callId);
  throw new Refusal("denied", `This host does not do ${op} yet. Update Inerwork Host.`);
}
