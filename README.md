# ai-dev-core

Repositorio genérico para incrustar todo tu ecosistema de desarrollo asistido por IA (OpenSpec, Graphify, codebase-memory-mcp, Cyber-Neo/SAST/SCA, Playwright MCP, agentes por rol y orquestación multi-repo) dentro de Docker y una única fuente de verdad reutilizable.

El objetivo es que en cada proyecto nuevo **solo tengas que instalar o elegir el lenguaje de programación** y ejecutar `ai-init`, sin volver a copiar `.claude/`, `.agents/`, `.codex/`, skills ni herramientas de análisis.

## Estructura

```text
ai-dev-core/
├── docker/
│   ├── Dockerfile.ai-core      # Imagen base agnóstica al lenguaje con todo el stack IA
│   ├── Dockerfile.python       # Ejemplo: ai-core + Python/uv/pytest/ruff
│   ├── Dockerfile.node         # Ejemplo: ai-core + Node/pnpm
│   ├── Dockerfile.java         # Ejemplo: ai-core + JDK 17/Maven
│   └── docker-compose.base.yml # Compose genérico para montar cualquier repo en /workspace
├── core/
│   ├── skills/                 # Skills consolidados por categoría
│   │   ├── architecture/       # architecture-planning (Mermaid + diseño)
│   │   ├── workflow/           # openspec-*, opsx/, multi-agent-orchestration
│   │   ├── intelligence/       # graphify, codebase-memory
│   │   ├── security/           # cyber-neo, security-audit-planning
│   │   ├── frontend/           # frontend-architecture, frontend-design, web-quality-audit
│   │   ├── backend/            # backend-architecture, backend-patterns
│   │   └── qa/                 # qa-e2e-planning
│   ├── agents/                 # Agentes genéricos parametrizados (.md y compilables a .toml)
│   ├── hooks/                  # Hooks portables (cbm-*)
│   ├── mcp/                    # Configuraciones MCP base (codebase-memory, playwright)
│   └── orchestration/          # Plantillas de coordinación multi-repo (CONTRACT, BOARD, scripts)
├── templates/
│   ├── CLAUDE.template.md      # Plantilla corta de proyecto
│   ├── AGENTS.template.md      # Plantilla estándar AGENTS.md
│   └── devcontainer.json       # Soporte opcional para VS Code / Cursor Dev Containers
└── scripts/
    ├── ai-init.sh              # Inicializa cualquier proyecto desde core/
    └── ai-sync.sh              # Sincroniza/compila agentes .md -> .toml (Codex)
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

### Construir la imagen base de Docker (opcional)

```bash
docker build -f docker/Dockerfile.ai-core -t ai-dev-core:latest .
```

### 2. Usar en cualquier proyecto (solo agregas el lenguaje)

En el `Dockerfile` de tu proyecto (o usando `docker/Dockerfile.python`, `Dockerfile.node`, `Dockerfile.java`):

```dockerfile
FROM ai-dev-core:latest
# Aquí instalas únicamente el lenguaje de tu proyecto (ej. Python, Node, Java, Go, Rust)
```

O levantar el entorno IA sobre cualquier repositorio existente:

```bash
PROJECT_DIR=/ruta/a/tu/proyecto docker compose -f docker/docker-compose.base.yml run --rm ai
```

### 3. Inicializar un proyecto con perfiles (`ai-init`)

Dentro del contenedor (o en el host enlazando `scripts/ai-init.sh`):

```bash
# Base universal (openspec + graphify + codebase-memory + cyber-neo + hooks + CLAUDE.md/AGENTS.md)
ai-init /ruta/a/tu/proyecto

# Con perfiles adicionales según el tipo de proyecto:
ai-init /ruta/a/tu/proyecto --profile web --profile e2e
ai-init /ruta/a/tu/proyecto --profile backend --profile multi-repo
```

Perfiles disponibles:
- `base` (siempre activo): `openspec`, `graphify`, `codebase-memory`, `cyber-neo`, hooks `cbm-*`, `mcp.base.json`.
- `web`: skills de diseño/calidad web y agente `frontend-dev`.
- `backend`: patrones backend y agente `backend-dev`.
- `e2e`: Playwright MCP y agentes `qa-e2e` / `playwright-*`.
- `security`: agente `security-auditor`.
- `multi-repo`: `orchestration/` (`CONTRACT.md`, `BOARD.md`, scripts de changes).
