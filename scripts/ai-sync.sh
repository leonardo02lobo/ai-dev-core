#!/usr/bin/env bash
set -euo pipefail

# ai-sync.sh — Convierte agentes Markdown (.md) a formato TOML (.toml) para Codex
# Evita mantener dos definiciones manuales por agente.
# Uso: ai-sync [dir_origen] [dir_destino]

case "${1:-}" in
  -h|--help)
    echo "Uso: ai-sync [dir_origen] [dir_destino]"
    exit 0
    ;;
esac

SRC_DIR="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/core/agents}"
DST_DIR="${2:-$SRC_DIR}"

if [[ ! -d "$SRC_DIR" ]]; then
  echo "!! Directorio origen no existe: $SRC_DIR" >&2
  exit 1
fi

mkdir -p "$DST_DIR"

python3 -B - "$SRC_DIR" "$DST_DIR" << 'PY'
import os
import re
import sys


def unquote(val: str) -> str:
    val = val.strip()
    if len(val) >= 2 and val[0] == val[-1] and val[0] in ('"', "'"):
        return val[1:-1]
    return val


def escape_basic(s: str) -> str:
    return s.replace("\\", "\\\\").replace('"', '\\"')


def escape_multiline(s: str) -> str:
    return s.replace("\\", "\\\\").replace('"""', '\\"\\"\\"')


src_dir, dst_dir = sys.argv[1], sys.argv[2]
for fname in sorted(os.listdir(src_dir)):
    if not fname.endswith(".md"):
        continue
    path = os.path.join(src_dir, fname)
    if not os.path.isfile(path):
        continue
    with open(path, "r", encoding="utf-8") as f:
        text = f.read()

    name = fname[:-3]
    desc = ""
    body = text
    m = re.match(r"^---\s*\n(.*?)\n---\s*\n(.*)$", text, re.S)
    if m:
        fm, body = m.group(1), m.group(2)
        for line in fm.splitlines():
            if line.startswith("name:"):
                name = unquote(line.split(":", 1)[1])
            elif line.startswith("description:"):
                desc = unquote(line.split(":", 1)[1])

    if not re.fullmatch(r"[A-Za-z0-9._-]+", name) or name in (".", "..") or ".." in name:
        print(
            f"!! Nombre de agente inválido en {fname}: {name!r} (permitido: ^[A-Za-z0-9._-]+$ sin '..')",
            file=sys.stderr,
        )
        sys.exit(1)

    toml_name = name.replace("-", "_") + ".toml"
    out_path = os.path.join(dst_dir, toml_name)
    escaped_name = escape_basic(name)
    escaped_desc = escape_basic(desc)
    escaped_body = escape_multiline(body.strip())
    content = (
        f'name = "{escaped_name}"\n'
        f'description = "{escaped_desc}"\n'
        f'developer_instructions = """\n{escaped_body}\n"""\n'
    )
    with open(out_path, "w", encoding="utf-8") as out:
        out.write(content)
print(f"Synced agents from {src_dir} -> {dst_dir}")
PY
