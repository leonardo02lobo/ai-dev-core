# Análisis de Arquitectura HTML y CSS en Webs Populares

Referencia técnica derivada de la inspección del HTML, tokens CSS y estructura DOM de **Google**, **YouTube**, **Instagram** y **Facebook (Meta)**, traducida en reglas aplicables para la generación de interfaces.

---

## 1. Google (`www.google.com`)
### Qué se observa en su HTML
- **Raíz semántica y metadatos:** `<!doctype html>` y `<html itemscope="" itemtype="http://schema.org/WebPage" lang="...">`.
- **DOM compacto para primer pintado:** Carga inicial muy ligera (~132 `<div>`, `<header>`, `<form>`, `<input>`, `<button>`), priorizando velocidad de interacción sobre adornos.
- **ARIA estricto en controles:** Uso explícito de `role="navigation"`, `role="search"`, `role="combobox"`, `role="button"`, `role="menuitem"`, y `role="none"` / `role="presentation"` en contenedores puramente estructurales para no contaminar el árbol de accesibilidad.
- **Tokens Material 3 en CSS Custom Properties:**
  - `--gm3-sys-color-primary`
  - `--gm3-sys-color-on-primary`
  - `--gm3-sys-color-on-surface-variant`
  - Variantes `-rgb` para componer opacidades dinámicas.

### Regla derivada para la IA
- Usa tokens semánticos por **rol** (`surface`, `on-surface`, `primary`, `on-primary`) en lugar de nombres de color (`--blue`, `--gray`), y marca explícitamente los roles ARIA en buscadores, menús y contenedores decorativos.

---

## 2. YouTube (`www.youtube.com`)
### Qué se observa en su HTML
- **Base tipográfica matemática:** `<html style="font-size: 62.5%; font-family: Roboto, Arial, sans-serif;" lang="en" ...>`. Al fijar `62.5%` (10px sobre el default de 16px), cualquier medida en `rem` se lee directo en píxeles (`1.6rem = 16px`, `2.4rem = 24px`, `0.8rem = 8px`).
- **Estado de tema y sistema en `<html>`:** Atributos declarativos en el nodo raíz (`darker-dark-theme`, `system-icons`, `typography`, `typography-spacing`) y `dir="ltr"` en `<body>`.
- **Tokens de color sistémicos:** `--yt-sys-color-baseline--text-primary`, desacoplando los componentes del tema claro/oscuro.

### Regla derivada para la IA
- Define la escala tipográfica y de `8pt` sobre una base `rem` predecible y controla el tema (claro/oscuro/ambiental) desde atributos en `<html>` (`data-theme="dark"`), nunca duplicando clases en cada tarjeta.

---

## 3. Instagram (`www.instagram.com`) y Facebook / Meta Design System (FDS)
### Qué se observa en su HTML
- **Viewport *edge-to-edge*:** `<meta id="viewport" name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=2, viewport-fit=cover" />` para aprovechar toda la pantalla incluyendo áreas seguras móviles.
- **Tipografía de sistema sin latencia:** `<body class="... system-fonts--body">`, delegando en la fuente nativa del sistema operativo para renderizado instantáneo y familiaridad.
- **Escala sistemática de transparencias (FDS Tokens):**
  - `--fds-black`
  - `--fds-black-alpha-05`, `--fds-black-alpha-10`, `--fds-black-alpha-15`, `--fds-black-alpha-20`, `--fds-black-alpha-30`, `--fds-black-alpha-40`, `--fds-black-alpha-50`, `--fds-black-alpha-60`, `--fds-black-alpha-80`
  - `--fds-blue-05`, `--fds-blue-30`, etc.
- **App Shell mínimo:** HTML inicial mínimo que monta la estructura y precarga estilos/chunks de forma ordenada.

### Regla derivada para la IA
- Usa `viewport-fit=cover` en apps *full-bleed*, prioriza *system font stacks* cuando no haya una tipografía de marca estricta, y estandariza todas las transparencias (vidrio, scrims, bordes y hovers) en una escala `--surface-alpha-*` en `:root`.

---

## Matriz Resumen de Reglas HTML/CSS

| Principio | Referente | Implementación obligatoria |
| :--- | :--- | :--- |
| **Tokens por rol** | Google (M3) / YouTube | `--sys-color-primary`, `--sys-color-surface`, `--sys-color-on-surface` |
| **Escala alpha** | Instagram / Meta (FDS) | `--surface-alpha-05` a `--surface-alpha-80` para vidrio y overlays |
| **Base `rem` + `8pt`** | YouTube | Escala `4/8/16/24/32px` consistente en `rem` |
| **Full-bleed móvil** | Instagram | `viewport-fit=cover` + `env(safe-area-inset-*)` |
| **Semántica y ARIA** | Google | `<header>`, `<main>`, `<nav>`, `<button>` nativos + `role` explícitos |
| **Rendimiento DOM** | Google / Instagram | Árbol plano sin `<div>` redundantes y *system fonts* / `font-display: swap` |
