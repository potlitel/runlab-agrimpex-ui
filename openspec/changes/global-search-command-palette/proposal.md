# Proposal

## Why

La barra de búsqueda global del dashboard (`Ctrl/Cmd+K`) solo lista los grupos de navegación del sidebar y el toggle de tema: no filtra acciones, tests ni documentación, por lo que un operador debe navegar manualmente entre secciones para llegar al test, reporte o ajuste que busca.

## What Changes

- Rediseñar el modal de la paleta de comandos como paleta flotante con overlay `bg-background/80` y `backdrop-blur`.
- El input gana icono `Search` y placeholder grande («Buscar acciones, tests o documentación...»).
- Añadir footer inferior con atajos de teclado renderizados como `kbd` (`↑↓` para navegar, `↵` para seleccionar, `Esc` para cerrar).
- Agrupar los resultados por categorías (General, Ejecución, Configuración, Sistema) con encabezas sticky y texto en mayúsculas.
- Cada ítem muestra icono Lucide, título y texto secundario (badge del módulo).
- Aplicar estado activo (fondo `bg-accent`/`bg-muted`, bordes redondeados, `ChevronRight`) al ítem seleccionado por mouse hover o navegación con teclado.
- Implementar filtrado en tiempo real (parcial o difuso) y resaltar el texto que coincide con la búsqueda usando `<mark>`.

## Capabilities

### New Capabilities

- `global-search`: Búsqueda global y paleta de comandos del dashboard QA, que agrupa, filtra y resalta acciones de navegación y tests con soporte de teclado.

### Modified Capabilities

Ninguna.

## Impact

- Componentes: `src/components/command-menu.tsx`, `src/context/search-provider.tsx`, `src/components/ui/command.tsx` y `src/components/layout/data/sidebar-data.ts`.
- Dependencias: ninguna nueva (`cmdk`, `lucide-react` y tokens de Tailwind ya presentes).
- Sin cambios en API, eventos Socket.io ni cálculos; el alcance es presentación y navegación.
