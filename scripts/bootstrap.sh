#!/usr/bin/env bash
set -euo pipefail

# bootstrap.sh — Convierte un clone de ai-dev-core en un proyecto nuevo listo para instalar su lenguaje/framework
# Uso: ./scripts/bootstrap.sh [--lang node|python|java] [--profile web|backend|e2e|security|multi-repo] [--fresh-git]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CORE_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
TARGET_LANG=""
FRESH_GIT=false
INIT_ARGS=("--copy")

while [[ $# -gt 0 ]]; do
  case "$1" in
    --lang)
      if [[ $# -lt 2 || -z "$2" || "$2" == -* ]]; then
        echo "!! Falta valor para --lang (disponibles: node, python, java)" >&2
        exit 1
      fi
      TARGET_LANG="$2"
      shift 2
      ;;
    --fresh-git)
      FRESH_GIT=true
      shift
      ;;
    --profile)
      if [[ $# -lt 2 || -z "$2" || "$2" == -* ]]; then
        echo "!! Falta valor para --profile (válidos: web, backend, e2e, security, multi-repo)" >&2
        exit 1
      fi
      INIT_ARGS+=("--profile" "$2")
      shift 2
      ;;
    --copy|--dry-run)
      INIT_ARGS+=("$1")
      shift
      ;;
    -h|--help)
      echo "Uso: ./scripts/bootstrap.sh [--lang node|python|java] [--profile web|backend|e2e|security|multi-repo] [--fresh-git]"
      exit 0
      ;;
    -*)
      echo "!! Opción desconocida: $1" >&2
      exit 1
      ;;
    *)
      INIT_ARGS+=("$1")
      shift
      ;;
  esac
done

echo ">> Preparando proyecto en: $(pwd)"

# 1. Instalar Dockerfile del lenguaje elegido si se indicó --lang
if [[ -n "$TARGET_LANG" ]]; then
  DOCKERFILE_SRC="$CORE_ROOT/docker/Dockerfile.$TARGET_LANG"
  if [[ -f "$DOCKERFILE_SRC" ]]; then
    cp "$DOCKERFILE_SRC" "$CORE_ROOT/Dockerfile"
    echo ">> Dockerfile configurado para lenguaje: $TARGET_LANG"
  else
    echo "!! No existe docker/Dockerfile.$TARGET_LANG (disponibles: node, python, java)" >&2
    exit 1
  fi
fi

# 2. Inicializar artefactos de IA en la raíz del proyecto
bash "$CORE_ROOT/scripts/ai-init.sh" "$CORE_ROOT" "${INIT_ARGS[@]}"

# 3. Reiniciar historial Git si se pidió --fresh-git (ideal al clonar como starter)
if [[ "$FRESH_GIT" == true ]]; then
  rm -rf "$CORE_ROOT/.git"
  git -C "$CORE_ROOT" init -q
  git -C "$CORE_ROOT" checkout -b main 2>/dev/null || true
  echo ">> Historial Git reiniciado (rama inicial: main). Recuerda trabajar tus cambios en ramas feature/, fixes/, docs/."
fi

echo ">> Listo. Ya puedes instalar tu stack (ej: 'npm install astro', 'uv init', 'pip install ...') y usar /opsx:explore."
