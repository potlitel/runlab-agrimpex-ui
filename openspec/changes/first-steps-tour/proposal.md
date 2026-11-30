# Proposal

## Why

El dashboard es una consola técnica densa, de uso interno y sin proceso de incorporación formal: un QA engineer nuevo descubre por ensayo y error conceptos con consecuencias reales (el perfil activo redefine REST/Socket.io y remonta las vistas, `playwrightCmd` no debe incluir `test`, el catálogo exige pulsar «Actualizar», y la ejecución con Docker depende del agente de la workstation). Las ayudas actuales son dos explainers animados pasivos, tooltips aislados y documentación externa: no señalan los controles reales ni orientan sobre por dónde empezar.

## What Changes

- Añadir un recorrido «Primeros pasos» de 5 pasos anclados a elementos reales: perfil activo, catálogo/Actualizar, configuración de corrida, Docker/agente y reportes.
- Cada paso muestra su posición («Paso N de 5»), puede omitirse o cerrarse con `Esc`, y avanza de forma explícita; los pasos de flujo y agente enlazan a `/live-flow` y `/agent-flow` en lugar de duplicar su contenido.
- El recorrido no bloquea la interfaz: sin backdrop modal, con resaltado por contorno y popover anclado al objetivo; el usuario puede seguir interactuando.
- Persistir un marcador versionado en `localStorage` para mostrarlo automáticamente una sola vez y ofrecer «Ver de nuevo» desde un botón en el header junto a `ConfigDrawer`.
- Respetar `prefers-reduced-motion`, mantener el foco y la semántica accesible, y reposicionar o cerrar el popover si el objetivo desaparece al cambiar de ruta o de perfil.
- Reutilizar `LearnMore` —hoy definido pero sin usos— para ayudas puntuales en `run-controls` (p. ej. prioridad de fuentes de entorno) sin convertirlo en un segundo sistema de tours.
- Sin dependencias nuevas: se apoya en Radix Popover, `motion/react` y los tokens de Tailwind ya presentes.

## Capabilities

### New Capabilities

- `guided-onboarding`: recorrido guiado «Primeros pasos» del dashboard, con pasos anclados a controles reales, persistencia del estado «visto», reingreso manual y comportamiento accesible.

### Modified Capabilities

Ninguna.

## Impact

- Nuevos componentes bajo `src/features/onboarding/` y un punto de entrada en `src/components/layout/header-tools.tsx`.
- Ajustes puntuales en `src/features/execution/components/run-controls.tsx` para las ayudas en línea con `LearnMore`.
- Sin cambios en API REST, eventos Socket.io, contratos ni cálculos de ejecución; el alcance es presentación y orientación.
- Sin dependencias nuevas.
