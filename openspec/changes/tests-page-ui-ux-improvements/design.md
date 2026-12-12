# Design

## Context

Estado actual relevante (verificado en el código):

- `tests-page.tsx` compone `ProjectContextCard`, `TestExplorer` + `RunControls` en grid `xl:grid-cols-[minmax(0,1fr)_360px]`, `ExecutionConsole` + `ResultsTable`, y un único `TestFileDialog` propio. El estado de ejecución vive en `useExecution()` (selección, `run(options)`, `abort`, catálogo).
- `project-context-card.tsx` (variante no compacta, la de `/tests`): ya usa `Badge` para «Configurado», pero las señales MCP (`mcpBadge` y la línea duplicada) se renderizan como texto plano `font-mono` con `title=` nativo; la ruta es un `<p className='truncate' title=…>`; Comando/Catálogo/Projects son `<span>` de texto plano. Botones actuales: «Ver archivo» (`onViewFile`) y «Refrescar config». Algunos iconos pedidos (`Terminal`, `FlaskConical`) ya se importan para la variante compacta; falta `Folder` y `BookOpen`.
- No existe ningún acceso a `README.md` desde Tests. Sí existe la primitiva para leerlo: `testsApi.getFile(name)` (`GET /tests/file?name=…`, ruta relativa al `projectPath`, ya usada por `TestFileDialog` para cualquier archivo) y el `MarkdownViewer` de `src/features/docs/` (props `open/onOpenChange/content/title/…`, ya usado por Docs y por `ReportMarkdownViewer`).
- `test-explorer.tsx`: `CatalogList` renderiza cada test como `<label className='test-row'>` con `Checkbox` dentro; la descripción es un `<p … break-words whitespace-normal>` sin truncar. El archivo ya tiene botón «Ver» (`Eye`) siempre visible en su cabecera sticky. No hay acción de ejecución unitaria ni guía jerárquica más allá del `border` de la tarjeta de archivo. Para tooltips/truncado con overflow existe `LongText` (`src/components/long-text.tsx`: `truncate` + Tooltip en `sm+`, Popover en móvil, renderiza Tooltip solo si hay overflow real).
- `run-controls.tsx`: **todo** el estado de la corrida es local (`projectValue` derivado, `grep`, `workers`, `useDocker`, `paramsText`, fuente/entorno, `waitForApps/requireApps/autoStartApps`), `handleSubmit` construye el `RunOptions` y llama a `onRun`. El footer («Ejecutar N test»/«Abortar») es un bloque final del formulario, sin `sticky`: al desplazar la columna se pierde. Ya agrupa parcialmente a mano: caja de entorno (fuente + Docker + Variables) y caja «Aplicaciones bajo prueba» con switches. No hay componente `Accordion` en `src/components/ui/` ni dependencia `@radix-ui/react-accordion` en `package.json`; sí hay `Collapsible` (`@radix-ui/react-collapsible`) y `Tooltip`.
- `execution-console.tsx`: `Card` con `CardHeader` (progreso/resumen) y `CardContent` con el log en un `div max-h-[360px] overflow-y-auto`; hoy no colapsa. El auto-scroll al fondo al llegar logs usa `endRef.scrollIntoView`.
- `useExecution.run(options)` valida `options.project` (toast si falta) y ejecuta `testIds` independientes de la selección visible; es decir, un «Play» unitario no necesita tocar la selección, solo necesita el mismo `RunOptions` que construye `RunControls`.
- Restricción de la capability `tests-page` vigente: coreografía de entrada/transiciones y `prefers-reduced-motion` no deben romperse; los nuevos elementos animados/colapsables deben respetar movimiento reducido.

## Goals / Non-Goals

**Goals:**

