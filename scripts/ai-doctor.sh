#!/usr/bin/env bash
set -euo pipefail

# ai-doctor.sh — Verifica el estado de una instalación de ai-dev-core en un proyecto
# Uso: ai-doctor [ruta_proyecto] [--json]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CORE_ROOT="${AI_DEV_CORE_HOME:-$(cd "${SCRIPT_DIR}/.." && pwd)}"
TARGET_DIR="."
JSON_MODE=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --json)
      JSON_MODE=true
      shift
      ;;
    -h|--help)
      echo "Uso: ai-doctor [ruta_proyecto] [--json]"
      exit 0
      ;;
    -*)
      echo "!! Opción desconocida: $1" >&2
      exit 1
      ;;
    *)
      TARGET_DIR="$1"
      shift
      ;;
  esac
done

json_escape() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\n'/\\n}"
  s="${s//$'\r'/\\r}"
  s="${s//$'\t'/\\t}"
  printf '%s' "$s"
}

if ! command -v python3 >/dev/null 2>&1; then
  if [[ "$JSON_MODE" == true ]]; then
    esc_target="$(json_escape "$TARGET_DIR")"
    esc_core="$(json_escape "$CORE_ROOT")"
    printf '{"target":"%s","coreHome":"%s","ok":false,"summary":{"pass":0,"warn":0,"fail":1},"checks":[{"id":"runtime.python3","status":"fail","message":"python3 no está instalado o no está en PATH"}]}\n' "$esc_target" "$esc_core"
  else
    echo "!! python3 no está instalado o no está en PATH" >&2
  fi
  exit 1
fi

if [[ ! -d "$TARGET_DIR" ]]; then
  if [[ "$JSON_MODE" == true ]]; then
    python3 -B - "$TARGET_DIR" "$CORE_ROOT" << 'PY'
import json
import os
import sys

target_raw, core_home = sys.argv[1], sys.argv[2]
report = {
    "target": os.path.abspath(target_raw),
    "coreHome": core_home,
    "ok": False,
    "summary": {"pass": 0, "warn": 0, "fail": 1},
    "checks": [
        {
            "id": "project.target_dir",
            "status": "fail",
            "message": f"Directorio destino no existe: {target_raw}",
        }
    ],
}
print(json.dumps(report, ensure_ascii=False, indent=2))
PY
  else
    echo "!! Directorio destino no existe: $TARGET_DIR" >&2
  fi
  exit 1
fi

TARGET_DIR="$(cd "$TARGET_DIR" && pwd)"

python3 -B - "$TARGET_DIR" "$CORE_ROOT" "$JSON_MODE" << 'PY'
import glob
import json
import os
import re
import shutil
import sys

try:
    import tomllib
except ImportError:
    tomllib = None

target = sys.argv[1]
core_home = sys.argv[2]
json_mode = sys.argv[3] == "true"

checks = []


def add_check(check_id: str, status: str, message: str) -> None:
    checks.append({"id": check_id, "status": status, "message": message})


def unquote(val: str) -> str:
    val = val.strip()
    if len(val) >= 2 and val[0] == val[-1] and val[0] in ('"', "'"):
        return val[1:-1]
    return val


# 1. runtime.bash
bash_path = shutil.which("bash")
if bash_path:
    add_check("runtime.bash", "pass", f"bash disponible ({bash_path})")
else:
    add_check("runtime.bash", "fail", "bash no encontrado en PATH")

# 2. runtime.python3
py_ver = ".".join(str(x) for x in sys.version_info[:3])
if sys.version_info >= (3, 11) and tomllib is not None:
    add_check("runtime.python3", "pass", f"Python {py_ver} (tomllib disponible)")
else:
    add_check(
        "runtime.python3",
        "fail",
        f"Python {py_ver} insuficiente o sin tomllib (se requiere Python >= 3.11)",
    )

# 3. runtime.git
git_path = shutil.which("git")
if git_path:
    add_check("runtime.git", "pass", f"git disponible ({git_path})")
else:
    add_check("runtime.git", "fail", "git no encontrado en PATH")

# 4. project.dirs
required_dirs = [
    ".claude/skills",
    ".claude/agents",
    ".agents/skills",
    ".codex/agents",
    "openspec/specs",
    "openspec/changes",
]
missing_dirs = [d for d in required_dirs if not os.path.isdir(os.path.join(target, d))]
if not missing_dirs:
    add_check(
        "project.dirs",
        "pass",
        f"Directorios requeridos presentes ({len(required_dirs)}/{len(required_dirs)})",
    )
