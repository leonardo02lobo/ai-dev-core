# AGENTS.md — Estándar de Agentes e Inteligencia de Código

## Protocolo de Descubrimiento (`codebase-memory-mcp` + `graphify`)
1. Prioriza `search_graph`, `trace_path`, `get_code_snippet`, `query_graph` y `get_architecture` sobre búsquedas textuales.
2. Si existe `graphify-out/`, consúltalo con `graphify query "..."`.
3. Usa búsqueda textual solo para strings literales, configs, Dockerfiles o scripts.

## Flujo de Trabajo (`OpenSpec`)
- Todo cambio no trivial inicia con una propuesta en `openspec/` (`/opsx:propose`).
- Sigue las tareas en `tasks.md` y verifica tests/linter antes de archivar.

## Documentación Post-Implementación (Obsidian, Graphify, README y Licencias)
- Tras cada nueva implementación o mejora, actualiza:
  1. **Obsidian:** documenta el cambio siguiendo las skills y reglas del vault (`wiki-mode`, `tag-taxonomy`, `obsidian-markdown`, `wiki-lint`, `cross-linker`).
  2. **Graphify:** actualiza el grafo si existe `graphify-out/`.
  3. **Documentación, `README.md` y Licencias:** mantén al día la documentación técnica, el `README.md` y las atribuciones/licencias aplicables.
- **Verificación obligatoria (no asumir):** si el proyecto/entorno no tiene Obsidian (MCP `obsidian` / `obsidian-cli` / vault configurado) o no tiene las skills de Obsidian instaladas, **pregunta explícitamente al usuario** si desea configurar o realizar esa documentación antes de suponer que sí o inventar rutas.

## Seguridad (`cyber-neo`)
- No expongas secretos ni credenciales en código o logs.
- Ejecuta `/cyber-neo .` (o `semgrep` / `trivy` / `gitleaks`) antes de cerrar cambios críticos.

## Convenciones de Git
- Prohibido hacer commit o push directo a `main` / `master`.
- Usa siempre ramas con prefijo según el tipo de cambio:
  - `feature/<nombre>` (nuevas funcionalidades)
  - `fixes/<nombre>` (corrección de bugs)
  - `docs/<nombre>` (documentación)
  - `refactor/<nombre>` (refactorización)
  - `chore/<nombre>` (mantenimiento, CI, dependencias)
  - `hotfix/<nombre>` (parche urgente en producción)
