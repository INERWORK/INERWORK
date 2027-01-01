# Inerwork Host

Inerwork Host makes a server, a VPS or another computer one of *your* computers
for an Inerwork deployment, the way the desktop app makes your laptop one. Your
agents can then work in the folders you share there, run commands, and hand a
conversation to Claude Code or Codex signed in on that machine by you.

It has no screen and no window. It holds one outbound WebSocket to the server's
device hub (`/api/v1/ws/device`), with a session of its own; nothing listens on
the machine. Node 22 or later is the only requirement: the host itself has no
dependencies.

## What runs where

| Piece | Where | What it holds |
|---|---|---|
| Inerwork server | Docker, anywhere | The console, the API, agents' specs, chats, the vault |
| Inerwork Host | the machine that does the work | Shared folders, Claude Code and Codex with *your* sign-in |
| Clients | browser, desktop app, phone | Nothing of the work: they show it and send input |

One server can have any number of hosts: a VPS, a Mac, a machine at your site.
Each appears under **Work on a server** in a chat, in the web console and the
phone app.

## Set up

```bash
git clone --branch inerwork/main https://github.com/INERWORK/INERWORK.git ~/inerwork
cd ~/inerwork/host
alias inerwork-host="node $PWD/bin/inerwork-host.mjs"

inerwork-host setup                         # the pinned Claude Code and Codex adapters
inerwork-host login claude                  # you sign in; the host never sees the token
inerwork-host login codex
inerwork-host share add ~/work --full-access
inerwork-host pair https://inerwork.example.com   # paste a code from Settings > Mobile app
inerwork-host service install               # systemd user unit or LaunchAgent
```

Or in Docker, with `host/docker-compose.yml` (see the comments in it).

## Security

- **The host decides.** Every operation names a folder and a mode; the host
  refuses a folder you did not share, a wider mode, or a path that leaves the
  folder through `..` or a symbolic link, whatever the server asked.
- **Full access means as this user.** In a folder shared with `--full-access`,
  commands and coding agents run as the user that runs the host, without asking
  each time. Run the host as a dedicated user and share only what it needs.
  There is no operating-system sandbox yet, so the host does not offer the
  desktop's "write in the folder" mode.
- **Your sign-ins stay yours.** Claude Code and Codex read their own credentials
  in this user's home. The host never reads, copies or sends them, and nobody
  else should sign in for you.
- **Revoking.** Sign the host out under **Settings > Account & security > Active
  sessions**: its socket closes and it forgets the session. A session also ends
  after the deployment's `SESSION_MAX_LIFETIME_DAYS` (30 by default); pair again then.
- **Network.** Prefer a private network you control (Tailscale, WireGuard, a LAN)
  between the host and its server, or the server's public HTTPS address. Plain
  `http://` is accepted only on loopback, private and Tailscale addresses, or with
  `--allow-plain-http` for a Docker network on one machine.

## Tests

```bash
node --test test/*.test.mjs
```

The tests pair with, serve and get revoked by a stand-in server, and run a
stand-in ACP adapter; no Claude or OpenAI account is used.
