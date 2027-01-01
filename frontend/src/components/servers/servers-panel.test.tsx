import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { apiClient } from "@/lib/api-client";
import type { ConnectedComputer } from "@/types/connected-computer";
import { ServersPanel } from "./servers-panel";

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiClient: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

const vps: ConnectedComputer = {
  id: "11111111-1111-4111-8111-111111111111",
  platform: "linux",
  version: "0.1.0",
  connected_at: "2027-01-01T00:00:00Z",
  sandbox_modes: ["full_access"],
  host: {
    name: "vps-1",
    folders: [{ path: "/srv/work", mode: "full_access" }],
    agents: ["claude_code"],
  },
};
const desktop: ConnectedComputer = { ...vps, id: "2", platform: "macos", host: null };

let computers: ConnectedComputer[];

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ServersPanel />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.clearAllMocks();
  computers = [];
  vi.mocked(apiClient.get).mockImplementation(async () => ({ items: computers }));
  vi.mocked(apiClient.post).mockResolvedValue({ code: "c0de", expires_in: 120 });
});
afterEach(() => vi.useRealTimers());

it("gives one command to paste, then says the server arrived", async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  computers = [desktop];
  mount();
  expect(await screen.findByText(/have not connected a server yet/)).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Add a server" }));
  expect(apiClient.post).toHaveBeenCalledWith("/auth/pairing-codes", { purpose: "server" });
  const command = await screen.findByText(/host\/install.sh \| bash -s -- .* c0de$/);
  await user.click(screen.getByRole("button", { name: "Copy command" }));
  expect(await navigator.clipboard.readText()).toBe(command.textContent);
  expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  expect(screen.getByText("Works once, for 2 more minutes")).toBeInTheDocument();

  computers = [vps, desktop];
  await act(async () => vi.advanceTimersByTimeAsync(3_100));
  expect(await screen.findByText("vps-1 is connected.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Open a chat" })).toHaveAttribute("href", "/chat");
  await user.click(screen.getByRole("button", { name: "Done" }));
  expect(screen.getByRole("button", { name: "Add a server" })).toBeInTheDocument();
  expect(screen.getByText("Claude Code")).toBeInTheDocument();
  expect(screen.getByText("/srv/work")).toBeInTheDocument();
});

it("offers a new command once one expires, and says when none could be made", async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  mount();
  await user.click(await screen.findByRole("button", { name: "Add a server" }));
  await screen.findByText(/install.sh/);
  await act(async () => vi.advanceTimersByTimeAsync(121_000));
  expect(screen.queryByText(/install.sh/)).toBeNull();
  expect(screen.getByText("That command has expired.")).toBeInTheDocument();

  vi.mocked(apiClient.post).mockRejectedValue(new Error("down"));
  await user.click(screen.getByRole("button", { name: "Make a new command" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("could not be made");
});

it("says where to sign in, and disconnects a server only once confirmed", async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  computers = [{ ...vps, host: { ...vps.host!, agents: [] } }];
  vi.mocked(apiClient.delete).mockResolvedValue(undefined);
  mount();
  expect(await screen.findByText(/inerwork-host login claude/)).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Disconnect" }));
  expect(apiClient.delete).not.toHaveBeenCalled();
  await user.click(
    (await screen.findAllByRole("button", { name: "Disconnect" })).at(-1) as HTMLElement,
  );
  expect(apiClient.delete).toHaveBeenCalledWith(`/sessions/${vps.id}`);
  expect(await screen.findByText(/have not connected a server yet/)).toBeInTheDocument();
});

it("says when the list could not be read", async () => {
  vi.mocked(apiClient.get).mockRejectedValue(new Error("down"));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("could not be read");
});
