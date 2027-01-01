import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./api-client";
import {
  createPairingCode,
  createServerPairingCode,
  pairingLink,
  previewPairingCode,
  redeemPairingCode,
  serverCommand,
} from "./pairing-api";

vi.mock("./api-client", () => ({ apiClient: { post: vi.fn() } }));

beforeEach(() => vi.clearAllMocks());

describe("pairing", () => {
  it("asks for a server's code and puts it in one command for its terminal", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ code: "c-1_x", expires_in: 600 });
    const { code } = await createServerPairingCode();
    expect(apiClient.post).toHaveBeenCalledWith("/auth/pairing-codes", { purpose: "server" });
    expect(serverCommand("https://in.example.com", code)).toBe(
      "curl -fsSL https://in.example.com/host/install.sh | bash -s -- https://in.example.com c-1_x",
    );
  });

  it("asks for a code and redeems one through the BFF", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ code: "c", expires_in: 60 });
    await expect(createPairingCode()).resolves.toEqual({ code: "c", expires_in: 60 });
    expect(apiClient.post).toHaveBeenCalledWith("/auth/pairing-codes");
    await previewPairingCode("c");
    expect(apiClient.post).toHaveBeenLastCalledWith("/auth/pair/preview", { code: "c" });
    await redeemPairingCode("c");
    expect(apiClient.post).toHaveBeenLastCalledWith(
      "/auth/pair",
      { code: "c", confirmed: true },
      {
        headers: { "x-agenticos-pairing": "confirm" },
      },
    );
  });

  it("links the app to this console with the code, escaped", () => {
    expect(pairingLink("https://agenticos.acme.com", "a+b/c")).toBe(
      "inerwork://pair?server=https%3A%2F%2Fagenticos.acme.com&code=a%2Bb%2Fc",
    );
  });
});
