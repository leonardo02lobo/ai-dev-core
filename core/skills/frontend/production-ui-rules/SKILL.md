---
name: production-ui-rules
description: Reglas estrictas de diseño UI y arquitectura HTML/CSS para evitar interfaces genéricas de IA. Combina los 6 principios visuales (jerarquía, cuadrícula de 8pt, escala tipográfica, full-bleed, vidrio en capas y luz ambiental) con patrones reales de HTML, landmarks y design tokens observados en Google, YouTube, Instagram y Facebook.
---

# Production UI & HTML Architecture Rules

Aplica estas reglas de forma obligatoria cada vez que diseñes, generes o refactorices una interfaz web o móvil. Sustituye pedidos vagos (*"hazla más bonita"*) por decisiones técnicas verificables.

## Parte I — Reglas Visuales (Los 6 Principios Anti-Genérico)

### 1. Jerarquía visual estricta
- **Un dato o acción protagonista por vista:** Coloca primero y con mayor peso visual el número, estado o acción que resuelve la necesidad principal del usuario.
- **Cero ruido de relleno:** Elimina saludos genéricos (*"¡Bienvenido!"*), headers decorativos redundantes, emojis usados como iconos de tarjetas y botones inferiores duplicados cuando la acción ya está clara.
- **Prohibido el "look cliché de IA":** Evita tarjetas blancas idénticas sobre gradientes morados/azules, sombras grises genéricas repetidas y etiquetas *eyebrow* en mayúsculas sobre cada título.

### 2. Cuadrícula de 8 puntos (`8pt Grid`)
- **Espaciado sistemático:** Todo `padding`, `margin` y `gap` debe ser múltiplo de `8px` (`8, 16, 24, 32, 48, 64`). Usa `4px` o `12px` únicamente para micro-ajustes internos (entre icono y texto o dentro de badges).
- **Aire intencional:** Define un token base `--space-unit: 8px` y deriva el resto. Nunca uses valores arbitrarios como `13px`, `19px` o `27px`.

### 3. Escala tipográfica limitada (máximo 4 niveles)
- **Máximo 4 tamaños por pantalla:**
  1. **Display / KPI:** Dato principal o titular hero (ej. `3rem–5.5rem`, peso `700`).
  2. **Título / Sección:** Encabezado de bloque o tarjeta (ej. `1.25rem–1.5rem`, peso `600`).
  3. **Cuerpo / Valor:** Texto principal y valores secundarios (ej. `1rem`, peso `400–500`).
  4. **Micro / Etiqueta:** Metadatos, unidades y timestamps (ej. `0.75rem–0.875rem`, peso `400–500`).
- **Base matemática limpia:** Usa `rem` con escala consistente (o `html { font-size: 62.5%; }` cuando el proyecto use base `10px`, patrón observado en YouTube, para que `1.6rem = 16px` y `2.4rem = 24px`).

### 4. Contenido e imagen a pantalla completa (*Full-Bleed*)
- **Elimina cajas innecesarias:** Si el producto tiene un protagonista visual (fotografía, mapa, render, video, producto), llévalo de borde a borde (`100dvw` / `100dvh` o contenedor hero sin márgenes artificiales).
- **Metadatos contextuales:** Ancla badges de estado (*"A tiempo"*) o pines espaciales directamente sobre la escena en lugar de encerrarlos en listas planas aparte.
- **Viewport móvil real:** Incluye `viewport-fit=cover` y respeta `env(safe-area-inset-*)` en pantallas con notch.

### 5. Vidrio en capas (*Layered Glassmorphism*)
- **Profundidad por planos:** Haz flotar los paneles de datos sobre el fondo visual usando `backdrop-filter: blur(16px)` (con fallback sólido), fondos translúcidos y bordes sutiles de `1px`.
- **Escala sistemática de opacidad:** Define tokens alpha dedicados (`--surface-alpha-05` hasta `--surface-alpha-80`, patrón Meta/Instagram) en lugar de inventar `rgba()` distintos en cada componente.
- **Contraste obligatorio:** Garantiza contraste legible (WCAG AA: `>= 4.5:1` en texto normal, `>= 3:1` en texto grande) aplicando scrims o gradientes suaves detrás del texto cuando el fondo sea fotográfico.