else:
    add_check(
        "project.dirs",
        "fail",
        "Faltan directorios requeridos: " + ", ".join(missing_dirs),
    )

# 5. project.templates
template_issues = []
for tpl in ("CLAUDE.md", "AGENTS.md"):
    tpl_path = os.path.join(target, tpl)
    if not os.path.isfile(tpl_path):
        template_issues.append(f"{tpl} (faltante)")
    elif os.path.getsize(tpl_path) == 0:
        template_issues.append(f"{tpl} (vacío)")
if not template_issues:
    add_check("project.templates", "pass", "CLAUDE.md y AGENTS.md presentes y no vacíos")
else:
    add_check(
        "project.templates",
        "fail",
        "Plantillas faltantes o vacías: " + ", ".join(template_issues),
    )

# 6. project.commands_hooks
commands_dir = os.path.join(target, ".claude", "commands")
hooks_dir = os.path.join(target, ".claude", "hooks")
cmd_hook_missing = []
if not os.path.isdir(commands_dir):
    cmd_hook_missing.append(".claude/commands")
if not os.path.isdir(hooks_dir):
    cmd_hook_missing.append(".claude/hooks")

if cmd_hook_missing:
    add_check(
        "project.commands_hooks",
        "fail",
        "Directorios de comandos/hooks faltantes o rotos: " + ", ".join(cmd_hook_missing),
    )
else:
    hook_files = [
        f
        for f in sorted(os.listdir(hooks_dir))
        if not f.startswith(".") and os.path.isfile(os.path.join(hooks_dir, f))
    ]
    if not hook_files:
        add_check(
            "project.commands_hooks",
            "fail",
            "No se encontraron scripts de hooks en .claude/hooks",
        )
    else:
        non_exec = [
            f for f in hook_files if not os.access(os.path.join(hooks_dir, f), os.X_OK)
        ]
        if non_exec:
            add_check(
                "project.commands_hooks",
                "warn",
                "Hooks sin permiso de ejecución (+x): " + ", ".join(non_exec),
            )
        else:
            add_check(
                "project.commands_hooks",
                "pass",
                f".claude/commands y .claude/hooks válidos ({len(hook_files)} hooks ejecutables)",
            )

# 7. project.symlinks
broken_symlinks = []
for rel_root in (".claude", ".agents", ".codex", ".mcp.json", "orchestration"):
    abs_root = os.path.join(target, rel_root)
    if os.path.islink(abs_root) and not os.path.exists(abs_root):
        broken_symlinks.append(rel_root)
        continue
    if os.path.isdir(abs_root):
        for dirpath, dirnames, filenames in os.walk(abs_root, followlinks=False):
            for entry in sorted(dirnames) + sorted(filenames):
                full_path = os.path.join(dirpath, entry)
                if os.path.islink(full_path) and not os.path.exists(full_path):
                    broken_symlinks.append(os.path.relpath(full_path, target))

broken_symlinks = sorted(set(broken_symlinks))
if not broken_symlinks:
    add_check("project.symlinks", "pass", "Sin enlaces simbólicos rotos")
else:
    add_check(
        "project.symlinks",
        "fail",
        "Enlaces simbólicos rotos: " + ", ".join(broken_symlinks),
    )

# 8. project.mcp_json
mcp_path = os.path.join(target, ".mcp.json")
mcp_servers = None
if not os.path.isfile(mcp_path):
    add_check("project.mcp_json", "fail", ".mcp.json faltante o enlace roto")
else:
    try:
        with open(mcp_path, "r", encoding="utf-8") as f:
            mcp_data = json.load(f)
        if isinstance(mcp_data, dict) and isinstance(mcp_data.get("mcpServers"), dict):
            mcp_servers = mcp_data["mcpServers"]
            add_check(
                "project.mcp_json",
                "pass",
                f".mcp.json válido ({len(mcp_servers)} servidor(es) MCP)",
            )
        else:
            add_check(
                "project.mcp_json",
                "fail",
                ".mcp.json inválido: falta objeto 'mcpServers' en la raíz",
            )
    except Exception as exc:
        add_check("project.mcp_json", "fail", f".mcp.json con JSON inválido: {exc}")

