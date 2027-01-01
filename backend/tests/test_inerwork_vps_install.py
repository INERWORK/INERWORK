"""Run the customer's installer against a fake Docker, a real git and a local billing service.

Docker, `sleep` and curl's public HTTPS checks are replaced on `PATH`; git, python
and the licence request are real, behind a wrapper. Every call records its own
arguments and the command lines that were visible on the host while it ran, which
is where a leaked key would show.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import threading
import uuid
from collections.abc import Generator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = "scripts/inerwork-vps-install.sh"
BASH = shutil.which("bash") or "/bin/bash"
KEY = "inw_lic_" + "Kq7-_" * 8 + "abc"
PUBLIC_KEY = "P" * 43
REGISTRY = "registro.ejemplo.com"
PREFIX = f"{REGISTRY}/inerwork/inerwork"
PASSWORD = "una clave larga de prueba"
QUESTIONS = "ia.ejemplo.com\napi-ia.ejemplo.com\nana@ejemplo.com\n"
OWNER = f"{PASSWORD}\n{PASSWORD}\nTaller Ruiz\n"
STILL_WORKS = "sigue funcionando"

FAKE_COMMAND = """
import json, os, sys
from pathlib import Path

state = Path(os.environ["FAKE_STATE"])
name, args = Path(sys.argv[0]).name, sys.argv[1:]
visible = []
for entry in Path("/proc").glob("[0-9]*/cmdline"):
    try:
        visible.append(entry.read_bytes().replace(b"\\0", b" ").decode(errors="replace"))
    except OSError:
        pass
call = {"name": name, "args": args, "visible": visible, "environment": dict(os.environ)}
env_file = Path("backend/.env")
call["env_file"] = env_file.read_text() if env_file.exists() else ""
call["backups"] = sorted(p.name for p in Path("respaldos").glob("*.dump"))


def done(code=0, output="", error=""):
    with (state / "calls.jsonl").open("a") as calls:
        calls.write(json.dumps(call) + "\\n")
    sys.stdout.write(output)
    sys.stderr.write(error)
    sys.stdout.flush()
    os._exit(code)


def failing(step):
    return (state / f"fail-{step}").exists()


if name == "sleep":
    done()
if name == "curl" and args[-1].startswith("https://"):
    done()
if name != "docker":
    with (state / "calls.jsonl").open("a") as calls:
        calls.write(json.dumps(call) + "\\n")
    os.execv(os.environ[f"REAL_{name}"], [name, *args])

images = state / "images"
if args[:1] == ["login"]:
    call["stdin"] = sys.stdin.read()
    done(1, error="denied: licencia\\n") if failing("login") else done(0, "Login Succeeded\\n")
if args[:1] == ["pull"]:
    if failing("pull"):
        done(1, error="manifest unknown\\n")
    with images.open("a") as handle:
        handle.write(args[1] + "\\n")
    done()
if args[:2] == ["image", "inspect"]:
    have = images.read_text().split() if images.exists() else []
    done(0 if set(args[2:]) <= set(have) else 1)
if args[:1] == ["inspect"]:
    done(0, "unhealthy\\n" if failing("health") else "healthy\\n")
if "ps" in args:
    done(0, f"{args[-1]}-id\\n")
if "exec" in args and "db" in args:
    done(1, "PARTIAL") if failing("backup") else done(0, "PGDMP a whole dump")
if "exec" in args:
    call["stdin"] = sys.stdin.read()
if "up" in args and "docker-compose-prod.yml" in args and failing("up"):
    done(1)
