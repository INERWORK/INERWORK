// `fs.*` operations inside a shared folder.

import { lstat, mkdir, open, readdir, realpath, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fromSystemError, Refusal } from "./refusal.mjs";
import { within } from "./paths.mjs";

export const FILE_LIMIT = 10 * 1024 * 1024;
const LISTED = 2000;

function writable(mode) {
  if (mode === "read_only") throw new Refusal("read_only", "This folder is shared read only.");
}

function entry(path, info) {
  return {
    name: basename(path),
    path,
    is_dir: info.isDirectory(),
    size: info.isDirectory() ? null : info.size,
  };
}

async function readCapped(path) {
  const handle = await open(path, "r");
  try {
    const info = await handle.stat();
    if (info.isDirectory()) throw Object.assign(new Error("is a folder"), { code: "EISDIR" });
    if (info.size > FILE_LIMIT) throw new Refusal("too_large", "This file exceeds the 10 MiB read limit.");
    const buffer = Buffer.alloc(Math.min(info.size, FILE_LIMIT) + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead > FILE_LIMIT) throw new Refusal("too_large", "This file exceeds the 10 MiB read limit.");
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export async function files(op, root, mode, args) {
  const asked = args.path;
  try {
    switch (op) {
      case "fs.read": {
        const path = await within(root, asked);
        return { data: (await readCapped(path)).toString("base64") };
      }
      case "fs.write": {
        writable(mode);
        if (typeof args.data !== "string") throw new Refusal("io", "The file arrived damaged.");
        const data = Buffer.from(args.data, "base64");
        if (data.length > FILE_LIMIT) throw new Refusal("too_large", "Writes are limited to 10 MiB.");
        const path = await within(root, asked, { final: true });
        await mkdir(dirname(path), { recursive: true });
        await within(root, asked, { final: true });
        await writeFile(path, data);
        return {};
      }
      case "fs.stat": {
        const path = await within(root, asked);
        return entry(path, await stat(path));
      }
      case "fs.list": {
        const path = await within(root, asked);
        const entries = [];
        for (const name of (await readdir(path)).slice(0, LISTED)) {
          const child = join(path, name);
          try {
            entries.push(entry(child, await stat(child)));
          } catch {
            // A broken link or a file removed meanwhile is left out.
          }
        }
        return { entries };
      }
      case "fs.mkdir": {
        writable(mode);
        const path = await within(root, asked, { final: true });
        await mkdir(path, { recursive: true });
        return {};
      }
      case "fs.remove": {
        writable(mode);
        const path = await within(root, asked, { final: true });
        if (path === root) throw new Refusal("denied", "The shared folder itself cannot be removed.");
        const info = await lstat(path);
        await rm(path, { recursive: info.isDirectory(), force: false });
        return {};
      }
      case "fs.exists": {
        const path = await within(root, asked);
        try {
          await stat(path);
          return { exists: true };
        } catch (error) {
          if (error.code === "ENOENT" || error.code === "ENOTDIR") return { exists: false };
          throw error;
        }
      }
      case "fs.realpath": {
        const path = await within(root, asked);
        try {
          return { path: await realpath(path) };
        } catch (error) {
          if (error.code === "ENOENT") return { path };
          throw error;
        }
      }
      default:
        throw new Refusal("denied", `This host does not do ${op} yet. Update Inerwork Host.`);
    }
  } catch (error) {
    throw fromSystemError(error, asked);
  }
}
