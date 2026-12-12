# Tasks

## 1. Verificación previa

- [x] 1.1 Confirmar que `GET /tests/file?name=README.md` (vía `testsApi.getFile`) devuelve el contenido de un `README.md` en la raíz del `projectPath` y un error reconocible cuando no existe, contra la API real en desarrollo o el mock ya usado por `test-file-dialog`; si el backend rechazara `.md`, detenerse y escalar antes de tocar la UI (sin crear endpoint nuevo en este cambio)

## 2. Tarjeta del proyecto: README y metadatos

- [x] 2.1 Añadir en `project-context-card.tsx` (variante `/tests`) la query-probe `testsApi.getFile('README.md')` habilitada solo con proyecto configurado, clave invalidable al cambiar de `projectPath`/perfil, verificando con test que no se consulta sin proyecto configurado
- [x] 2.2 Añadir el botón «Ver README» (`BookOpen`) junto a «Ver archivo»/«Refrescar config», deshabilitado durante la carga y cuando el probe falla, con Tooltip «No se encontró README.md» sobre un span envolvente (patrón para botón deshabilitado), verificando con test los tres estados (existe/cargando/error) y que el Tooltip no aparece como «no encontrado» durante la carga
- [x] 2.3 Montar el `MarkdownViewer` existente en la tarjeta con el contenido cacheado del probe (sin segunda petición al abrir) y verificar con test que al pulsar «Ver README» se abre el visor con el contenido y el título/ruta del README
- [x] 2.4 Convertir las señales MCP de texto plano a Badges `outline`/`secondary` consolidando la duplicación actual de la tarjeta y conservando todas las señales en el Tooltip, verificando con test que cada señal visible es un Badge y que el Tooltip contiene la lista completa (incluido el caso `+N` de más de 2 señales)
- [x] 2.5 Identificar Comando/Ruta/Catálogo con iconos `Terminal`/`Folder`/`FlaskConical` y truncar la ruta con `LongText` (retirando el `title=` nativo duplicado), verificando con test que la ruta larga se renderiza truncada con el texto completo accesible en Tooltip

## 3. Catálogo: truncado, guía jerárquica y acciones por hover

- [x] 3.1 Reestructurar la fila de test de `test-explorer.tsx` de `<label>` contenedor a `div.group` con `<label>` interno (checkbox+texto), para que los botones de acción no disparen el toggle, verificando con test que «Play»/«Eye» no cambian la selección
- [x] 3.2 Truncar la descripción de cada test a una línea con `LongText` (`line-clamp-1`/`truncate`, placeholder «Sin descripción» sin Tooltip) y añadir la guía lateral a los tests hijos bajo cada archivo (`border-l border-border/50 ml-4 pl-4`), verificando con test que una descripción larga se renderiza truncada con el texto completo en Tooltip/popover y que no se rompe el placeholder sin descripción
- [x] 3.3 Añadir acciones por hover (`Play` y `Eye` en el test; «Ver» existente de archivo bajo el mismo patrón `opacity-0 group-hover/focus-within:opacity-100`, con `aria-label` y Tooltip), conectando `Eye` a `onViewFile(file)` y exponiendo `onRunTest(id)` como prop nueva, verificando con test que las acciones son focables por teclado y aparecen con `focus-within`

## 4. Play unitario con la configuración vigente

- [x] 4.1 Elevar el estado local de `RunControls` (grep, workers, Docker, variables KEY=VALUE, fuente/entorno e switches de apps) a `TestsPage` o hook hermano, dejando `RunControls` como componente controlado y preservando ids de inputs, `data-tour-step`, `data-testid='run-scope'` y valores por defecto, verificando que la suite existente de `run-controls.test.tsx` pasa sin cambiar expectativas de payload
- [x] 4.2 Crear en `TestsPage` un constructor único `buildRunOptions(testIds)` usado por el submit del formulario y por `onRunTest(id) => run(buildRunOptions([id]))` (sin mutar la selección visible), incluyendo la guarda de proyecto: si `tree.testProjects[id]` existe y no contiene el proyecto vigente, no ejecutar y mostrar aviso, verificando con test de integración en `tests-page.test.tsx` que «Play» llama a `run` con `testIds=[id]` y los workers/Docker/params visibles en pantalla, y que con proyecto inválido no se inicia corrida

## 5. Configuración de corrida: secciones, footer fijo y contraste

- [x] 5.1 Agrupar los controles de `run-controls.tsx` en «Básico» (Proyecto/Workers/grep/Alcance), «Entorno» (fuente de variables/Docker/Variables) y «Apps bajo prueba» con encabezados de sección (sin dependencia Accordion nueva; `Collapsible` solo si se pliegan secciones no básicas), verificando con test que los tres títulos existen, que «Básico» está visible por defecto y que ejecutar tras reordenar produce el mismo `RunOptions` que antes
- [x] 5.2 Fijar el bloque de acciones («Ejecutar N test»/«Abortar» + hint) con `sticky bottom-0 bg-background/95 backdrop-blur` y borde superior como último hijo del formulario, verificando visualmente en dev que al desplazar la columna los botones permanecen visibles y que ningún ancestro de `/tests` rompe el anclaje `sticky`
- [x] 5.3 Aplicar `bg-muted/30` a los inputs de configuración y al área de lista del catálogo contrastando con `bg-card`, verificando en dev (tema claro y oscuro) que texto, foco y estados de selección/checkbox siguen legibles

## 6. Consola colapsable

- [x] 6.1 Envolver el cuerpo del log de `execution-console.tsx` en un `Collapsible` controlado por estado local con botón minimizar/expandir en la cabecera (`aria-expanded`), manteniendo visibles progreso/resumen/acciones al colapsar y sin auto-scroll mientras está minimizada, verificando con test que colapsar oculta el log conservando la cabecera, que expandir lo restaura, y que los logs que llegan colapsada se acumulan y aparecen al expandir

## 7. Verificación integral

- [x] 7.1 Ejecutar `pnpm test src/features/execution` y comprobar que las suites afectadas (`project-context-card`, `test-explorer`, `run-controls`, `execution-console`, `tests-page`) pasan, añadiendo/ajustando los casos nuevos de los grupos 2–6 en sus propios ficheros
- [x] 7.2 Ejecutar `pnpm build` y `pnpm lint`, y revisar en dev la vista `/tests` completa con `prefers-reduced-motion: reduce` activo (sin animaciones desplegable/escalonado nuevas) y con un proyecto sin `README.md` (botón deshabilitado con su Tooltip)