# 9. project.skills
claude_skills_dir = os.path.join(target, ".claude", "skills")
agents_skills_dir = os.path.join(target, ".agents", "skills")
if not os.path.isdir(claude_skills_dir) or not os.path.isdir(agents_skills_dir):
    add_check(
        "project.skills",
        "fail",
        "Directorios de skills faltantes (.claude/skills o .agents/skills)",
    )
else:
    claude_entries = [
        e for e in sorted(os.listdir(claude_skills_dir)) if not e.startswith(".")
    ]
    agents_entries = [
        e for e in sorted(os.listdir(agents_skills_dir)) if not e.startswith(".")
    ]
    skill_issues = []
    if not claude_entries or not agents_entries:
        skill_issues.append("directorio de skills vacío")
    claude_set = set(claude_entries)
    agents_set = set(agents_entries)
    if claude_set != agents_set:
        only_claude = sorted(claude_set - agents_set)
        only_agents = sorted(agents_set - claude_set)
        if only_claude:
            skill_issues.append("solo en .claude/skills: " + ", ".join(only_claude))
        if only_agents:
            skill_issues.append("solo en .agents/skills: " + ", ".join(only_agents))
    for label, base_dir, entries in (
        (".claude/skills", claude_skills_dir, claude_entries),
        (".agents/skills", agents_skills_dir, agents_entries),
    ):
        for entry in entries:
            sdir = os.path.join(base_dir, entry)
            if not os.path.isdir(sdir):
                skill_issues.append(f"{label}/{entry} no es un directorio válido")
            elif not os.path.isfile(os.path.join(sdir, "SKILL.md")):
                skill_issues.append(f"{label}/{entry} sin SKILL.md")
    if skill_issues:
        add_check("project.skills", "fail", "; ".join(skill_issues))
    else:
        add_check(
            "project.skills",
            "pass",
            f"{len(claude_entries)} skills válidos sincronizados en .claude/skills y .agents/skills",
        )

# 10. project.agents_sync
claude_agents_dir = os.path.join(target, ".claude", "agents")
codex_agents_dir = os.path.join(target, ".codex", "agents")
if not os.path.isdir(claude_agents_dir):
    add_check("project.agents_sync", "fail", "Directorio .claude/agents faltante")
else:
    md_files = [
        f for f in sorted(os.listdir(claude_agents_dir)) if f.endswith(".md")
    ]
    if not md_files:
        add_check("project.agents_sync", "fail", "No hay agentes .md en .claude/agents")
    else:
        sync_issues = []
        for fname in md_files:
            md_path = os.path.join(claude_agents_dir, fname)
            if not os.path.isfile(md_path):
                sync_issues.append(f".claude/agents/{fname} (no legible/enlace roto)")
                continue
            try:
                with open(md_path, "r", encoding="utf-8") as f:
                    text = f.read()
            except Exception as exc:
                sync_issues.append(f".claude/agents/{fname} ({exc})")
                continue
            name = fname[:-3]
            m = re.match(r"^---\s*\n(.*?)\n---\s*\n(.*)$", text, re.S)
            if m:
                for line in m.group(1).splitlines():
                    if line.startswith("name:"):
                        name = unquote(line.split(":", 1)[1])
                        break
            toml_name = name.replace("-", "_") + ".toml"
            toml_path = os.path.join(codex_agents_dir, toml_name)
            if not os.path.isfile(toml_path):
                sync_issues.append(f"falta .codex/agents/{toml_name} (de {fname})")
        if sync_issues:
            add_check("project.agents_sync", "fail", "; ".join(sync_issues))
        else:
            add_check(
                "project.agents_sync",
                "pass",
                f"{len(md_files)} agentes .md sincronizados con .codex/agents/*.toml",
            )

# 11. project.codex_toml
if not os.path.isdir(codex_agents_dir):
    add_check("project.codex_toml", "fail", "Directorio .codex/agents faltante")
elif tomllib is None:
    add_check(
        "project.codex_toml",
        "fail",
        "tomllib no disponible para validar .codex/agents/*.toml",
    )
