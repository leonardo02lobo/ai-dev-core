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

- Rama por change: `<user>/<change-name>`
- Flujo: `openspec propose` -> implementación -> verificación -> `openspec archive`
