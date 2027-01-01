// Stands in for an ACP adapter: announces itself, echoes each line, exits on {"exit": n}.
import { createInterface } from "node:readline";

process.stdout.write(`${JSON.stringify({ ready: true, cwd: process.cwd() })}\n`);
for await (const line of createInterface({ input: process.stdin })) {
  const message = JSON.parse(line);
  if (typeof message.exit === "number") process.exit(message.exit);
  process.stdout.write(`${JSON.stringify({ echo: message })}\n`);
}