done()
"""


class Billing:
    """The one endpoint the installer calls, answering whatever it is set to."""

    def __init__(self) -> None:
        self.status = 200
        self.raw: bytes | None = None
        self.offer: dict[str, object] = {
            "plan": "self_hosted",
            "status": "active",
            "seats": 10,
            "public_key": PUBLIC_KEY,
            "registry": REGISTRY,
            "image_prefix": PREFIX,
            "version": None,
            "manage_url": "https://cobro.ejemplo.com/cuenta",
        }
        self.requests: list[tuple[str, str | None]] = []
        billing = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self) -> None:
                billing.requests.append((self.path, self.headers["Authorization"]))
                body = billing.raw
                if body is None:
                    body = json.dumps(billing.offer).encode()
                self.send_response(billing.status)
                self.send_header("Location", "/elsewhere")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, format: str, *args: object) -> None:
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def refuse(self, status: int, detail: str) -> None:
        self.status = status
        self.raw = json.dumps({"detail": detail}).encode()

    def accept(self) -> None:
        self.status, self.raw = 200, None


@pytest.fixture
def billing() -> Generator[Billing]:
    service = Billing()
    yield service
    service.server.shutdown()
    service.server.server_close()


class Server:
    """A customer's server: a clone of the repository and nothing else."""

    def __init__(self, path: Path, billing: Billing) -> None:
        self.billing = billing
        self.origin = path / "origin"
        self.app = path / "inerwork"
        self.state = path / "state"
        self.state.mkdir()
        binaries = path / "bin"
        binaries.mkdir()
        for name in ("docker", "curl", "sleep", "python3", "git"):
            fake = binaries / name
            fake.write_text(f"#!{sys.executable} -I\n{FAKE_COMMAND}")
            fake.chmod(0o700)
        real = {name: shutil.which(name) for name in ("curl", "python3", "git")}
        self.env = {
            "PATH": f"{binaries}:{os.environ['PATH']}",
            "HOME": str(path),
            "LC_ALL": "C.UTF-8",
            "FAKE_STATE": str(self.state),
            **{f"REAL_{name}": path for name, path in real.items() if path is not None},
            "GIT_CONFIG_GLOBAL": os.devnull,
            "GIT_CONFIG_NOSYSTEM": "1",
        }
        for name in (SCRIPT, "scripts/server-init.sh", "backend/.env.example", ".gitignore"):
            target = self.origin / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(ROOT / name, target)
        self.git(self.origin, "init", "--quiet", "--initial-branch=inerwork/main")
        self.first = self.publish("one")
        self.git(path, "clone", "--quiet", str(self.origin), str(self.app))
        billing.offer["version"] = self.first

    def git(self, where: Path, *args: str) -> str:
        identity = ("-c", "user.name=t", "-c", "user.email=t@example.com")
        done = subprocess.run(
            [self.env["REAL_git"], *identity, *args],
            cwd=where,
            env={**self.env, "PATH": os.environ["PATH"]},
            capture_output=True,
            text=True,
            check=True,
        )
        return done.stdout.strip()

    def publish(self, content: str) -> str:
        """Commit a release to the public repository; the tag its images carry."""
        (self.origin / "docker-compose-prod.yml").write_text(content)
        self.git(self.origin, "add", "-A")
        self.git(self.origin, "commit", "--quiet", "-m", content)
        return "sha-" + self.git(self.origin, "rev-parse", "HEAD")[:7]

    def run(
        self, *args: str, answers: str = "", key: str | None = None
    ) -> subprocess.CompletedProcess[str]:
        env = self.env if key is None else {**self.env, "INERWORK_LICENSE_KEY": key}
        return subprocess.run(
            [BASH, SCRIPT, *args],
            cwd=self.app,
            env=env,
            input=answers,
            capture_output=True,
            text=True,
            timeout=60,
        )

    def configure(
        self, *, answers: str = f"{KEY}\n{QUESTIONS}", key: str | None = None
    ) -> subprocess.CompletedProcess[str]:
        return self.run(
            "--licencia-url", self.billing.url, "--solo-configurar", answers=answers, key=key
        )

    def install(self) -> None:
        configured = self.configure()
        assert configured.returncode == 0, configured.stderr
        installed = self.run("--reanudar", "--yes", answers=OWNER)
        assert installed.returncode == 0, installed.stderr
        (self.state / "calls.jsonl").unlink()
        self.billing.requests.clear()

    def fail(self, step: str) -> None:
        (self.state / f"fail-{step}").touch()

    def repair(self, step: str) -> None:
        (self.state / f"fail-{step}").unlink()

    @property
    def env_path(self) -> Path:
        return self.app / "backend/.env"

    def setting(self, name: str) -> str | None:
        found = re.findall(rf"(?m)^{name}=(.*)$", self.env_path.read_text())
        assert len(found) <= 1, name
        return found[0] if found else None

    @property
    def calls(self) -> list[dict]:
        path = self.state / "calls.jsonl"
        return [json.loads(line) for line in path.read_text().splitlines()] if path.exists() else []

    @property
    def commands(self) -> list[str]:
        """What Docker was told to do, without the questions it was only asked."""
        asked = (" ps ", "inspect", "version", "docker info")
        lines = [f"{c['name']} {' '.join(c['args'])}" for c in self.calls if c["name"] == "docker"]
        return [line for line in lines if not any(word in f"{line} " for word in asked)]

    @property
    def backups(self) -> list[Path]:
        return sorted((self.app / "respaldos").glob("*"))


