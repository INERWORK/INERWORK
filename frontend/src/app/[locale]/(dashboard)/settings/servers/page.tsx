import { ServersPanel } from "@/components/servers/servers-panel";

/** The person's own servers and computers, where their agents work. */
export default function ServersPage() {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <ServersPanel />
    </div>
  );
}
