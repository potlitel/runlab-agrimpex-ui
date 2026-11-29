# Tasks

## 1. Rediseño visual de la paleta

- [x] 1.1 Aplicar overlay con `bg-background/80` y `backdrop-blur` al contenido del `CommandDialog` y estilos del input con icono `Search` y placeholder grande en `command-menu.tsx`; verificar con `npm run build`
- [x] 1.2 Añadir footer inferior con atajos de teclado renderizados como `kbd` (`↑↓` navegar, `↵` seleccionar, `Esc` cerrar); verificar que `Esc` cierra la paleta

## 2. Jerarquía y agrupación

- [x] 2.1 Agrupar los resultados por categorías del sidebar con encabezas sticky y texto en mayúsculas en `command-menu.tsx`; verificar la agrupación

## 3. Estado activo e interacción

- [x] 3.1 Aplicar al ítem seleccionado (hover/keyboard) el fondo `bg-accent`/`bg-muted`, bordes redondeados y el icono `ChevronRight` en `command.tsx` y `command-menu.tsx`; verificar la navegación con teclado

## 4. Búsqueda en vivo y resaltado

- [x] 4.1 Implementar el filtrado en tiempo real (parcial o difuso) y el resaltado de la coincidencia con `<mark>` en `command-menu.tsx`; verificar con prueba de componente

## 5. Verificación integrada

- [x] 5.1 Ejecutar `npm test`, `npm run lint` y `npm run build` y revisar manualmente la paleta con `Ctrl/Cmd+K`

## Workflow follow-up

- Entregar el resultado final únicamente con el código modificado (Componentes React, Tailwind, Shadcn) y un resumen de 1 línea por archivo, sin explicaciones adicionales salvo que se soliciten.
- Archivar el change una vez superada la revisión.
