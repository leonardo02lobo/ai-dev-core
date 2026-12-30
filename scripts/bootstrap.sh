#!/usr/bin/env bash
set -euo pipefail

# bootstrap.sh — Convierte un clone de ai-dev-core en un proyecto nuevo listo para instalar su lenguaje/framework
# Uso: ./scripts/bootstrap.sh [--lang node|python|java] [--profile web|backend|e2e|security|multi-repo] [--fresh-git] [--dry-run]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CORE_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
TARGET_LANG=""
FRESH_GIT=false
DRY_RUN=false
PROFILES=()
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
      PROFILES+=("$2")
      INIT_ARGS+=("--profile" "$2")
      shift 2
      ;;
    --copy)
      INIT_ARGS+=("$1")
      shift
      ;;
    --dry-run)
      DRY_RUN=true
      INIT_ARGS+=("$1")
      shift
      ;;
    -h|--help)
      echo "Uso: ./scripts/bootstrap.sh [--lang node|python|java] [--profile web|backend|e2e|security|multi-repo] [--fresh-git] [--dry-run]"
      exit 0
      ;;
    -*)
      echo "!! Opción desconocida: $1" >&2
      exit 1
      ;;
    *)
      echo "!! Argumento posicional inesperado: $1" >&2
      exit 1
      ;;
  esac
done

# Validación previa (sin mutar el sistema de archivos)
if [[ -n "$TARGET_LANG" ]]; then
  case "$TARGET_LANG" in
    node|python|java) ;;
    *)
      echo "!! Lenguaje desconocido para --lang: $TARGET_LANG (disponibles: node, python, java)" >&2
      exit 1
      ;;
  esac
  DOCKERFILE_SRC="$CORE_ROOT/docker/Dockerfile.$TARGET_LANG"
  if [[ ! -f "$DOCKERFILE_SRC" ]]; then
    echo "!! No existe docker/Dockerfile.$TARGET_LANG (disponibles: node, python, java)" >&2
    exit 1
  fi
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

echo ">> Preparando proyecto en: $CORE_ROOT"

# 1. Instalar Dockerfile del lenguaje elegido si se indicó --lang
if [[ -n "$TARGET_LANG" ]]; then
  DOCKERFILE_SRC="$CORE_ROOT/docker/Dockerfile.$TARGET_LANG"
  if [[ "$DRY_RUN" == true ]]; then
    echo "[dry-run] Dockerfile: $DOCKERFILE_SRC -> $CORE_ROOT/Dockerfile (lenguaje: $TARGET_LANG)"
  else
    cp "$DOCKERFILE_SRC" "$CORE_ROOT/Dockerfile"
    echo ">> Dockerfile configurado para lenguaje: $TARGET_LANG"
  fi
fi

# 2. Inicializar artefactos de IA en la raíz del proyecto
bash "$CORE_ROOT/scripts/ai-init.sh" "$CORE_ROOT" "${INIT_ARGS[@]}"

# 3. Reiniciar historial Git si se pidió --fresh-git (ideal al clonar como starter)
if [[ "$FRESH_GIT" == true ]]; then
  if [[ "$DRY_RUN" == true ]]; then
    echo "[dry-run] Git: reiniciaría $CORE_ROOT/.git y crearía rama inicial main"
  else
    rm -rf "$CORE_ROOT/.git"
    git -C "$CORE_ROOT" init -q
    git -C "$CORE_ROOT" checkout -b main 2>/dev/null || true
    echo ">> Historial Git reiniciado (rama inicial: main). Recuerda trabajar tus cambios en ramas feature/, fixes/, docs/."
  fi
fi

if [[ "$DRY_RUN" == true ]]; then
  echo "[dry-run] Sin cambios aplicados en $CORE_ROOT."
else
  echo ">> Listo. Ya puedes instalar tu stack (ej: 'npm install astro', 'uv init', 'pip install ...') y usar /opsx:explore."
fi