- README del proyecto accesible en 1 clic desde su tarjeta cuando existe, con estado deshabilitado correcto cuando no (probe al montar/cambiar de proyecto, reutilizando `getFile` + `MarkdownViewer`, sin API nueva).
- Catálogo escaneable: descripciones a una línea (con texto completo a mano), jerarquía archivo→test visible, y ejecución/ver unitarios por hover sin perder el acceso por teclado.
- Corrida: acciones siempre visibles (`sticky`), controles agrupados en «Básico»/«Entorno»/«Apps bajo prueba» sin cambiar campos ni payload, y `Play` unitario que usa exactamente la configuración vigente en pantalla.
- Consola minimizable que libera espacio vertical sin perder logs ni estado, y contraste `bg-muted/30` en cajas internas.

**Non-Goals:**

- Sin endpoint nuevo de «exists» ni cambios en `runlab-agrimpex-api`; sin tocar el payload de `POST /tests/run`, el formato del catálogo ni el reducer de ejecución.
- Sin rediseño de la variante compacta de `ProjectContextCard` (dashboard) salvo reutilización de piezas si sale gratis; el alcance visual pedido es la tarjeta de `/tests`.
- Sin nueva dependencia de Accordion: se agrupa con lo ya presente en el repo (secciones/Cards o `Collapsible`).
- No se altera la coreografía de entrada de la página ni el comportamiento de «Sin selección se ejecutarán todos los tests».

## Decisions

### 1. README: probe con `getFile('README.md')` cacheado por React Query dentro de la propia tarjeta

`ProjectContextCard` (variante `/tests`) ejecuta una query `testsApi.getFile('README.md')` habilitada solo cuando `context.configured`, con el contenido en caché (clave ligada a `projectPath`/perfil para invalidar al cambiar de proyecto vía `useProjectConfig`). Éxito ⇒ botón habilitado y contenido listo para `MarkdownViewer` (se abre sin segunda petición); error ⇒ botón deshabilitado con Tooltip «No se encontró README.md». Durante la carga el botón se muestra deshabilitado (sin Tooltip de «no encontrado»).

El visor se monta en la propia tarjeta (estado `readmeOpen`), igual que `TestExplorer` monta su `TestFileDialog`, en vez de añadir otro diálogo en `tests-page.tsx`: la tarjeta ya recibe `onViewFile` como prop opcional, pero el README es un caso cerrado (un solo nombre, un solo origen), así que autocontener query+visor evita props nuevas y doble montaje.

- Alternativa descartada: endpoint `exists` en la API — más preciso ante errores que no sean «404», pero confirmado fuera de alcance (decisión del usuario: probe al montar).
- Alternativa descartada: comprobar solo al hacer clic — el botón nacería habilitado aunque no haya README, contra el requisito.
- Tooltip sobre botón deshabilitado: envolver el `Button disabled` en un `<span>` como trigger (un elemento deshabilitado no emite eventos de hover en Radix); patrón a replicar también donde aplique.

### 2. Metadatos de la tarjeta: Badges reales + `LongText` para la ruta

Las señales MCP dejan de ser `<span className='font-mono'>` y pasan a `Badge variant='outline'|'secondary'` (conservando el grupo y su Tooltip con todas las señales; el badge MCP «integrado» actual se mantiene tal cual). Comando/Ruta/Catálogo pasan a filas con icono `Terminal`/`Folder`/`FlaskConical` reutilizando el patrón `ContextValue` de la variante compacta cuando sea viable sin duplicar. La ruta usa `LongText` (trunca solo si hay overflow real, Tooltip con la ruta completa; el `title=` nativo actual se retira para no duplicar).

### 3. Catálogo: `LongText` para descripciones, guía por borde, acciones fuera del `<label>`