@pytest.fixture
def server(tmp_path: Path, billing: Billing) -> Server:
    return Server(tmp_path, billing)


def position(commands: list[str], *words: str) -> int:
    return next(n for n, line in enumerate(commands) if all(word in line for word in words))


def assert_key_never_shown(server: Server, *runs: subprocess.CompletedProcess[str]) -> None:
    for run in runs:
        assert KEY not in run.stdout + run.stderr
    assert server.calls
    for call in server.calls:
        assert not any(KEY in line for line in call["visible"]), call["args"]
        assert not any(KEY in value for value in call["environment"].values()), call["args"]


def test_a_licensed_install_takes_everything_from_the_licence(
    server: Server, billing: Billing
) -> None:
    configured = server.configure()
    assert configured.returncode == 0, configured.stderr
    assert "10 asientos" in configured.stdout
    installation = server.setting("INERWORK_INSTALLATION_ID")
    assert installation is not None
    assert str(uuid.UUID(installation)) == installation
    assert server.setting("INERWORK_LICENSE_KEY") == KEY
    assert server.setting("INERWORK_LICENSE_URL") == billing.url
    assert server.setting("INERWORK_LICENSE_PUBLIC_KEY") == PUBLIC_KEY
    assert server.setting("AGENTICOS_IMAGE_PREFIX") == PREFIX
    assert server.setting("AGENTICOS_VERSION") == server.first
    assert server.setting("INERWORK_MANAGED") is None
    assert server.env_path.stat().st_mode & 0o777 == 0o600
    assert billing.requests == [
        (f"/v1/licencias/instalacion?installation_id={installation}", f"Bearer {KEY}")
    ]
    assert server.commands == []

    installed = server.run("--reanudar", "--yes", answers=OWNER)
    assert installed.returncode == 0, installed.stderr
    login = next(call for call in server.calls if call["args"][:1] == ["login"])
    assert login["args"] == ["login", REGISTRY, "-u", "licencia", "--password-stdin"]
    assert login["stdin"] == KEY
    commands = server.commands
    assert commands[:4] == [
        f"docker login {REGISTRY} -u licencia --password-stdin",
        f"docker pull {PREFIX}-backend:{server.first}",
        f"docker pull {PREFIX}-frontend:{server.first}",
        f"docker logout {REGISTRY}",
    ]
    assert (
        position(commands, "docker-compose-prod.yml", "up -d")
        < position(commands, "exec -T app", "bootstrap")
        < position(commands, "docker-compose-prod.frontend.yml", "up -d")
        < position(commands, "docker-compose-traefik.yml", "up -d")
    )
    assert not any(" build " in command for command in commands)
    assert_key_never_shown(server, configured, installed)


def test_the_key_can_come_from_the_environment_and_no_child_inherits_it(server: Server) -> None:
    configured = server.configure(answers=QUESTIONS, key=KEY)
    assert configured.returncode == 0, configured.stderr
    assert server.setting("INERWORK_LICENSE_KEY") == KEY
    assert_key_never_shown(server, configured)


