"use client";

import { Server } from "lucide-react";
import { useTranslations } from "next-intl";

import { AddServer } from "@/components/servers/add-server";
import { DisconnectServer } from "@/components/servers/disconnect-server";
import { SectionCard } from "@/components/settings/settings-section";
import { Badge } from "@/components/ui";
import { serverHosts, useConnectedComputers } from "@/hooks/use-connected-computers";

// i18n-exempt: product names
const AGENT_NAMES = { claude_code: "Claude Code", codex: "Codex" } as const;

/** The servers linked to this account and connected now, and the way to link another. */
export function ServersPanel() {
  const t = useTranslations("servers");
  const { data, isPending, isError } = useConnectedComputers();
  const hosts = serverHosts(data?.items);

  return (
    <SectionCard framed tour="servers" title={t("title")} description={t("description")}>
      <div className="space-y-4">
        {isError && (
          <p role="alert" className="text-destructive text-sm">
            {t("listFailed")}
          </p>
        )}
        {!isPending && !isError && hosts.length === 0 && (
          <p className="text-muted-foreground text-sm">{t("empty")}</p>
        )}
        {hosts.length > 0 && (
          <ul className="divide-y">
            {hosts.map(({ id, host }) => (
              <li key={id} className="flex items-start gap-3 py-3 first:pt-0">
                <Server className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <span className="truncate">{host.name}</span>
                    <Badge variant="secondary">{t("connected")}</Badge>
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {host.agents.length > 0
                      ? host.agents.map((agent) => AGENT_NAMES[agent]).join(" · ")
                      : t("signInNeeded")}
                  </p>
                  {host.folders.map((folder) => (
                    <p
                      key={folder.path}
                      className="text-muted-foreground font-mono text-xs break-all"
                    >
                      {folder.path}
                    </p>
                  ))}
                </div>
                <DisconnectServer id={id} name={host.name} />
              </li>
            ))}
          </ul>
        )}
        <AddServer known={hosts.map(({ id }) => id)} />
      </div>
    </SectionCard>
  );
}