- Descripción: sustituir el `<p break-words>` por `LongText` con clase `line-clamp-1`/`truncate` (fallará a Popover en móvil, identidad visual con el resto de la app). Se mantiene «Sin descripción» cuando no hay texto (sin Tooltip vacío: `LongText` no debe envolver el placeholder).
- Guía jerárquica: contenedor de tests de cada archivo con `border-l border-border/50 ml-4 pl-4` (sustituyendo/combinando con el `divide-y` actual), de modo que cada test se lea como hijo del encabezado de archivo.
- Acciones hover: `group` en fila de test y en cabecera de archivo; bloque de acciones con `opacity-0 group-hover:opacity-100 focus-within:opacity-100` (visible también con foco de teclado) para no sacrificar accesibilidad en pantallas sin hover. El «Ver» de archivo ya existe: pasa a ese patrón y suma tooltip/`aria-label`.
- **Riesgo estructural clave**: la fila es un `<label>` que envuelve el `Checkbox`; un botón dentro del label dispara el toggle al hacer clic. Las acciones se renderizan como hermanos del label (la fila pasa a `div.group` contenedor, con el `label` interno para checkbox+texto) o, mínimo, con `onClick` que haga `preventDefault()` + `stopPropagation()`. La primera forma es la elegida: no depender de quirks de label en botones anidados. Click en `Eye` de test ⇒ `onViewFile(file)` (el archivo del test, ya disponible en `CatalogList`); click en `Play` ⇒ prop nueva `onRunTest(id)` hacia `TestsPage`.

### 4. «Play» unitario: elevar/subir el estado de `RunControls` a `TestsPage` y compartir el constructor de `RunOptions`

Es la decisión central (confirmada por el usuario: Play inmediato **con la configuración actual**). Hoy `handleSubmit` es el único sitio que conoce `projectValue`+todos los campos. Se extrae:

- El estado del formulario de corrida (grep, workers, docker, paramsText, envSource/envFile/profileName y switches de apps) sube a `TestsPage` (o a un hook hermano) y `RunControls` pasa a controlado (`value`/`onChange` por sección, o un único objeto `runConfig` + `onChange`).
- Un constructor único `buildRunOptions(testIds)` en `TestsPage` lo usan tanto el submit del formulario como `onRunTest(id) => run(buildRunOptions([id]))`. Así: mismo payload, mismas validaciones (`useExecution.run` ya hace toast si falta proyecto), y el `Play` no toca la selección (`selected`) — ejecuta exactamente `[id]`.
- Guarda adicional: si `tree.testProjects[id]` existe y no incluye el `projectValue` vigente, `Play` no ejecuta y avisa (toast, mismo tono que el aviso de proyecto), porque lanzar ese test bajo otro proyecto Playwright no correría lo anunciado. Si no hay mapa test↔proyecto, se ejecuta con el `projectValue` vigente.

- Alternativa descartada: que `RunControls` registre un `getOptions()` en un ref/store compartido — acoplamiento oculto, difícil de testear, y rompe la naturaleza controlada/declarativa del formulario.
- Alternativa descartada: `Play` con valores por defecto — el usuario la rechazó explícitamente; además divergiría en silencio de lo que ve en pantalla.
- Alternativa descartada: `Play` = seleccionar solo ese test — rechazada por el usuario (quiere ejecución inmediata).

La elevación debe preservar ids de inputs/`data-tour-step` y el comportamiento por defecto (p. ej. `waitForApps` forzando switches dependientes, `preferredProject` desde el filtro del catálogo).

### 5. Configuración agrupada sin Accordion nuevo; footer `sticky` dentro de la tarjeta

- Secciones «Básico» (Proyecto, Workers, grep y Alcance), «Entorno» (fuente de variables, Docker, Variables) y «Apps bajo prueba» (caja actual) como bloques con encabezado dentro del mismo formulario. Colapso opcional con el `Collapsible` ya presente si se quiere plegar «Entorno»/«Apps» por defecto; si se pliega, «Básico» queda abierto por defecto para no ocultar Proyecto/Workers. No se introduce `@radix-ui/react-accordion`.
- Footer de acciones: el `<div>` final (Ejecutar/Abortar + hint de selección) pasa a `sticky bottom-0 bg-background/95 backdrop-blur` con borde superior y padding, como último hijo del `<form>` dentro del `CardContent`. La tarjeta es `h-fit` en una columna cuyo scroll es el de la página, así que el `sticky` se ancla al viewport dentro de la tarjeta; hay que verificar en implementación que ningún ancestro con `overflow` oculto lo rompa (la página usa scroll de documento, sin contenedor intermedio con overflow en esa columna).
- Campos `bg-muted/30`: aplicar a inputs/textareas/selects de la columna de configuración y al área de lista del catálogo, sin tocar inputs ya diferenciados por estado (errores, `readOnly`).