def test_a_key_with_the_wrong_shape_is_refused_without_repeating_it(server: Server) -> None:
    result = server.configure(answers=QUESTIONS, key="inw_lic_secreta")
    assert result.returncode == 1
    assert "no tiene el formato" in result.stderr
    assert "secreta" not in result.stdout + result.stderr
    assert not server.env_path.exists()

    asked_again = server.configure(answers=f"inw_lic_secreta\n{KEY}\n{QUESTIONS}")
    assert asked_again.returncode == 0, asked_again.stderr
    assert "secreta" not in asked_again.stdout + asked_again.stderr


@pytest.mark.parametrize(
    ("status", "detail"),
    [
        (401, "Esta clave no existe. Revisa que esté completa."),
        (402, "Tu licencia está pausada."),
        (409, "Esta licencia ya se usa en otra instalación."),
    ],
)
def test_a_refusal_is_shown_and_resuming_keeps_the_installation_id(
    server: Server, billing: Billing, status: int, detail: str
) -> None:
    billing.refuse(status, detail)
    refused = server.configure()
    assert refused.returncode == 1
    assert detail in refused.stderr
    assert "--reanudar" in refused.stderr
    assert server.setting("INERWORK_LICENSE_KEY") is None
    installation = server.setting("INERWORK_INSTALLATION_ID")
    assert installation is not None

    billing.accept()
    resumed = server.run("--reanudar", "--yes", answers=f"{KEY}\n{OWNER}")
    assert resumed.returncode == 0, resumed.stderr
    assert server.setting("INERWORK_INSTALLATION_ID") == installation
    assert server.setting("AGENTICOS_VERSION") == server.first
    assert {path for path, _ in billing.requests} == {
        f"/v1/licencias/instalacion?installation_id={installation}"
    }
    assert_key_never_shown(server, refused, resumed)


def test_a_refusal_cannot_drive_the_terminal(server: Server, billing: Billing) -> None:
    billing.refuse(402, "\x1b[2JPausada\r\n\u202eoculto" + "x" * 1000)
    result = server.configure()
    assert "Pausada" in result.stderr
    assert "\x1b[2J" not in result.stderr
    assert "\u202e" not in result.stderr
    assert "x" * 301 not in result.stderr


def test_a_refusal_without_a_reason_still_says_something(server: Server, billing: Billing) -> None:
    billing.status, billing.raw = 402, b"<html>"
    assert "pausada o cancelada" in server.configure().stderr


@pytest.mark.parametrize(
    "changes",
    [
        {"image_prefix": f"{REGISTRY}/inerwork/inerwork;reboot"},
        {"image_prefix": f"{REGISTRY}/inerwork/$(reboot)"},
        {"image_prefix": "otro.ejemplo.com/inerwork/inerwork"},
        {"image_prefix": REGISTRY},
        {"registry": "registro"},
        {"registry": "--help.ejemplo.com"},
        {"registry": f"{REGISTRY}\n"},
        {"version": "latest"},
        {"version": "sha-abc1234\nVAULT_MASTER_KEY=0"},
        {"version": "--upload-pack=reboot"},
        {"version": 1},
        {"public_key": "corta"},
        {"public_key": PUBLIC_KEY + "\nDEBUG=true"},
        {"public_key": None},
        {"seats": 0},
        {"seats": "10"},
        {"seats": True},
        {"status": "suspended"},
    ],
)
def test_an_answer_with_an_unexpected_value_is_never_written(
    server: Server, billing: Billing, changes: dict[str, object]
) -> None:
    billing.offer |= changes
    result = server.configure()
    assert result.returncode == 1
    assert f"Campo no válido en la respuesta: {next(iter(changes))}" in result.stderr or (
        changes.get("registry") is not None and "image_prefix" in result.stderr
    )
    assert server.setting("INERWORK_LICENSE_KEY") is None
    assert server.setting("AGENTICOS_VERSION") == "local"
    assert "reboot" not in server.env_path.read_text()


@pytest.mark.parametrize("raw", [b"", b"<html>", b"[]", b"null"])
def test_an_answer_that_is_not_an_object_is_refused(
    server: Server, billing: Billing, raw: bytes
) -> None:
    billing.raw = raw
    result = server.configure()
    assert result.returncode == 1
    assert "no se puede usar" in result.stderr
    assert server.setting("INERWORK_LICENSE_KEY") is None


