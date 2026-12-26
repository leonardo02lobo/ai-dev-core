#!/usr/bin/env bash
set -euo pipefail

# ai-sync.sh — Convierte agentes Markdown (.md) a formato TOML (.toml) para Codex
# Evita mantener dos definiciones manuales por agente.

SRC_DIR="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/core/agents}"
DST_DIR="${2:-$SRC_DIR}"

mkdir -p "$DST_DIR"

python3 - "$SRC_DIR" "$DST_DIR" << 'PY'
import os, re, sys

src_dir, dst_dir = sys.argv[1], sys.argv[2]
for fname in sorted(os.listdir(src_dir)):
    if not fname.endswith(".md"):
        continue
    path = os.path.join(src_dir, fname)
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
                name = line.split(":", 1)[1].strip().strip('"').strip("'")
            elif line.startswith("description:"):
                desc = line.split(":", 1)[1].strip().strip('"').strip("'")

    toml_name = name.replace("-", "_") + ".toml"
    out_path = os.path.join(dst_dir, toml_name)
    escaped_body = body.strip().replace('"""', '\\"\\"\\"')
    escaped_desc = desc.replace('"', '\\"')
    content = (
        f'name = "{name}"\n'
        f'description = "{escaped_desc}"\n'
        f'developer_instructions = """\n{escaped_body}\n"""\n'
    )
    with open(out_path, "w", encoding="utf-8") as out:
        out.write(content)
print(f"Synced agents from {src_dir} -> {dst_dir}")
PY
