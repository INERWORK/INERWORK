import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

import { useConversationStore } from "@/stores";
import { useWorkOnStore } from "@/stores/work-on-store";
import type { ConnectedComputer } from "@/types/connected-computer";
import { RemoteComputerWorkOn } from "./remote-computer-work-on";

const env = vi.hoisted(() => ({ computers: [] as ConnectedComputer[] }));
vi.mock("@/hooks/use-connected-computers", async (original) => ({
  ...(await original<typeof import("@/hooks/use-connected-computers")>()),
  useConnectedComputers: () => ({ data: { items: env.computers } }),
}));

const host: ConnectedComputer = {
  id: "11111111-1111-4111-8111-111111111111",
  platform: "linux",
  version: "0.1.0",
  connected_at: "2027-01-01T00:00:00Z",
  sandbox_modes: ["read_only", "full_access"],
  host: {
    name: "vps-1",
    folders: [
      { path: "/srv/work", mode: "full_access" },
      { path: "/srv/docs", mode: "read_only" },
    ],
    agents: ["claude_code"],
  },
};
const desktop: ConnectedComputer = { ...host, id: "22222222-2222-4222-8222-222222222222", platform: "macos", host: null };

beforeEach(() => {
  env.computers = [host, desktop];
  useConversationStore.setState({ currentConversationId: "server-chat" });
  useWorkOnStore.setState({ byConversation: { "server-chat": null }, draft: null });
});

it("offers only the folders a host shared and works there with the host's own mode", async () => {
  const user = userEvent.setup();
  render(<RemoteComputerWorkOn />);
  const select = screen.getByRole("combobox", { name: "Work on a server" });
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "Cloud",
    "vps-1 · work",
    "vps-1 · docs",
  ]);

  await user.selectOptions(select, JSON.stringify([host.id, "/srv/work"]));
  expect(useWorkOnStore.getState().targetFor("server-chat")).toEqual({
    device_id: host.id,
    folder: "/srv/work",
    mode: "full_access",
  });
  // A full-access folder can hand the conversation to the host's own Claude Code; Codex is not set up there.
  const runtime = screen.getByRole("combobox", { name: "Conversation runtime" });
  expect(screen.getByRole("option", { name: "Codex · this computer" })).toBeDisabled();
  await user.selectOptions(runtime, "claude_code");
  expect(useWorkOnStore.getState().targetFor("server-chat")?.conversation_runtime?.harness).toBe("claude_code");

  await user.selectOptions(select, "");
  expect(useWorkOnStore.getState().targetFor("server-chat")).toBeNull();
});

it("shows nothing without a host, and says so when the chosen host went away", () => {
  env.computers = [desktop];
  const { container, rerender } = render(<RemoteComputerWorkOn />);
  expect(container).toBeEmptyDOMElement();

  useWorkOnStore.setState({
    byConversation: { "server-chat": { device_id: host.id, folder: "/srv/work", mode: "full_access" } },
  });
  rerender(<RemoteComputerWorkOn />);
  expect(screen.getByText(/not connected right now/)).toBeInTheDocument();
});