@pytest.mark.parametrize("status", [302, 500])
def test_another_status_is_refused_and_a_redirect_is_not_followed(
    server: Server, billing: Billing, status: int
) -> None:
    billing.status = status
    result = server.configure()
    assert result.returncode == 1
    assert f"error {status}" in result.stderr
    assert len(billing.requests) == 1


def test_an_unreachable_service_is_named(server: Server, billing: Billing) -> None:
    billing.server.shutdown()
    billing.server.server_close()
    result = server.configure()
    assert result.returncode == 1
    assert "no se pudo consultar la licencia" in result.stderr


def test_a_licence_without_a_published_version_stops(server: Server, billing: Billing) -> None:
    billing.offer["version"] = None
    result = server.configure()
    assert result.returncode == 1
    assert "todavía no publica una versión" in result.stderr


@pytest.mark.parametrize(
    "url",
    [
        "http://cobro.ejemplo.com",
        "https://u:p@cobro.ejemplo.com",
        "https://a.co/?x=1",
        "ftp://a.co",
    ],
)
def test_the_licence_address_is_checked_before_the_key_is_asked(server: Server, url: str) -> None:
    result = server.run("--licencia-url", url, answers=KEY)
    assert result.returncode == 1
    assert "dirección de licencia no válida" in result.stderr


@pytest.mark.parametrize(
    "args",
    [
        ("--licencia-url", "https://a.co", "--imagenes", "a.co/b", "--version", "1.0.0"),
        ("--actualizar", "--reanudar"),
        ("--actualizar", "--solo-configurar"),
        ("--actualizar", "--licencia-url", "https://a.co"),
        ("--actualizar", "--imagenes", "a.co/b", "--version", "1.0.0"),
    ],
)
def test_options_that_contradict_each_other_are_refused(
    server: Server, args: tuple[str, ...]
) -> None:
    result = server.run(*args)
    assert result.returncode == 1
    assert not server.env_path.exists()


def test_without_the_option_nothing_about_a_licence_happens(
    server: Server, billing: Billing
) -> None:
    configured = server.run("--solo-configurar", answers=QUESTIONS, key=KEY)
    assert configured.returncode == 0, configured.stderr
    assert not re.search(r"(?m)^INERWORK_", server.env_path.read_text())
    assert server.setting("AGENTICOS_VERSION") == "local"
    installed = server.run("--reanudar", "--yes", answers=OWNER)
    assert installed.returncode == 0, installed.stderr
    assert sum(" build " in command for command in server.commands) == 2
    assert not any("login" in command for command in server.commands)
    assert billing.requests == []

    refused = server.run("--actualizar", "--yes")
    assert refused.returncode == 1
    assert "no tiene licencia" in refused.stderr


def test_the_install_moves_the_checkout_to_the_version_of_the_images(server: Server) -> None:
    server.publish("two")
    server.git(server.app, "pull", "--quiet")
    server.install()
    assert (server.app / "docker-compose-prod.yml").read_text() == "one"


def test_resuming_keeps_the_version_and_needs_no_licence_for_downloaded_images(
    server: Server, billing: Billing
) -> None:
    server.install()
    billing.offer["version"] = server.publish("two")
    billing.refuse(402, "Pausada.")
    resumed = server.run("--reanudar", "--yes", answers=OWNER)
    assert resumed.returncode == 0, resumed.stderr
    assert server.setting("AGENTICOS_VERSION") == server.first
    assert billing.requests == []

    (server.state / "images").unlink()
    without_images = server.run("--reanudar", "--yes", answers=OWNER)
    assert without_images.returncode == 1
    assert "Pausada." in without_images.stderr


def test_the_key_is_never_sent_to_another_registry(server: Server) -> None:
    server.install()
    (server.state / "images").unlink()
    server.env_path.write_text(server.env_path.read_text().replace(PREFIX, "ghcr.io/otro/otro"))
    result = server.run("--reanudar", "--yes", answers=OWNER)
    assert result.returncode == 1
    assert not any("login" in command for command in server.commands)


