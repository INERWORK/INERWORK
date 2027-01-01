"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "@/lib/api-client";
import { qk } from "@/lib/query-keys";
import type {
  ConnectedComputer,
  ConnectedComputerList,
  HostInfo,
} from "@/types/connected-computer";

/** How often the list is read again while it is on screen: hosts come and go. */
const REFRESH_MS = 30_000;

export type ServerHost = ConnectedComputer & { host: HostInfo };

/** The person's computers and Inerwork hosts connected to this server now. */
export function useConnectedComputers(refreshMs = REFRESH_MS) {
  return useQuery({
    queryKey: qk.computers.connected(),
    queryFn: () => apiClient.get<ConnectedComputerList>("/devices/connected"),
    refetchInterval: refreshMs,
  });
}

/** Sign one computer out; its session ends and it stops taking work. */
export function useDisconnectComputer() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/sessions/${id}`),
    onSuccess: (_answer, id) => {
      // The server drops the socket within a heartbeat; the row goes now.
      client.setQueryData<ConnectedComputerList>(qk.computers.connected(), (list) =>
        list ? { items: list.items.filter((item) => item.id !== id) } : list,
      );
      void client.invalidateQueries({ queryKey: qk.sessions.all() });
    },
  });
}

/** The machines running Inerwork Host; a desktop app picks its folders natively and is not one. */
export function serverHosts(computers: ConnectedComputer[] | undefined): ServerHost[] {
  return (computers ?? []).filter((computer): computer is ServerHost => Boolean(computer.host));
}

/** Only a host with at least one shared folder can be chosen from a browser or a phone. */
export function choosableHosts(computers: ConnectedComputer[] | undefined): ServerHost[] {
  return serverHosts(computers).filter((computer) => computer.host.folders.length > 0);
}
