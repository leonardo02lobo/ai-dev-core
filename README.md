# ai-dev-core

[![CI](https://github.com/leonardo02lobo/ai-dev-core/actions/workflows/ci.yml/badge.svg)](https://github.com/leonardo02lobo/ai-dev-core/actions/workflows/ci.yml)

Repositorio genérico para incrustar todo tu ecosistema de desarrollo asistido por IA (**OpenSpec**, **Graphify**, **codebase-memory-mcp**, **Cyber-Neo / Semgrep / Trivy / Gitleaks**, **Playwright MCP**, **skills de arquitectura con Mermaid**, **agentes por rol** y **orquestación multi-repo**) dentro de Docker y una única fuente de verdad reutilizable.

El objetivo es que en cada proyecto nuevo **solo tengas que instalar o elegir el lenguaje de programación** y arrancar con `/opsx:explore`, sin volver a copiar `.claude/`, `.agents/`, `.codex/`, skills ni herramientas de análisis.

## Estructura

```text
ai-dev-core/
├── .github/
│   └── workflows/
│       └── ci.yml              # CI: lint estático, tests y build/smoke de Docker
├── .hadolint.yaml              # Reglas de linting para Dockerfiles
├── bin/
│   └── ai-dev-core.js          # CLI instalable vía npm/npx desde GitHub
├── package.json                # Paquete @leonardo02lobo/ai-dev-core
├── docker/
│   ├── Dockerfile.ai-core      # Imagen base agnóstica al lenguaje con todo el stack IA
│   ├── Dockerfile.python       # Ejemplo: ai-core + Python/uv/ruff/pytest/mypy
│   ├── Dockerfile.node         # Ejemplo: ai-core + Node/pnpm/TypeScript
│   ├── Dockerfile.java         # Ejemplo: ai-core + JDK 17/Maven
│   └── docker-compose.base.yml # Compose genérico para montar cualquier repo en /workspace
├── core/
│   ├── skills/                 # Skills consolidados por categoría (24 skills)
│   │   ├── architecture/       # architecture-planning (Mermaid + diseño)
│   │   ├── workflow/           # openspec-*, commands/opsx/, multi-agent-orchestration
│   │   ├── intelligence/       # graphify, codebase-memory
│   │   ├── security/           # cyber-neo, security-audit-planning
│   │   ├── frontend/           # frontend-architecture, frontend-design, production-ui-rules, web-quality-audit, a11y, seo, etc.
│   │   ├── backend/            # backend-architecture, backend-patterns
│   │   └── qa/                 # qa-e2e-planning
│   ├── agents/                 # Agentes genéricos (.md y compilables a .toml)
│   ├── hooks/                  # Hooks portables (cbm-*)
│   ├── mcp/                    # Configuraciones MCP (mcp.base.json, mcp.e2e.json)
│   └── orchestration/          # Plantillas multi-repo (CONTRACT, BOARD, agent-prompt)
├── templates/
│   ├── CLAUDE.template.md      # Plantilla corta de proyecto
│   ├── AGENTS.template.md      # Plantilla estándar AGENTS.md
│   └── devcontainer.json       # Soporte opcional para VS Code / Cursor Dev Containers
├── scripts/
│   ├── ai-doctor.sh            # Diagnóstico del entorno local o proyecto inicializado
│   ├── ai-init.sh              # Inicializa cualquier proyecto desde core/
│   ├── ai-sync.sh              # Sincroniza/compila agentes .md -> .toml (Codex)
│   ├── bootstrap.sh            # Convierte un clone en un proyecto nuevo (--fresh-git)
│   └── lint.sh                 # Validación estática local y en CI
└── tests/                      # Tests automatizados de CLI, init, bootstrap, sync, doctor y static-validation
```

## Uso rápido desde GitHub

### Opción A: Como paquete CLI en cualquier proyecto nuevo o existente

Instálalo una vez desde GitHub (o ejecútalo directo con `npx`):

```bash
npm install -g git+https://github.com/leonardo02lobo/ai-dev-core.git
```

Luego, en cualquier carpeta nueva:

```bash
mkdir mi-app && cd mi-app
npm init -y && npm install astro        # o uv init / python3 -m venv .venv
ai-dev-core init                        # monta todos los skills/agentes y la IA decide según tu stack
```

### Opción B: Clonar como Starter y empezar a desarrollar ahí mismo

```bash
git clone https://github.com/leonardo02lobo/ai-dev-core.git mi-app
cd mi-app
./scripts/bootstrap.sh --fresh-git
npm install astro
```

Después abre tu agente de IA y arranca directamente con `/opsx:explore` (la IA detectará el stack y elegirá los skills y arquitectura adecuados; los flags `--profile` y `--lang` son opcionales).

## Workflow del sistema

```mermaid
flowchart TD
    A["1. ai-dev-core init / bootstrap.sh<br/>Monta skills, agentes, hooks, MCP y .toml"] --> B["2. Descubrimiento<br/>codebase-memory-mcp + graphify"]
    B --> C["3. Propuesta y Arquitectura (/opsx:propose)<br/>openspec/changes/ + Mermaid + design.md"]
    C --> D["4. Implementación (/opsx:apply)<br/>backend-architecture / frontend-architecture"]
    D --> E["5. QA y Seguridad<br/>qa-e2e-planning + /cyber-neo (semgrep, trivy, gitleaks)"]
    E -->|Hallazgos| D
    E -->|Todo en verde| F["6. PR + Merge + /opsx:archive<br/>Actualiza openspec/specs/"]
```

## Tests, Diagnóstico y CI

El repositorio incluye validación automatizada sin dependencias npm externas (usa `node --test`, `bash -n`, `python3` y herramientas estándar):

```bash
npm test              # Tests unitarios y de integración (init, bootstrap, sync, doctor) en directorios temporales
npm run lint          # Análisis estático (bash -n, node --check, sintaxis Python, JSON, frontmatter + shellcheck/hadolint si están instalados)
npm run check         # Ejecuta lint + test
ai-dev-core doctor    # Verifica el estado del entorno local o de un proyecto inicializado
```

### Integración Continua (GitHub Actions)

Cada `push` y `pull_request` hacia `main` / `master` ejecuta [`.github/workflows/ci.yml`](.github/workflows/ci.yml) con tres jobs:

1. **`static-checks`**: `npm run lint`, `shellcheck` en modo estricto (`-S style`), `hadolint` sobre los Dockerfiles y validación de `docker/docker-compose.base.yml`.
2. **`test`**: ejecuta `npm test` en matriz Node 20 y Node 22 (con Python 3.12 para validar los `.toml` generados por `ai-sync.sh`).
3. **`docker-build`**: construye `docker/Dockerfile.ai-core` con caché Buildx y ejecuta un smoke test dentro del contenedor verificando `codebase-memory-mcp`, `gitleaks`, `trivy`, `openspec`, `semgrep`, `graphify` y `ai-init`.

## Convenciones de Git

- Prohibido hacer commit o push directo a `main` / `master`.
- Toda rama de trabajo debe usar prefijo según el tipo de cambio:
  - `feature/<nombre>` — nuevas funcionalidades
  - `fixes/<nombre>` — corrección de errores
  - `docs/<nombre>` — documentación
  - `refactor/<nombre>` — refactorización sin cambio funcional
  - `chore/<nombre>` — mantenimiento, dependencias o tooling
  - `hotfix/<nombre>` — parche urgente en producción

## Uso con Docker

### Construir la imagen base de IA

```bash
docker build -f docker/Dockerfile.ai-core -t ai-dev-core:latest .
```

### Extender en cualquier proyecto (solo agregas el lenguaje)

En el `Dockerfile` de tu proyecto (o usando `docker/Dockerfile.python`, `docker/Dockerfile.node`, `docker/Dockerfile.java`):

```dockerfile
FROM ai-dev-core:latest
# Aquí instalas únicamente el lenguaje de tu proyecto (ej. Python, Node, Java, Go, Rust)
```

O levantar el entorno IA sobre cualquier repositorio existente:

```bash
PROJECT_DIR=/ruta/a/tu/proyecto docker compose -f docker/docker-compose.base.yml run --rm ai
```

## Perfiles opcionales (`ai-init`)

Si ejecutas `ai-init` (o `ai-dev-core init`) **sin flags**, se cargan todos los skills y agentes por defecto para que la IA decida según el stack. Si prefieres un subconjunto mínimo, puedes pasar `--profile`:

- `web`: skills de diseño/calidad web (`frontend-architecture`, `frontend-design`, `production-ui-rules`, `web-quality-audit`, `accessibility`, `seo`, `performance`, `core-web-vitals`, `best-practices`) y `frontend-dev`.
- `backend`: `backend-architecture`, `backend-patterns` y `backend-dev`.
- `e2e`: `qa-e2e-planning`, `qa-e2e` y `mcp.e2e.json` (Playwright MCP).
- `security`: `security-auditor` (además de `cyber-neo` y `security-audit-planning` incluidos en la base).
- `multi-repo`: `multi-agent-orchestration` y carpeta `orchestration/` (`CONTRACT.md`, `BOARD.md`, `agent-prompt.template.md`).
