# Contrato Compartido del Sistema

> Fuente única de verdad para puertos, variables de entorno, autenticación y reglas de integración entre módulos/repos.

## 1. Servicios y Puertos

| Servicio | Puerto | Healthcheck | Notas |
|---|---|---|---|
| `frontend` | `3000` | `/` | |
| `backend` | `8000` | `/health` | |

## 2. Variables de Entorno Comunes

- `APP_ENV=local`
- `DATABASE_URL=`

## 3. Convenciones de Git y Changes

- Nomenclatura de ramas:
  - `feature/<change-name>` — nuevas funcionalidades
  - `fixes/<change-name>` — corrección de errores
  - `docs/<change-name>` — documentación
  - `refactor/<change-name>` — refactorizaciones sin cambio funcional
  - `chore/<change-name>` — mantenimiento, dependencias o tooling
  - `hotfix/<change-name>` — correcciones urgentes en producción
- Flujo: `openspec propose` -> implementación -> verificación -> PR -> `openspec archive`
