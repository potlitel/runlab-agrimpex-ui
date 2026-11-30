# Tasks

## 1. Registro de pasos y estado del recorrido

- [x] 1.1 Definir la tabla de cinco pasos (`profile`, `catalog-refresh`, `run-controls`, `docker-agent`, `reports`) con ruta, selector `data-tour-step`, título, texto y enlace opcional a `/live-flow` o `/agent-flow`; verificar con un test unitario que valida el orden, la unicidad de ids y que los enlaces apuntan a rutas existentes.
- [x] 1.2 Crear `TourProvider` con `open`, `stepIndex`, `start`, `next`, `previous`, `close` y el marcador versionado `runlab:guided-onboarding:v1` en `localStorage`; verificar con tests de Testing Library que `start` abre en el paso 1, `next`/`previous` respetan los límites y `close` registra el marcador.

## 2. Presentación del paso y comportamiento no bloqueante

- [x] 2.1 Crear `FirstStepsTour` con `Popover` no modal, ancla virtual calculada desde `getBoundingClientRect` del objetivo, resaltado por contorno y contador «Paso N de 5»; verificar con un test que renderiza un objetivo simulado y comprueba el contador y el texto del paso.
- [x] 2.2 Implementar cierre con `Escape`, «Omitir» y clic fuera sin `preventDefault`, devolviendo el foco al botón iniciador y sin navegar ni alterar la corrida; verificar con tests de interacción de teclado y ratón.
- [x] 2.3 Implementar trap de `Tab` dentro del popover y desactivar animaciones con `prefers-reduced-motion: reduce`; verificar con un test de navegación por teclado y comprobando que el contenido no aplica transformaciones con la preferencia activa.
- [x] 2.4 Implementar la guarda de existencia del objetivo: esperar a que aparezca tras el cambio de ruta/perfil con un timeout corto y, si no, ofrecer «Reanudar» o cerrar sin resaltar un hueco; verificar con un test donde el selector está ausente.

## 3. Integración en layout, encabezado y vistas

- [x] 3.1 Montar `TourProvider` en `src/components/layout/authenticated-layout.tsx` y añadir el botón «Primeros pasos» en `HeaderTools`, mostrando «Ver de nuevo» cuando ya existe el marcador; verificar que `npm run build` pasa y que el clic abre el paso 1 en desarrollo.
- [x] 3.2 Añadir `data-tour-step` al selector de perfil, al botón «Actualizar» del catálogo en `/tests`, a `run-controls`, a `/docker` y a `/reports`; verificar manualmente que los cinco pasos señalan el control correcto al avanzar.
- [x] 3.3 Habilitar el disparo automático único por versión cuando la interfaz esté lista con un perfil activo, sin reactivación al cambiar de perfil; verificar con un test de persistencia y comprobando en el navegador que una recarga después de omitirlo no lo reabre.
- [x] 3.4 Hacer que los pasos de flujo y agente enlacen a `/live-flow` y `/agent-flow` y que el paso de Docker indique la dependencia del agente cuando no esté conectado; verificar navegando a ambas guías desde el recorrido con el agente desconectado.

## 4. Ayudas en línea complementarias

- [x] 4.1 Integrar `LearnMore` en `run-controls` junto a la fuente de entorno con `aria-label` en español y texto sobre la prioridad entre archivo `.env` y perfil guardado; verificar actualizando `src/features/execution/components/run-controls.test.tsx` y comprobando que abrir la ayuda no inicia el recorrido.

## 5. Verificación integral

- [x] 5.1 Ejecutar `npm run build`, `npm run lint`, `npm run test` y `npm run format:check`, y completar un checklist manual de los cinco pasos con perfil activo y agente desconectado, verificando salida con `Escape`, reingreso manual y persistencia tras recargar.

## 6. Corrección de regresión de navegación

- [x] 6.1 Montar `TourProvider` y `FirstStepsTour` en el root route (persistente entre rutas) en lugar de `AuthenticatedLayout`, y evitar navegación automática cuando el recorrido está cerrado o cuando el usuario navega por su cuenta; verificado con un test de avance de paso, con `npm run build`/`npm run lint`/`npm run test` y con un recorrido Playwright real de los cinco pasos en `:3002` (sidebar navega a `/reports`, «Siguiente» pasa a «Paso 2 de 5» y el recorrido llega al paso 5).

## 7. Animaciones entre pasos

- [x] 7.1 Añadir indicador de progreso animado de cinco segmentos, transición direccional del contenido (adelante/atrás), microinteracción en «Siguiente» y pulso del resaltado, respetando `prefers-reduced-motion`; los providers `MotionConfig`/`LazyMotion` suben al root route para que el popover del tour (fuera de `AuthenticatedLayout`) tenga motor de animación; verificado con un test del indicador de progreso, `npm run build`/`npm run lint`/`npm run test` y un recorrido Playwright real en `:3002` (contenido visible en cada paso, `tour-highlight-pulse` activo y `none` con movimiento reducido).
