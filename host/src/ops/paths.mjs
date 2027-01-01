// The host decides, not the server: every operation names a folder and a mode,
// and the host checks both against the folders its owner shared. A folder the
// owner never shared, a mode wider than they allowed, or a path that climbs out
// of the folder - through `..` or a symbolic link - is refused here, whatever
// the server asked.

import { realpathSync } from "node:fs";
import { lstat, realpath } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize, relative, resolve, sep } from "node:path";
import { MODES } from "../config.mjs";
import { Refusal } from "./refusal.mjs";

const RANK = Object.fromEntries(MODES.map((mode, index) => [mode, index]));

export function inside(parent, child) {
  const rel = relative(parent, child);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel));
}

/** The owner's shares, resolved once: a share that no longer exists is skipped. */
export function resolveShares(shares) {
  const resolved = [];
  for (const share of shares) {
    if (!RANK.hasOwnProperty(share.mode)) continue;
    try {
      resolved.push({ path: realpathSync(share.path), mode: share.mode });
    } catch {
      // A removed folder is simply not shared any more.
    }
  }
  return resolved;
}

/**
 * The real folder for `root`, when it is a shared folder or inside one and the
 * share allows `mode`.
 */
export async function authorizeRoot(shares, root, mode) {
  if (typeof root !== "string" || !isAbsolute(root)) {
    throw new Refusal("denied", "Name the shared folder as an absolute path.");
  }
  if (!RANK.hasOwnProperty(mode)) throw new Refusal("denied", "That access mode is not known.");
  let real;
  try {
    real = await realpath(root);
  } catch {
    throw new Refusal("not_found", `${root} does not exist on this host`);
  }
  const share = shares
    .filter((item) => inside(item.path, real))
    .sort((a, b) => b.path.length - a.path.length)[0];
  if (!share) {
    throw new Refusal("denied", `${root} is not a folder this host shares. Share it with: inerwork-host share add ${root}`);
  }
  if (RANK[mode] > RANK[share.mode]) {
    throw new Refusal("denied", `This host shares ${share.path} as ${share.mode}, not ${mode}.`);
  }
  return real;
}

/**
 * `asked`, relative to `root` or absolute, as a path inside `root`.
 *
 * The lexical check refuses `..`; resolving the nearest existing ancestor
 * refuses a symbolic link that leads out. With `final` the last component must
 * not be a symbolic link either (writes and removals never follow one).
 */
export async function within(root, asked, { final = false } = {}) {
  if (typeof asked !== "string" || asked.length === 0 || asked.length > 4096 || asked.includes("\0")) {
    throw new Refusal("denied", "Name a path.");
  }
  const target = normalize(isAbsolute(asked) ? asked : join(root, asked));
  if (!inside(root, target)) throw new Refusal("denied", `${asked} is outside the shared folder`);
  let probe = target;
  for (;;) {
    try {
      const real = await realpath(probe);
      if (!inside(root, real)) throw new Refusal("denied", `${asked} leads outside the shared folder`);
      break;
    } catch (error) {
      if (error instanceof Refusal) throw error;
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error;
      const parent = dirname(probe);
      if (parent === probe) break;
      probe = parent;
    }
  }
  if (final) {
    try {
      if ((await lstat(target)).isSymbolicLink()) {
        throw new Refusal("denied", `${asked} is a symbolic link; this host does not write through links`);
      }
    } catch (error) {
      if (error instanceof Refusal) throw error;
      if (error.code !== "ENOENT") throw error;
    }
  }
  return resolve(target);
}