else:
    toml_files = [
        f for f in sorted(os.listdir(codex_agents_dir)) if f.endswith(".toml")
    ]
    if not toml_files:
        add_check("project.codex_toml", "fail", "No hay archivos .toml en .codex/agents")
    else:
        toml_issues = []
        for fname in toml_files:
            tpath = os.path.join(codex_agents_dir, fname)
            if not os.path.isfile(tpath):
                toml_issues.append(f"{fname} (no legible/enlace roto)")
                continue
            try:
                with open(tpath, "rb") as f:
                    data = tomllib.load(f)
            except Exception as exc:
                toml_issues.append(f"{fname} (TOML inválido: {exc})")
                continue
            name_val = data.get("name")
            desc_val = data.get("description")
            instr_val = data.get("developer_instructions")
            missing_keys = []
            if not isinstance(name_val, str) or not name_val.strip():
                missing_keys.append("name")
            if not isinstance(desc_val, str):
                missing_keys.append("description")
            if not isinstance(instr_val, str) or not instr_val.strip():
                missing_keys.append("developer_instructions")
            if missing_keys:
                toml_issues.append(
                    f"{fname} (claves inválidas/faltantes: {', '.join(missing_keys)})"
                )
        if toml_issues:
            add_check("project.codex_toml", "fail", "; ".join(toml_issues))
        else:
            add_check(
                "project.codex_toml",
                "pass",
                f"{len(toml_files)} archivos .toml válidos en .codex/agents",
            )

# 12. project.orchestration (conditional)
orch_dir = os.path.join(target, "orchestration")
if os.path.exists(orch_dir) or os.path.islink(orch_dir):
    req_orch_files = ("CONTRACT.md", "BOARD.md", "agent-prompt.template.md")
    if not os.path.isdir(orch_dir):
        add_check(
            "project.orchestration",
            "fail",
            "orchestration existe pero no es un directorio válido",
        )
    else:
        missing_orch = [
            f for f in req_orch_files if not os.path.isfile(os.path.join(orch_dir, f))
        ]
        if missing_orch:
            add_check(
                "project.orchestration",
                "fail",
                "Archivos faltantes o rotos en orchestration/: " + ", ".join(missing_orch),
            )
        else:
            add_check(
                "project.orchestration",
                "pass",
                "orchestration/ válido (CONTRACT.md, BOARD.md, agent-prompt.template.md)",
            )

# 13. project.playwright_mcp (advisory)
pw_configs = sorted(glob.glob(os.path.join(glob.escape(target), "playwright.config.*")))
if not pw_configs:
    add_check("project.playwright_mcp", "pass", "No se detectó configuración de Playwright")
elif isinstance(mcp_servers, dict) and "playwright-test" in mcp_servers:
    add_check(
        "project.playwright_mcp",
        "pass",
        "Playwright detectado y servidor MCP playwright-test configurado",
    )
else:
    add_check(
        "project.playwright_mcp",
        "warn",
        "Se detectó playwright.config.* pero falta 'playwright-test' en .mcp.json",
    )

# 14. tools.optional (advisory)
optional_tools = [
    "node",
    "openspec",
    "codebase-memory-mcp",
    "graphify",
    "semgrep",
    "trivy",
    "gitleaks",
]
missing_tools = [t for t in optional_tools if shutil.which(t) is None]
if not missing_tools:
    add_check("tools.optional", "pass", "Todas las herramientas opcionales disponibles")
else:
    add_check(
        "tools.optional",
        "warn",
        "Herramientas opcionales no encontradas en PATH: " + ", ".join(missing_tools),
    )

summary = {
    "pass": sum(1 for c in checks if c["status"] == "pass"),
    "warn": sum(1 for c in checks if c["status"] == "warn"),
    "fail": sum(1 for c in checks if c["status"] == "fail"),
}
ok = summary["fail"] == 0

report = {
    "target": target,
    "coreHome": core_home,
    "ok": ok,
    "summary": summary,
    "checks": checks,
}

if json_mode:
    print(json.dumps(report, ensure_ascii=False, indent=2))
else:
    print(">> ai-doctor — Diagnóstico de ai-dev-core")
    print(f"   Proyecto: {target}")
    print(f"   Core:     {core_home}")
    print("")
    for c in checks:
        tag = c["status"].upper()
        print(f"  [{tag}] {c['id']} — {c['message']}")
    print("")
    status_label = "OK" if ok else "FAIL"
    print(
        f">> Resumen: {summary['pass']} pass, {summary['warn']} warn, {summary['fail']} fail ({status_label})"
    )

sys.exit(0 if ok else 1)
PY
