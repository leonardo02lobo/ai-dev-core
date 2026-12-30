#!/usr/bin/env bash
set -euo pipefail

# ai-init.sh — Inicializa cualquier proyecto enlazando el núcleo de ai-dev-core
# Uso: ai-init.sh [ruta_proyecto] [--profile web|backend|e2e|security|multi-repo] [--copy] [--dry-run]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CORE_ROOT="${AI_DEV_CORE_HOME:-$(cd "${SCRIPT_DIR}/.." && pwd)}"
TARGET_DIR="."
USE_COPY=false
DRY_RUN=false
PROFILES=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile)
      if [[ $# -lt 2 || -z "$2" || "$2" == -* ]]; then
        echo "!! Falta valor para --profile (válidos: web, backend, e2e, security, multi-repo)" >&2
        exit 1
      fi
      PROFILES+=("$2")
      shift 2
      ;;
    --copy)
      USE_COPY=true
      shift
      ;;
    --dry-run)
      DRY_RUN=true
      shift
      ;;
    -h|--help)
      echo "Uso: ai-init [ruta_proyecto] [--profile web|backend|e2e|security|multi-repo] [--copy] [--dry-run]"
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

if [[ ! -d "$TARGET_DIR" ]]; then
  echo "!! Directorio destino no existe: $TARGET_DIR" >&2
  exit 1
fi

