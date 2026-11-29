# Design

## Context

La ruta raíz renderiza el layout autenticado con el `SearchProvider` (`src/context/search-provider.tsx`) que mantiene el estado `open` del `CommandMenu` (`src/components/command-menu.tsx`) y un botón `Search` (`src/components/search.tsx`) que lo abre. El `CommandDialog` (`src/components/ui/command.tsx`) delega el filtrado al motor `cmdk` y renderiza los grupos a partir de `sidebarData.navGroups` (`src/components/layout/data/sidebar-data.ts`), más un grupo «Theme». El input actual usa el placeholder por defecto «Type a command or search...» y no existe ninguna superficie de resultados para tests, reportes o ajustes más allá de la navegación del sidebar.

## Goals / Non-Goals

**Goals:**

- Convertir la paleta en un modal flotante con overlay translúcido y fondo desenfocado.
- Refinar la apariencia del input (icono `Search`, placeholder grande) y añadir el footer con atajos de teclado.
- Agrupar los resultados por categorías con encabezados sticky y texto en mayúsculas.
- Resaltar el texto coincidente con `<mark>`.
- Mantener la navegación con teclado (`↑↓`, `↵`, `Esc`) y el estado activo.

**Non-Goals:**

- Indexar el catálogo de tests o documentación en un backend o cliente externo.
- Alterar la lógica de ejecución, reportes o contratos API.
- Añadir dependencias nuevas.

## Decisions

1. **Conservar `cmdk` como motor de filtrado.** Se pasa un filtro custom que soporte coincidencia parcial y difusa; el resaltado se logra renderizando el fragmento coincidente con `<mark>` dentro del `CommandItem`. Descartado reemplazar el motor por uno propio (más superficie de mantenimiento).

2. **Agrupación desde `sidebarData.navGroups`.** Se reutilizan los grupos existentes del sidebar en lugar de duplicar categorías en un registry nuevo; los grupos se ordenan con los mismos títulos y se añaden los items propios de la paleta (tema).

3. **Footer de atajos dentro del `CommandDialog`.** Se renderiza tras la lista de resultados; `Esc` se gestiona con el `onOpenChange` del `Dialog`, y `↑↓`/`↵` con la navegación nativa de `cmdk`.

4. **Estado activo vía `data-selected`.** `cmdk` ya aplica `data-[selected=true]:bg-accent`; se ajustan los estilos de `CommandItem` (fondo, bordes redondeados, `ChevronRight`) para el estado activo.

## Risks / Trade-offs

- [El filtro difuso puede degradar el rendimiento con listas muy largas] → limitar la lista a los targets visibles o memoizar el filtrado.
- [El resaltado con `<mark>` puede romper el valor de filtrado de `cmdk`] → separar el valor de búsqueda del texto mostrado.
- [Los encabezados sticky dentro del scroll area pueden solaparse] → usar `ScrollArea type='hover'` con altura controlada.

## Migration Plan

Sin migración de datos ni despliegue especial: cambio de presentación y navegación. Rollback: revertir los archivos de componentes; no hay estado persistente que migrar.

## Open Questions

- Si la búsqueda global debe indexar el catálogo de tests o documentación en una fase posterior (fuera de este cambio).
