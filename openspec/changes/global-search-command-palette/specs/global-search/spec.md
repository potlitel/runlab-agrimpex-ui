# Spec Delta

## Purpose

Proveer una búsqueda global y una paleta de comandos para el dashboard QA, con filtrado en vivo, agrupación por categoría y resaltado de coincidencias.

## ADDED Requirements

### Requirement: Paleta de comandos global

The system SHALL provide a global command palette opened through the `Ctrl+K` or `Cmd+K` shortcut that SHALL list navigation targets and actions of the dashboard.

#### Scenario: Abrir la paleta con la combinación de teclado
- **WHEN** el usuario presiona `Ctrl+K` o `Cmd+K`
- **THEN** la paleta se abre y el foco se traslada al campo de búsqueda

#### Scenario: Ejecutar una acción desde la paleta
- **WHEN** el usuario selecciona un elemento de los resultados
- **THEN** se ejecuta la acción o se navega a la sección correspondiente

#### Scenario: Cerrar la paleta
- **WHEN** el usuario presiona `Esc`
- **THEN** la paleta se cierra y el foco regresa al elemento que la abrió

### Requirement: Búsqueda en vivo con coincidencia parcial o difusa

The system SHALL filter the results of the command palette in real time as the user types, supporting partial and fuzzy matching, and SHALL highlight the matched text.

#### Scenario: Coincidencia parcial
- **WHEN** el usuario escribe un fragmento que coincide parcialmente con el título de un resultado
- **THEN** la lista se actualiza en tiempo real con los resultados cuyo título contiene el fragmento

#### Scenario: Coincidencia difusa
- **WHEN** el usuario escribe una transmisión que no coincide literalmente con el título pero que se corresponde de forma difusa
- **THEN** la lista incluye el resultado cuyo título se corresponde con la transmisión

#### Scenario: Resaltado de la coincidencia
- **WHEN** la búsqueda tiene al menos una coincidencia
- **THEN** el texto que coincide se resalta con un marcador de énfasis

### Requirement: Agrupación de resultados por categoría

The system SHALL group the results of the command palette by category with sticky headers, following the navigation hierarchy of the dashboard.

#### Scenario: Resultados en varias categorías
- **WHEN** la búsqueda coincide con elementos de más de una categoría
- **THEN** los resultados se presentan agrupados por categoría con encabezados sticky

#### Scenario: Búsqueda sin resultados
- **WHEN** la búsqueda no coincide con ninguna acción
- **THEN** la paleta muestra el estado vacío correspondiente

### Requirement: Navegación con teclado y estado activo

The system SHALL allow navigating the results of the command palette with the arrow keys, selecting with `Enter`, and SHALL visually distinguish the active item.

#### Scenario: Navegación con teclado
- **WHEN** el usuario navega con las flechas
- **THEN** la selección se mueve entre los resultados y el ítem activo se actualiza

#### Scenario: Selección con Enter
- **WHEN** el usuario presiona `Enter` sobre un ítem
- **THEN** se ejecuta la acción del ítem

#### Scenario: Estado activo
- **WHEN** un ítem está seleccionado
- **THEN** se distingue visualmente del resto con el fondo de acento y el icono de desenlace