if [[ ${#PROFILES[@]} -gt 0 ]]; then
  for profile in "${PROFILES[@]}"; do
    case "$profile" in
      web|backend|e2e|security|multi-repo) ;;
      *)
        echo "!! Perfil desconocido: $profile (válidos: web, backend, e2e, security, multi-repo)" >&2
        exit 1
        ;;
    esac
  done
fi

TARGET_DIR="$(cd "$TARGET_DIR" && pwd)"
PROJECT_NAME="$(basename "$TARGET_DIR")"

MCP_SRC="$CORE_ROOT/core/mcp/mcp.base.json"
DEFAULT_MODE=false

# Si no se especifican perfiles, activar todos los skills y agentes para que la IA decida según el stack
if [[ ${#PROFILES[@]} -eq 0 ]]; then
  DEFAULT_MODE=true
  PROFILES=("web" "backend" "security")
  if compgen -G "$TARGET_DIR/playwright.config.*" >/dev/null; then
    MCP_SRC="$CORE_ROOT/core/mcp/mcp.e2e.json"
  fi
else
  for profile in "${PROFILES[@]}"; do
    if [[ "$profile" == "e2e" ]]; then
      MCP_SRC="$CORE_ROOT/core/mcp/mcp.e2e.json"
    fi
  done
fi

if [[ "$DRY_RUN" == true ]]; then
  MODE="symlink"
  if [[ "$USE_COPY" == true ]]; then
    MODE="copy"
  fi
  echo "[dry-run] Directorio destino: $TARGET_DIR"
  echo "[dry-run] Modo: $MODE"
  if [[ "$DEFAULT_MODE" == true ]]; then
    echo "[dry-run] Perfiles: base ${PROFILES[*]} (todos los skills y agentes; sin orchestration/)"
  else
    echo "[dry-run] Perfiles: base ${PROFILES[*]}"
  fi
  echo "[dry-run] MCP config: $(basename "$MCP_SRC") -> $TARGET_DIR/.mcp.json"
  echo "[dry-run] Skills: base + perfiles -> $TARGET_DIR/.claude/skills y $TARGET_DIR/.agents/skills"
  echo "[dry-run] Comandos y hooks: -> $TARGET_DIR/.claude/commands y $TARGET_DIR/.claude/hooks"
  echo "[dry-run] Agentes: base + perfiles -> $TARGET_DIR/.claude/agents (y sync a $TARGET_DIR/.codex/agents)"
  for profile in "${PROFILES[@]}"; do
    if [[ "$profile" == "multi-repo" ]]; then
      echo "[dry-run] Orchestration: -> $TARGET_DIR/orchestration/"
    fi
  done
  echo "[dry-run] Plantillas: CLAUDE.md (proyecto: $PROJECT_NAME) y AGENTS.md (si no existen)"
  echo "[dry-run] Estructura OpenSpec: $TARGET_DIR/openspec/{specs,changes} (si no existe)"
  exit 0
fi

link_or_copy() {
  local src="$1"
  local dst="$2"
  [[ -e "$src" ]] || return 0
  mkdir -p "$(dirname "$dst")"
  if [[ "$USE_COPY" == true ]]; then
    rm -rf "$dst"
    cp -r "$src" "$dst"
  else
    if [[ -d "$dst" && ! -L "$dst" ]]; then
      rm -rf "$dst"
    fi
    ln -sfn "$src" "$dst"
  fi
}

echo ">> Inicializando ai-dev-core en: $TARGET_DIR"
mkdir -p "$TARGET_DIR/.claude/skills" "$TARGET_DIR/.claude/agents" "$TARGET_DIR/.agents/skills" "$TARGET_DIR/.codex/agents"

# 1. Base universal (workflow + architecture + intelligence + security + hooks + mcp)
for skill in "$CORE_ROOT"/core/skills/workflow/openspec-* "$CORE_ROOT"/core/skills/architecture/* "$CORE_ROOT"/core/skills/intelligence/* "$CORE_ROOT"/core/skills/security/*; do
  [[ -d "$skill" ]] || continue
  name="$(basename "$skill")"
  link_or_copy "$skill" "$TARGET_DIR/.claude/skills/$name"
  link_or_copy "$skill" "$TARGET_DIR/.agents/skills/$name"
done

link_or_copy "$CORE_ROOT/core/skills/workflow/commands" "$TARGET_DIR/.claude/commands"
link_or_copy "$CORE_ROOT/core/hooks" "$TARGET_DIR/.claude/hooks"
link_or_copy "$CORE_ROOT/core/agents/orchestrator.md" "$TARGET_DIR/.claude/agents/orchestrator.md"
link_or_copy "$CORE_ROOT/core/agents/architect.md" "$TARGET_DIR/.claude/agents/architect.md"

if [[ "$DEFAULT_MODE" == true ]]; then
  link_or_copy "$CORE_ROOT/core/skills/qa/qa-e2e-planning" "$TARGET_DIR/.claude/skills/qa-e2e-planning"
  link_or_copy "$CORE_ROOT/core/skills/qa/qa-e2e-planning" "$TARGET_DIR/.agents/skills/qa-e2e-planning"
  link_or_copy "$CORE_ROOT/core/agents/qa-e2e.md" "$TARGET_DIR/.claude/agents/qa-e2e.md"
  link_or_copy "$CORE_ROOT/core/skills/workflow/multi-agent-orchestration" "$TARGET_DIR/.claude/skills/multi-agent-orchestration"
  link_or_copy "$CORE_ROOT/core/skills/workflow/multi-agent-orchestration" "$TARGET_DIR/.agents/skills/multi-agent-orchestration"
fi

# 2. Perfiles (por defecto todos, o los elegidos explícitamente)
for profile in "${PROFILES[@]}"; do
  case "$profile" in
    web)
      for skill in "$CORE_ROOT"/core/skills/frontend/*; do
        [[ -d "$skill" ]] || continue
        name="$(basename "$skill")"
        link_or_copy "$skill" "$TARGET_DIR/.claude/skills/$name"
        link_or_copy "$skill" "$TARGET_DIR/.agents/skills/$name"
      done
      link_or_copy "$CORE_ROOT/core/agents/frontend-dev.md" "$TARGET_DIR/.claude/agents/frontend-dev.md"
      ;;
    backend)
      for skill in "$CORE_ROOT"/core/skills/backend/*; do
        [[ -d "$skill" ]] || continue
        name="$(basename "$skill")"
        link_or_copy "$skill" "$TARGET_DIR/.claude/skills/$name"
        link_or_copy "$skill" "$TARGET_DIR/.agents/skills/$name"
      done
      link_or_copy "$CORE_ROOT/core/agents/backend-dev.md" "$TARGET_DIR/.claude/agents/backend-dev.md"
      ;;
    e2e)
      for skill in "$CORE_ROOT"/core/skills/qa/*; do
        [[ -d "$skill" ]] || continue
        name="$(basename "$skill")"
        link_or_copy "$skill" "$TARGET_DIR/.claude/skills/$name"
        link_or_copy "$skill" "$TARGET_DIR/.agents/skills/$name"
      done
      link_or_copy "$CORE_ROOT/core/agents/qa-e2e.md" "$TARGET_DIR/.claude/agents/qa-e2e.md"
      ;;
    security)
      link_or_copy "$CORE_ROOT/core/agents/security-auditor.md" "$TARGET_DIR/.claude/agents/security-auditor.md"
      ;;
    multi-repo)
      link_or_copy "$CORE_ROOT/core/skills/workflow/multi-agent-orchestration" "$TARGET_DIR/.claude/skills/multi-agent-orchestration"
      link_or_copy "$CORE_ROOT/core/skills/workflow/multi-agent-orchestration" "$TARGET_DIR/.agents/skills/multi-agent-orchestration"
      mkdir -p "$TARGET_DIR/orchestration"
      [[ -f "$TARGET_DIR/orchestration/CONTRACT.md" ]] || cp "$CORE_ROOT/core/orchestration/CONTRACT.template.md" "$TARGET_DIR/orchestration/CONTRACT.md"
      [[ -f "$TARGET_DIR/orchestration/BOARD.md" ]] || cp "$CORE_ROOT/core/orchestration/BOARD.template.md" "$TARGET_DIR/orchestration/BOARD.md"
      link_or_copy "$CORE_ROOT/core/orchestration/agent-prompt.template.md" "$TARGET_DIR/orchestration/agent-prompt.template.md"
      ;;
  esac
done

link_or_copy "$MCP_SRC" "$TARGET_DIR/.mcp.json"

# 3. Plantillas de documentación si no existen
if [[ ! -f "$TARGET_DIR/CLAUDE.md" ]]; then
  python3 -B - "$CORE_ROOT/templates/CLAUDE.template.md" "$TARGET_DIR/CLAUDE.md" "$PROJECT_NAME" << 'PY'
import sys

src, dst, project_name = sys.argv[1], sys.argv[2], sys.argv[3]
with open(src, "r", encoding="utf-8") as f:
    content = f.read()
with open(dst, "w", encoding="utf-8") as f:
    f.write(content.replace("{{PROJECT_NAME}}", project_name))
PY
fi
if [[ ! -f "$TARGET_DIR/AGENTS.md" ]]; then
  cp "$CORE_ROOT/templates/AGENTS.template.md" "$TARGET_DIR/AGENTS.md"
fi

# 4. Sincronizar agentes .md -> .toml para Codex
"$SCRIPT_DIR/ai-sync.sh" "$TARGET_DIR/.claude/agents" "$TARGET_DIR/.codex/agents"

# 5. Inicializar estructura openspec/ si no existe
if [[ ! -d "$TARGET_DIR/openspec" ]]; then
  mkdir -p "$TARGET_DIR/openspec/specs" "$TARGET_DIR/openspec/changes"
fi

echo ">> Listo. Perfiles aplicados: base ${PROFILES[*]:-}"