### 6. Luz ambiental y atmósfera
- **Iluminación coherente:** Adapta la paleta de tarjetas, bordes y acentos a la luz de la escena (ej. escena nocturna con superficies oscuras translúcidas y acentos cálidos o de estado).
- **Un único acento funcional:** Reserva el color de acento para progreso, estado activo o acción primaria; no tiñas toda la interfaz.

---

## Parte II — Reglas de Construcción HTML y CSS (Patrones de Google, YouTube, Instagram y Facebook)

Consulta el análisis detallado en [html-patterns-big-tech.md](./references/html-patterns-big-tech.md). Al escribir HTML/JSX/CSS, cumple estas 6 reglas estructurales:

### 7. Documento raíz explícito y accesible
- Incluye siempre `<!DOCTYPE html>`, `lang` exacto (`es`, `en`, etc.), `dir="ltr"` (o `rtl`) y `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.
- Define atributos o clases de tema en `<html>` (`data-theme="dark"`), evitando flash de tema sin estilo.

### 8. HTML semántico + Landmarks ARIA reales
- Usa etiquetas nativas antes que `<div>`: `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<aside>`, `<form>`, `<button>`, `<a>`.
- En componentes complejos (buscadores, menús, combobox), aplica roles explícitos (`role="search"`, `role="navigation"`, `role="combobox"`, `role="menuitem"`) y marca wrappers puramente decorativos con `aria-hidden="true"` o `role="presentation"` (patrón Google).
- Nunca uses `<div onclick>` ni `<span role="button">` si un `<button type="button">` resuelve la interacción.

### 9. Sistema de Design Tokens en `:root`
- Nunca escribas colores hexadecimales o `rgba()` sueltos en componentes. Declara tokens semánticos en `:root` siguiendo la separación de capas de **Material 3 (Google)** y **Meta FDS (Instagram/Facebook)**:
  - **Superficies y texto:** `--sys-color-surface`, `--sys-color-on-surface`, `--sys-color-on-surface-variant`, `--sys-color-primary`, `--sys-color-on-primary`.
  - **Alphas para capas/vidrio:** `--surface-alpha-10`, `--surface-alpha-20`, `--surface-alpha-40`, `--surface-alpha-80`.
  - **Espaciado 8pt:** `--space-1` (`4px`), `--space-2` (`8px`), `--space-3` (`12px`), `--space-4` (`16px`), `--space-6` (`24px`), `--space-8` (`32px`).

### 10. DOM plano y sin *div-soup*
- Mantén el árbol HTML lo más plano posible. Cada `<div>` debe justificar su existencia como contenedor Grid/Flex o límite de componente; si dos wrappers cumplen la misma función, fusiónalos.

### 11. Tipografía y renderizado sin bloqueo
- Usa *system font stack* (`system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`, patrón Instagram/YouTube) para rendimiento instantáneo, o fuentes web con `font-display: swap` y `<link rel="preconnect">`.
- Separa claramente layout estructural (Grid/Flex) de estilos visuales (tokens de color/vidrio) para evitar colisiones de especificidad CSS.

### 12. Auto-auditoría obligatoria antes de responder
Antes de entregar cualquier vista o componente, verifica:
1. ¿El dato o acción principal domina visualmente sin ruido alrededor?
2. ¿Todos los márgenes, paddings y gaps son múltiplos de `8px` (o `4px` en micro-elementos)?
3. ¿Hay `<= 4` tamaños tipográficos en la vista?
4. ¿Las imágenes/escenas clave aprovechan el espacio *full-bleed* y las tarjetas flotantes usan tokens alpha con buen contraste?
5. ¿El HTML usa landmarks semánticos (`<header>`, `<main>`, `<nav>`), botones nativos y CSS Custom Properties en `:root`?