def test_a_failed_download_signs_out_of_the_registry(server: Server) -> None:
    assert server.configure().returncode == 0
    server.fail("pull")
    result = server.run("--reanudar", "--yes", answers=OWNER)
    assert result.returncode == 1
    assert "no se pudo descargar" in result.stderr
    assert server.commands[-1] == f"docker logout {REGISTRY}"


def test_updating_to_the_same_version_does_nothing(server: Server) -> None:
    server.install()
    before = server.env_path.read_text()
    result = server.run("--actualizar")
    assert result.returncode == 0, result.stderr
    assert f"Ya tienes la versión {server.first}" in result.stdout
    assert server.commands == []
    assert server.backups == []
    assert server.env_path.read_text() == before
    assert_key_never_shown(server, result)


def test_updating_backs_up_first_and_says_how_to_go_back(server: Server, billing: Billing) -> None:
    server.install()
    previous_commit = server.git(server.app, "rev-parse", "HEAD")
    installation = server.setting("INERWORK_INSTALLATION_ID")
    vault_key = server.setting("VAULT_MASTER_KEY")
    second = server.publish("two")
    billing.offer["version"] = second

    result = server.run("--actualizar", answers="s\n")
    assert result.returncode == 0, result.stderr
    [backup] = server.backups
    assert backup.read_text() == "PGDMP a whole dump"
    assert backup.stat().st_mode & 0o777 == 0o600
    assert backup.parent.stat().st_mode & 0o777 == 0o700
    assert str(backup) in result.stdout
    assert f"AGENTICOS_VERSION={server.first}" in result.stdout
    assert previous_commit in result.stdout

    commands = server.commands
    steps = [
        position(commands, "exec -T db", "pg_dump"),
        position(commands, f"pull {PREFIX}-backend:{second}"),
        position(commands, f"pull {PREFIX}-frontend:{second}"),
        position(commands, "stop app worker"),
        position(commands, "docker-compose-prod.yml", "up -d"),
        position(commands, "docker-compose-prod.frontend.yml", "up -d"),
        position(commands, "docker-compose-traefik.yml", "up -d"),
    ]
    assert steps == sorted(steps)
    assert not any("bootstrap" in command for command in commands)
    for call in server.calls:
        if f"AGENTICOS_VERSION={second}" in call["env_file"]:
            assert call["backups"] == [backup.name]

    assert server.setting("AGENTICOS_VERSION") == second
    assert server.setting("INERWORK_INSTALLATION_ID") == installation
    assert server.setting("VAULT_MASTER_KEY") == vault_key
    assert server.env_path.stat().st_mode & 0o777 == 0o600
    assert (server.app / "docker-compose-prod.yml").read_text() == "two"
    assert server.git(server.app, "status", "--porcelain") == ""
    assert_key_never_shown(server, result)


def assert_unchanged(server: Server, result: subprocess.CompletedProcess[str]) -> None:
    assert result.returncode == 1
    assert STILL_WORKS in result.stderr
    assert server.setting("AGENTICOS_VERSION") == server.first
    assert (server.app / "docker-compose-prod.yml").read_text() == "one"
    assert not any(" up " in f"{c} " or " stop " in c for c in server.commands)


@pytest.mark.parametrize("status", [401, 402, 409])
def test_a_licence_in_bad_standing_changes_nothing(
    server: Server, billing: Billing, status: int
) -> None:
    server.install()
    server.publish("two")
    billing.refuse(status, "No se puede.")
    result = server.run("--actualizar", "--yes")
    assert_unchanged(server, result)
    assert "No se puede." in result.stderr
    assert server.commands == []
    assert server.backups == []


def test_an_update_without_a_backup_does_not_happen(server: Server, billing: Billing) -> None:
    server.install()
    billing.offer["version"] = server.publish("two")
    server.fail("backup")
    result = server.run("--actualizar", "--yes")
    assert_unchanged(server, result)
    assert "no se pudo respaldar" in result.stderr
    assert server.backups == []
    assert not any("pull" in command for command in server.commands)