### 6. Consola colapsable con `Collapsible` y estado local

`ExecutionConsole` envuelve el `CardContent` del log en un `Collapsible` controlado por estado local (`open` por defecto abierto), con un botón en `CardHeader` (`ChevronDown`/`ChevronRight` o minimizar/expandir) y `aria-expanded`. Al colapsar se oculta solo el cuerpo del log; progreso, % y acciones de cabecera permanecen. El auto-scroll (`scrollIntoView`) solo actúa cuando está expandida. Con `prefers-reduced-motion` no se introduce animación nueva (el `Collapsible` de Radix no anima por sí solo; si se anima altura vía CSS, `@media (prefers-reduced-motion: reduce)` lo suprime, alineado con la capability).

- Alternativa descartada: colapsar toda la tarjeta (ocultar también cabecera): se perdería el estado de la corrida, que es justo lo que se quiere seguir viendo.

## Risks / Trade-offs

- [`GET /tests/file` podría no admitir `README.md` o devolver errores no distinguibles de «no existe»] → Verificar en el primer paso de implementación con el backend real/mock existente; el probe trata cualquier error como «no disponible» (botón deshabilitado), que es el comportamiento seguro especificado. Si el backend rechazara `.md`, habría que escalar a endpoint `exists` (fuera de este alcance) antes de continuar.
- [Elevar el estado de `RunControls` toca tour steps, `data-testid='run-scope'` y el alcance derivado (`excludedProjects`)] → Tests existentes de `run-controls` y `tests-page` deben seguir verdes sin cambiar expectativas salvo las nuevas; mantener ids y estructura de texto.
- [Botones dentro de `<label>` disparan el checkbox o doble toggle en `Play`/`Eye`] → Reestructurar fila a contenedor `div.group` con `label` interno (§3) y cubrirlo con test de interacción (Play no cambia la selección; Eye no desmarca).
- [`sticky bottom-0` no se ancla si un ancestro crea contexto de scroll] → Comprobar el árbol de `/tests` (Main/SectionItem sin `overflow-hidden` en esa columna); si hiciera falta, el footer se fija sobre el contenedor scrollable real de la columna, no sobre la página.
- [Hover-only oculta acciones en móvil/teclado] → `focus-within:opacity-100`, botones reales y focables con `aria-label`; en pantallas sin hover las acciones quedan visibles u ocultas solo hasta el primer foco (aceptable y mejor que hoy para Play).
- [Probe de README en cada montaje añade una petición por carga de tarjeta] → React Query lo deduplica/cachea por `projectPath`+perfil y se invalida con «Refrescar config» si procede; coste de una lectura pequeña frente al beneficio de estado correcto desde el primer render.
- [Duplicación de la línea de señales MCP en `project-context-card` (badge superior y texto inferior)] → Al pasar a Badges, consolidar en un solo grupo con Tooltip para no repetir dos veces las mismas señales.

## Migration Plan

- Cambio solo de UI en `runlab-agrimpex-ui`, sin migraciones de datos ni de API: desplegar con el frontend. Rollback = revertir el commit del cambio; no hay estado persistido nuevo (la elevación de estado de `RunControls` es en memoria, por sesión de página).

## Open Questions

- Ninguna bloqueante: quedaron resueltas las dos decisiones de producto (Play con config actual; probe de README al montar). La única verificación técnica previa a codificar es la admisión de `README.md` por `GET /tests/file`, tratada como primer paso de las tareas.
