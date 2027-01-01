import type { LocalMode } from "@/lib/desktop/commands";

/** A folder the owner of an Inerwork host shared on it, with the furthest mode it allows. */
export interface SharedFolder {
  path: string;
  mode: LocalMode;
}

/** What a headless Inerwork host announces; a desktop app announces none. */
export interface HostInfo {
  name: string;
  folders: SharedFolder[];
  agents: ("claude_code" | "codex")[];
}

/** One of the person's computers connected to this server now. */
export interface ConnectedComputer {
  /** The computer's app session: the `device_id` a chat's local target names. */
  id: string;
  platform: string;
  version: string;
  connected_at: string;
  sandbox_modes: string[];
  host: HostInfo | null;
}

export interface ConnectedComputerList {
  items: ConnectedComputer[];
}