@pytest.mark.parametrize("step", ["login", "pull"])
def test_an_update_that_cannot_download_changes_nothing(
    server: Server, billing: Billing, step: str
) -> None:
    server.install()
    billing.offer["version"] = server.publish("two")
    server.fail(step)
    assert_unchanged(server, server.run("--actualizar", "--yes"))


def test_an_update_keeps_out_of_a_checkout_edited_by_hand(server: Server, billing: Billing) -> None:
    server.install()
    billing.offer["version"] = server.publish("two")
    (server.app / "backend/.env.example").write_text("mine")
    result = server.run("--actualizar", "--yes")
    assert_unchanged(server, result)
    assert "backend/.env.example" in result.stderr
    assert server.backups == []


def test_an_update_needs_the_code_of_its_version(server: Server, billing: Billing) -> None:
    server.install()
    billing.offer["version"] = "sha-0000000"
    result = server.run("--actualizar", "--yes")
    assert_unchanged(server, result)
    assert "no está en el repositorio" in result.stderr


def test_an_update_follows_the_installed_version_and_not_a_pulled_checkout(
    server: Server, billing: Billing
) -> None:
    server.install()
    first_commit = server.git(server.app, "rev-parse", "HEAD")
    second = server.publish("two")
    server.publish("three")
    server.git(server.app, "checkout", "--quiet", "inerwork/main")
    server.git(server.app, "pull", "--quiet")
    billing.offer["version"] = second
    result = server.run("--actualizar", "--yes")
    assert result.returncode == 0, result.stderr
    assert first_commit in result.stdout
    assert (server.app / "docker-compose-prod.yml").read_text() == "two"

    billing.offer["version"] = server.first
    older = server.run("--actualizar", "--yes")
    assert older.returncode == 1
    assert "más antigua" in older.stderr
    assert server.setting("AGENTICOS_VERSION") == second


def test_an_update_to_a_release_number_uses_its_tag(server: Server, billing: Billing) -> None:
    server.install()
    server.publish("two")
    server.git(server.origin, "tag", "v1.139.0")
    billing.offer["version"] = "1.139.0"
    result = server.run("--actualizar", "--yes")
    assert result.returncode == 0, result.stderr
    assert (server.app / "docker-compose-prod.yml").read_text() == "two"


def test_an_update_can_be_declined(server: Server, billing: Billing) -> None:
    server.install()
    billing.offer["version"] = server.publish("two")
    result = server.run("--actualizar", answers="n\n")
    assert result.returncode == 1
    assert "no cambié nada" in result.stderr
    assert server.commands == []


@pytest.mark.parametrize("step", ["up", "health"])
def test_an_update_that_does_not_start_says_how_to_go_back(
    server: Server, billing: Billing, step: str
) -> None:
    server.install()
    billing.offer["version"] = server.publish("two")
    server.fail(step)
    result = server.run("--actualizar", "--yes")
    assert result.returncode == 1
    [backup] = server.backups
    assert str(backup) in result.stdout
    assert f"AGENTICOS_VERSION={server.first}" in result.stdout
    assert "--reanudar" not in result.stdout + result.stderr
    assert STILL_WORKS not in result.stderr


def test_an_interrupted_update_is_pointed_at_the_start_commands(server: Server) -> None:
    server.install()
    server.fail("health")
    result = server.run("--actualizar")
    assert result.returncode == 0, result.stderr
    assert "la API no está funcionando" in result.stderr
    assert "docker-compose-prod.yml" in result.stdout
    assert server.commands == []


def test_an_update_refuses_optional_services_it_would_leave_behind(server: Server) -> None:
    server.install()
    with server.env_path.open("a") as handle:
        handle.write("SANDBOXD_TOKEN=secreto\n")
    result = server.run("--actualizar", "--yes")
    assert result.returncode == 1
    assert "SANDBOXD_TOKEN" in result.stderr
    assert "secreto" not in result.stdout + result.stderr
