# Design

## Context

Ver `proposal.md` para la motivación. El dashboard ya tiene dos explainers animados en `/live-flow` y `/agent-flow`, tooltips Radix aislados y un componente `LearnMore` sin usos. No hay sistema de tours, ni dependencias de Shepherd/driver.js/Intro.js. El layout autenticado (`src/components/layout/authenticated-layout.tsx`) envuelve sidebar y contenido, por lo que un provider allí sobrevive a los cambios de ruta. El perfil activo es contexto global (`profileStore`) y su cambio remonta varias vistas mediante `key={activeProfileId}`. Hay Vitest + Testing Library y tests colocated junto a los componentes.

## Goals / Non-Goals

**Goals:**

- Señalar cinco controles reales con explicaciones breves y enlaces a las guías existentes.
- Persistir el estado «visto» de forma local y versionada, con reingreso manual siempre disponible.
- No bloquear la interacción ni alterar el estado de corridas, filtros o perfiles.
- Mantener accesibilidad, foco y comportamiento con movimiento reducido.

**Non-Goals:**

- Un tour exhaustivo de todas las vistas, botones o atajos.
- Reescribir `/live-flow` o `/agent-flow`; el recorrido solo enlaza a ellos.
- Añadir autenticación, roles o ayuda en servidor.
- Cambiar contratos REST, eventos Socket.io ni lógica de ejecución.

## Decisions

### Anclaje por atributos de datos, no por refs compartidas

Cada objetivo llevará un atributo `data-tour-step` (por ejemplo `profile`, `catalog-refresh`, `run-controls`, `docker-agent`, `reports`). El recorrido consulta el DOM por ese atributo al cambiar de paso.

- **Alternativa descartada**: registrar refs en un contexto desde cada vista. Exige tocar props en cuatro features y acopla el tour a su ciclo de vida; los atributos son invariants ante re-renders y hacen que el tour sea solo lectura.
- **Coste**: hay que añadir cinco atributos en vistas existentes y vigilar que sigan presentes.

### Popover no modal con ancla virtual

Se usa `Popover` de Radix con `modal={false}` y un `PopoverAnchor` posicionado sobre el rect del objetivo (`getBoundingClientRect`), recalculado al cambiar de paso, hacer scroll o redimensionar. El resaltado se aplica como clase de contorno (`ring`) sobre el elemento objetivo; no hay backdrop que oscurezca la interfaz.

- **Alternativa descartada**: `Dialog` modal. Bloquea la interacción y contradice el requisito de no bloqueo; además secuestra el foco de los campos de corrida.
- **Alternativa descartada**: librería de tours externa. Añade dependencia y sus selectores también se romperían con cambios de UI; Radix ya está en el stack.

### Estado en un provider de React, no en zustand global

`TourProvider` vive dentro de `AuthenticatedLayout` y expone `open`, `stepIndex`, `start()`, `next()`, `previous()` y `close()`. El marcador `runlab:guided-onboarding:v1` vive en `localStorage` y se escribe al completar, omitir o cerrar.

- **Alternativa descartada**: store zustand. El estado no se necesita fuera del árbol autenticado y un provider evita ampliar un store global ya cargado con perfiles y health.
- **Decisión registrada**: el marcador es global por navegador y por versión, no por perfil. Así cambiar de perfil no dispara el tour otra vez (especificado en `guided-onboarding`); «Ver de nuevo» es siempre manual y no borra el marcador.

### Navegación entre pasos con guarda de existencia

La tabla de pasos declara `route` y `selector`. Al avanzar, si la ruta difiere de la actual se usa `useNavigate()`; un efecto espera a que el selector exista (con `requestAnimationFrame` y un timeout corto) antes de mostrar el paso. Si no aparece, el recorrido ofrece reanudar en la vista actual o cerrarse, sin resaltar un hueco vacío.

- **Alternativa descartada**: mostrar todos los pasos en una sola vista con capturas. No enseña los controles reales y se desactualiza.

### Cierre y foco

`Escape` y clic fuera se gestionan con los callbacks de Radix sin `preventDefault`, para que el clic llegue al control subyacente. Se añade un trap de `Tab` dentro del contenido del popover mientras esté abierto y se devuelve el foco al botón que inició el recorrido al cerrar. En `prefers-reduced-motion: reduce` se desactivan las transiciones de entrada del resaltado y del popover (`MotionConfig reducedMotion='user'` ya está activo en el layout).

### Ayudas en línea reutilizando `LearnMore`

Los textos de ayuda puntual de `run-controls` se montan con `LearnMore` existente, pasando un `aria-label` en español mediante `triggerProps`. No se crea un segundo mecanismo de popovers.

## Risks / Trade-offs

- **[Los selectores se rompen al renombrar controles]** → el atributo `data-tour-step` vive junto al control y el recorrido degrada a «reanudar/cerrar» en lugar de fallar en silencio; se comprueba en el checklist de QA.
- **[El tour molesta a usuarios expertos]** → una sola activación automática por versión, salida en un clic/tecla y reingreso manual; sin pasos obligatorios encima de la corrida.
- **[El ancla virtual se desalinea con scroll o layout sticky]** → recálculo en `scroll`, `resize` y cambio de paso; el popover usa `side` configurable por paso.
- **[Radix con `modal={false}` no mantiene el foco por sí solo]** → trap de `Tab` explícito y `onCloseAutoFocus` hacia el iniciador; se valida con teclado en los tests.
- **[Duplicidad conceptual con los explainers]** → los pasos de flujo y agente solo enlazan a `/live-flow` y `/agent-flow` y repiten como máximo una frase de contexto.

## Migration Plan

1. Añadir los cinco `data-tour-step` y el provider sin activar el disparo automático.
2. Integrar el encabezado y verificar el recorrido manual en desarrollo.
3. Habilitar el disparo automático versionado y las ayudas en línea.
4. Validar con `npm run build`, `npm run lint`, `npm run test` y un recorrido manual de los cinco pasos con perfil activo y sin agente conectado.
5. Rollback: retirar el botón del encabezado y el provider; los atributos `data-tour-step` y `LearnMore` son inertes y pueden permanecer.
