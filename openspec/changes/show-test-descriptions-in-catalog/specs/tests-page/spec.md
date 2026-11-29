# Spec Delta

## ADDED Requirements

### Requirement: Descripción completa en el catálogo de tests

El explorador SHALL mostrar la descripción completa de cada test del catálogo, con o sin filtro activo, sin recortarla ni exigir abrir el archivo. Si una entrada de descripción falta o está vacía, la UI MUST mostrar un marcador «Sin descripción» y conservar la selección y ejecución del test sin cambios.

#### Scenario: Catálogo sin filtro

- **WHEN** el catálogo resuelve y contiene una descripción asociada al ID de un test
- **THEN** el explorador muestra ese texto completo bajo el título del test, sin truncamiento, junto a los archivos y contadores existentes

#### Scenario: Catálogo con filtro activo

- **WHEN** el usuario filtra por archivo o por título y el conjunto visible se reduce
- **THEN** cada test visible conserva y muestra su descripción completa, sin depender del filtro aplicado

#### Scenario: Descripción ausente

- **WHEN** un test del catálogo no tiene descripción o la tiene vacía
- **THEN** el explorador muestra «Sin descripción» para ese test y el test sigue siendo seleccionable y ejecutable

### Requirement: Búsqueda por descripción

El filtro del explorador SHALL comparar el término buscado con el ID del test, la ruta del archivo y el texto de la descripción. Los contadores de visibles SHALL reflejar únicamente los tests que coinciden con alguna de esas tres fuentes.

#### Scenario: Coincidencia solo en la descripción

- **WHEN** el usuario escribe un término que aparece en la descripción pero no en el ID ni en la ruta
- **THEN** el test se muestra en el conjunto filtrado con su descripción completa

#### Scenario: Sin coincidencias

- **WHEN** el término no aparece en ID, ruta ni descripción de ningún test
- **THEN** el explorador muestra el estado vacío y el contador de visibles es cero

### Requirement: Datos de descripción en el catálogo

El catálogo consumido por la página SHALL incluir un mapa de descripciones indexado por ID de test, con una entrada para cada test devuelto. La recolección MUST conservar este mapa al actualizar el catálogo y al servir la versión cacheada.

#### Scenario: Recolección inicial

- **WHEN** se solicita el catálogo de un proyecto con tests que declaran descripción
- **THEN** la respuesta incluye el ID y la descripción de cada test, además de `files`, `total` y `projects`

#### Scenario: Actualización del catálogo

- **WHEN** el usuario pulsa «Actualizar» después de cambiar las descripciones de los specs
- **THEN** la versión cacheada se reemplaza por la recién recolectada y la UI muestra el texto nuevo sin recargar el explorador
