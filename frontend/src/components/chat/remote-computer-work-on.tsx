"use client";

import { Server } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { NativeDisclosure } from "@/components/ui/native-disclosure";
import { NativeSelect } from "@/components/ui/native-select";
import { choosableHosts, useConnectedComputers } from "@/hooks/use-connected-computers";
import { ROUTES } from "@/lib/constants";
import type { LocalTarget } from "@/lib/desktop/commands";
import { clientUuid } from "@/lib/ids";
import { useConversationStore } from "@/stores";
import { useWorkOnStore } from "@/stores/work-on-store";
import type { HostInfo, SharedFolder } from "@/types/connected-computer";
import { NativeConversationControl } from "./native-conversation-control";

const CLOUD = "";

function folderName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
}

function optionValue(deviceId: string, path: string): string {
  return JSON.stringify([deviceId, path]);
}

/**
 * What a folder on a server starts with: the coding agent its owner signed in to
 * there, allowed to work - that is what they linked the server for. Anything else
 * is a choice below. Without one, the chat's own agent works in the folder.
 */
function startingTarget(deviceId: string, host: HostInfo, folder: SharedFolder): LocalTarget {
  const target: LocalTarget = { device_id: deviceId, folder: folder.path, mode: folder.mode };
  const harness = host.agents[0];
  if (!harness || folder.mode !== "full_access") return target;
  return {
    ...target,
    conversation_runtime: { harness, session_epoch: clientUuid(), access: "edit" },
  };
}

/**
 * "Work on a server": a folder shared on one of the person's Inerwork hosts - a
 * VPS, a server or another computer running `inerwork-host` - chosen from a
 * browser or a phone, where there is no local folder to pick.
 *
 * The host announces the folders its owner shared there; it still checks every
 * operation against its own shares, whatever this control sends.
 */
export function RemoteComputerWorkOn() {
  const t = useTranslations("chat.controls.workOn");
  const conversationId = useConversationStore((store) => store.currentConversationId);
  const target = useWorkOnStore((store) => store.targetFor(conversationId));
  const setTarget = useWorkOnStore((store) => store.set);
  const { data } = useConnectedComputers();
  const hosts = choosableHosts(data?.items);
  const onServer = target?.device_id !== undefined ? target : null;
  if (hosts.length === 0 && onServer === null) {
    return (
      <Link
        href={ROUTES.SETTINGS_SERVERS}
        className="border-foreground/8 flex items-center gap-2 border-b py-3 text-[13px] font-medium"
      >
        <Server className="text-muted-foreground size-4" aria-hidden />
        <span>{t("serverTitle")}</span>
        <span className="text-muted-foreground ml-auto text-xs font-normal">{t("serverAdd")}</span>
      </Link>
    );
  }
  const host = hosts.find((item) => item.id === onServer?.device_id) ?? null;
  const value = onServer?.device_id ? optionValue(onServer.device_id, onServer.folder) : CLOUD;

  const choose = (next: string) => {
    if (next === CLOUD) {
      setTarget(conversationId, null, false);
      return;
    }
    const [deviceId, path] = JSON.parse(next) as [string, string];
    const chosen = hosts.find((item) => item.id === deviceId)?.host;
    const folder = chosen?.folders.find((item) => item.path === path);
    if (!chosen || !folder) return;
    setTarget(conversationId, startingTarget(deviceId, chosen, folder), false);
  };

  return (
    <NativeDisclosure className="group border-foreground/8 border-b py-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-medium [&::-webkit-details-marker]:hidden">
        <Server className="text-muted-foreground size-4" aria-hidden />
        <span>{t("serverTitle")}</span>
        <span className="text-muted-foreground ml-auto max-w-44 truncate text-xs font-normal">
          {onServer ? folderName(onServer.folder) : t("cloud")}
        </span>
      </summary>
      <div className="mt-3 space-y-2">
        <NativeSelect
          aria-label={t("serverTitle")}
          className="px-2"
          value={value}
          onChange={(event) => choose(event.target.value)}
        >
          <option value={CLOUD}>{t("cloud")}</option>
          {hosts.flatMap((item) =>
            item.host.folders.map((folder) => (
              <option
                key={optionValue(item.id, folder.path)}
                value={optionValue(item.id, folder.path)}
              >
                {t("serverFolderOption", {
                  server: item.host.name,
                  folder: folderName(folder.path),
                })}
              </option>
            )),
          )}
          {onServer && host === null && (
            <option value={value} disabled>
              {folderName(onServer.folder)}
            </option>
          )}
        </NativeSelect>
        {onServer && host === null ? (
          <p className="text-muted-foreground text-xs">{t("serverOffline")}</p>
        ) : (
          <p className="text-muted-foreground text-xs">{t("serverHelp")}</p>
        )}
        {onServer && (
          <NativeConversationControl
            target={onServer}
            server={host?.host.name ?? folderName(onServer.folder)}
            onChange={(next) => setTarget(conversationId, next, false)}
            claudeEnabled={host?.host.agents.includes("claude_code") === true}
            codexEnabled={host?.host.agents.includes("codex") === true}
          />
        )}
      </div>
    </NativeDisclosure>
  );
}
