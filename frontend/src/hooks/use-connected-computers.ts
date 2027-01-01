"use client";

import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/lib/api-client";
import { qk } from "@/lib/query-keys";
import type { ConnectedComputer, ConnectedComputerList } from "@/types/connected-computer";

/** How often the list is read again while a chat's controls are open: hosts come and go. */
const REFRESH_MS = 30_000;

/** The person's computers and Inerwork hosts connected to this server now. */
export function useConnectedComputers() {
  return useQuery({
    queryKey: qk.computers.connected(),
    queryFn: () => apiClient.get<ConnectedComputerList>("/devices/connected"),
    refetchInterval: REFRESH_MS,
  });
}

/** Only headless hosts with at least one shared folder can be chosen from a browser or a phone. */
export function choosableHosts(computers: ConnectedComputer[] | undefined): ConnectedComputer[] {
  return (computers ?? []).filter((computer) => (computer.host?.folders.length ?? 0) > 0);
}
