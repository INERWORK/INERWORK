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
const desktop: ConnectedComputer = {
  ...host,
  id: "22222222-2222-4222-8222-222222222222",
  platform: "macos",
  host: null,
};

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
  // One choice is enough: the owner's own Claude Code answers there, allowed to work.
  expect(useWorkOnStore.getState().targetFor("server-chat")).toMatchObject({
    device_id: host.id,
    folder: "/srv/work",
    mode: "full_access",
    conversation_runtime: { harness: "claude_code", access: "edit" },
  });
  expect(screen.getByRole("option", { name: "Codex · vps-1" })).toBeDisabled();
  expect(screen.queryByText(/Your operator must enable/)).toBeNull();
  expect(screen.queryByRole("option", { name: /External agent/ })).toBeNull();

  // A read-only folder has no coding agent to start with.
  await user.selectOptions(select, JSON.stringify([host.id, "/srv/docs"]));
  expect(useWorkOnStore.getState().targetFor("server-chat")).toEqual({
    device_id: host.id,
    folder: "/srv/docs",
    mode: "read_only",
  });

  await user.selectOptions(select, "");
  expect(useWorkOnStore.getState().targetFor("server-chat")).toBeNull();
});

it("says how to sign in on a server where nobody has", async () => {
  env.computers = [{ ...host, host: { ...host.host!, agents: [] } }];
  render(<RemoteComputerWorkOn />);
  await userEvent.selectOptions(
    screen.getByRole("combobox", { name: "Work on a server" }),
    JSON.stringify([host.id, "/srv/work"]),
  );
  expect(useWorkOnStore.getState().targetFor("server-chat")).not.toHaveProperty(
    "conversation_runtime",
  );
  expect(screen.getByText(/inerwork-host login claude/)).toBeInTheDocument();
});

it("leads to adding a server without one, and says so when the chosen host went away", () => {
  env.computers = [desktop];
  const { rerender } = render(<RemoteComputerWorkOn />);
  expect(screen.getByRole("link", { name: /Add a server/ })).toHaveAttribute(
    "href",
    "/settings/servers",
  );

  useWorkOnStore.setState({
    byConversation: {
      "server-chat": { device_id: host.id, folder: "/srv/work", mode: "full_access" },
    },
  });
  rerender(<RemoteComputerWorkOn />);
  expect(screen.getByText(/not connected right now/)).toBeInTheDocument();
});
