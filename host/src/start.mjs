// `inerwork-host start`: everything between "I have a server" and "my agents work
// there", in one go and in the words of the person doing it. The command the
// console shows under Settings > Servers ends here. Each step is skipped when it
// is already done, so running it again is safe and finishes what was left.

import { mkdirSync, realpathSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";

const YES = ["", "s", "si", "sí", "y", "yes"];
const CHOICES = { 1: ["claude"], 2: ["codex"], 3: ["claude", "codex"], 4: [] };
const LABEL = { claude: "Claude Code", codex: "Codex" };
const AGENT = { claude: "claude_code", codex: "codex" };

/**
 * @param {object} store the host's Store
 * @param {{ server?: string, code?: string, name?: string, yes?: boolean, service?: boolean, login?: boolean }} options
 * @param {{ ask: (q: string) => Promise<string>, say: (m: string) => void, link: Function, isSetUp: () => boolean, setup: () => void, ready: () => Promise<string[]>, login: (agent: string) => boolean, installService: () => boolean }} steps
 */
export async function start(store, options, steps) {
  const { say, ask } = steps;
  await linkOnce(store, options, steps);
  const folders = shareOnce(store);
  say(`\n✓ Carpeta de trabajo: ${folders.join(", ")}`);
  say(`  Tus agentes pueden leer, cambiar y borrar archivos ahí y ejecutar comandos como "${userInfo().username}".`);

  if (!steps.isSetUp()) {
    say("\nInstalando Claude Code y Codex. Tarda alrededor de un minuto.");
    steps.setup();
  }
  const kept = options.service === false || steps.installService();

  let ready = await steps.ready();
  if (ready.length === 0 && options.login !== false) {
    say("\n¿Con qué cuenta tuya van a trabajar tus agentes en esta máquina?");
    say("  1) Claude Code\n  2) Codex (ChatGPT)\n  3) Las dos\n  4) Después");
    let wanted;
    while (wanted === undefined) wanted = CHOICES[(await ask("Elige 1, 2, 3 o 4: ")) || "1"];
    for (const agent of wanted) {
      say(`\nEntra a ${LABEL[agent]}: abre el enlace que sale abajo, en tu celular si quieres, y sigue los pasos.\n`);
      steps.login(agent);
    }
    ready = await steps.ready();
  }
  say("");
  for (const agent of ["claude", "codex"]) {
    if (ready.includes(AGENT[agent])) say(`✓ ${LABEL[agent]}: listo`);
  }
  if (ready.length === 0) {
    say("! Falta entrar a Claude Code o Codex. Cuando quieras: inerwork-host login claude (o codex)");
  }
  if (!kept) {
    say("\n! No se pudo dejar encendido solo en esta máquina. Déjalo abierto con: inerwork-host serve");
    return;
  }
  say(`\nListo. En Inerwork abre un chat y elige "${store.host().name}" para trabajar aquí.`);
}

async function linkOnce(store, options, { ask, say, link }) {
  const known = store.host();
  const server = options.server ?? known.server ?? process.env.INERWORK_HOST_SERVER;
  const session = store.session();
  if (session && !options.code) {
    say(`✓ Ya está enlazada como "${known.name}" con la cuenta ${session.account?.email}.`);
    return;
  }
  if (!server) throw new Error("Falta la dirección: inerwork-host start https://tu-inerwork");
  const confirm = async (account, origin) => {
    say(`Esta máquina se va a enlazar con la cuenta ${account.email} en ${origin}.`);
    return options.yes || YES.includes((await ask("¿Es tu cuenta? [S/n] ")).toLowerCase());
  };
  let code = options.code;
  for (;;) {
    code ||= await ask("Pega el código (en Inerwork: Settings > Servers > Add a server): ");
    try {
      const { name } = await link(store, { ...options, address: server, code, confirm });
      say(`✓ Enlazada como "${name}".`);
      return;
    } catch (error) {
      if (!error.expired) throw error;
      say("Ese código ya venció o ya se usó. Crea otro en Inerwork.");
      if (options.yes) throw error;
      code = null;
    }
  }
}

/** The folders agents may work in; a first run shares one new folder and nothing else. */
function shareOnce(store) {
  if (store.host().shares.length === 0) {
    const path = join(homedir(), "inerwork");
    mkdirSync(path, { recursive: true });
    store.updateHost((host) => ({ ...host, shares: [{ path: realpathSync(path), mode: "full_access" }] }));
  }
  return store.host().shares.map((share) => share.path);
}
