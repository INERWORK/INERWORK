"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, Copy, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button, Spinner } from "@/components/ui";
import { serverHosts, useConnectedComputers } from "@/hooks/use-connected-computers";
import { ROUTES } from "@/lib/constants";
import { createServerPairingCode, serverCommand, type PairingCode } from "@/lib/pairing-api";

interface Shown {
  pairing: PairingCode;
  /** When it stops working, by this browser's clock. */
  until: number;
  /** The servers already linked when it was made, so the next one is the new one. */
  known: string[];
}

/** How often the list is read while somebody waits for their server to appear. */
const WAITING_MS = 3_000;

/**
 * Link a server with one command. The command carries a single-use code made on a
 * click; the card waits for that server to connect and says so, so nobody has to
 * go looking for whether it worked.
 */
export function AddServer({ known }: { known: string[] }) {
  const t = useTranslations("servers");
  const [shown, setShown] = useState<Shown | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  const issue = useMutation({
    mutationFn: createServerPairingCode,
    onSuccess: (pairing) => {
      const at = Date.now();
      setNow(at);
      setCopied(false);
      setShown({ pairing, until: at + pairing.expires_in * 1000, known });
    },
  });
  const { data } = useConnectedComputers(shown ? WAITING_MS : undefined);
  const arrived = shown
    ? serverHosts(data?.items).find((item) => !shown.known.includes(item.id))
    : undefined;

  useEffect(() => {
    if (!shown) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [shown]);

  if (arrived) {
    return (
      <div className="space-y-3">
        <p role="status" className="flex items-center gap-2 text-sm">
          <Check className="size-4 shrink-0" aria-hidden />
          {t("arrived", { name: arrived.host.name })}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={ROUTES.CHAT}>{t("openChat")}</Link>
          </Button>
          <Button variant="outline" onClick={() => setShown(null)}>
            {t("done")}
          </Button>
        </div>
      </div>
    );
  }

  const left = shown ? Math.max(0, Math.ceil((shown.until - now) / 60_000)) : 0;
  if (!shown || left === 0) {
    return (
      <div className="space-y-2">
        {shown && (
          <p role="status" className="text-sm">
            {t("expired")}
          </p>
        )}
        {issue.isError && (
          <p role="alert" className="text-destructive text-sm">
            {t("failed")}
          </p>
        )}
        <Button onClick={() => issue.mutate()} disabled={issue.isPending}>
          <Plus className="size-4" aria-hidden />
          {shown ? t("again") : t("add")}
        </Button>
      </div>
    );
  }

  const command = serverCommand(window.location.origin, shown.pairing.code);
  const copy = async () => {
    await navigator.clipboard.writeText(command);
    setCopied(true);
  };
  return (
    <div className="space-y-3">
      <ol className="list-inside list-decimal space-y-1 text-sm">
        <li>{t("step1")}</li>
        <li>{t("step2")}</li>
      </ol>
      <code className="bg-muted block rounded-md p-3 text-xs break-all select-all">{command}</code>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void copy()}>
          {copied ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Copy className="size-4" aria-hidden />
          )}
          {copied ? t("copied") : t("copy")}
        </Button>
        <p className="text-muted-foreground text-xs">{t("expiresIn", { minutes: left })}</p>
      </div>
      <p role="status" className="text-muted-foreground flex items-center gap-2 text-sm">
        <Spinner className="size-4" />
        {t("waiting")}
      </p>
    </div>
  );
}
