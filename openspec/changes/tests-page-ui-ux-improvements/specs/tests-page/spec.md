# Spec Delta

## ADDED Requirements

### Requirement: Visor de README en la tarjeta del proyecto

La tarjeta del proyecto SHALL ofrecer un botón «Ver README» que abra el visor de Markdown existente con el `README.md` de la raíz del `projectPath`. La existencia del archivo SHALL comprobarse al montar la tarjeta y al cambiar de proyecto o perfil; si no existe o el proyecto no está configurado, el botón SHALL estar deshabilitado y su Tooltip SHALL indicar «No se encontró README.md».

#### Scenario: README existe en la raíz del proyecto

- **WHEN** el `projectPath` configurado contiene un `README.md` en su raíz y el usuario pulsa «Ver README»
- **THEN** se abre el visor de Markdown con el contenido de ese archivo, sin abandonar la vista de Tests

#### Scenario: README no existe

- **WHEN** el proyecto no tiene `README.md` en su raíz
- **THEN** el botón «Ver README» aparece deshabilitado y su Tooltip muestra «No se encontró README.md», sin abrir el visor al pulsarlo

#### Scenario: Proyecto sin configurar

- **WHEN** no hay `projectPath` configurado para el perfil activo
- **THEN** el botón «Ver README» aparece deshabilitado y no se abre el visor

### Requirement: Metadatos visuales de la tarjeta del proyecto

Las señales detectadas en el proyecto SHALL mostrarse como Badges en lugar de texto plano, conservando la lista completa en el Tooltip. Comando, Ruta y Catálogo SHALL identificarse con icono (Terminal, Folder y FlaskConical respectivamente). La ruta SHALL truncarse con ellipsis y su Tooltip SHALL mostrar la ruta completa.

#### Scenario: Señales MCP como Badges

- **WHEN** el proyecto tiene señales MCP detectadas (p. ej. `config.opencode.json` o `server:playwright`)
- **THEN** cada señal se muestra como un Badge y el Tooltip del grupo contiene todas las señales detectadas

#### Scenario: Ruta larga truncada

- **WHEN** la ruta del proyecto excede el ancho disponible en la tarjeta
- **THEN** la ruta se muestra truncada con ellipsis y al pasar el cursor el Tooltip muestra la ruta completa sin recortar

### Requirement: Descripciones truncadas y guía visual en el catálogo

Cada test del catálogo SHALL mostrar su descripción truncada a una línea, con el texto completo disponible en un Tooltip al hacer hover cuando exista descripción. Los tests hijos de un archivo SHALL distinguirse visualmente del encabezado del archivo mediante una guía lateral continua.

#### Scenario: Descripción larga truncada con Tooltip

- **WHEN** la descripción de un test excede una línea en la fila del catálogo
- **THEN** se muestra truncada a una línea y el hover muestra la descripción completa en un Tooltip

#### Scenario: Guía visual de tests hijos

- **WHEN** se visualiza un archivo con sus tests asociados en el catálogo
- **THEN** los tests aparecen indentados bajo el archivo con una guía lateral visible que los agrupa jerárquicamente

### Requirement: Acciones rápidas por hover en el catálogo

Al hacer hover sobre un test o un archivo del catálogo SHALL aparecer una acción para ver el archivo (Eye) y, sobre un test, una acción para ejecutarlo (Play). «Play» SHALL iniciar de inmediato la corrida de solo ese test con la configuración vigente de «Configuración de corrida» (proyecto, workers, Docker, variables y apps bajo prueba), sin alterar la selección visible previa más allá de lo necesario para ejecutar.

#### Scenario: Ejecutar un único test desde el catálogo

- **WHEN** el usuario pulsa «Play» en un test del catálogo y hay una configuración de corrida válida (proyecto válido para ese test)
- **THEN** se inicia una corrida que contiene únicamente ese test, con los valores vigentes de workers, Docker, variables y apps bajo prueba, y la consola refleja el inicio

#### Scenario: Play sin configuración válida

- **WHEN** el usuario pulsa «Play» pero no hay proyecto válido para ejecutar ese test
- **THEN** no se inicia ninguna corrida y se muestra el mismo aviso de error que produciría el botón «Ejecutar» de la configuración de corrida

#### Scenario: Ver archivo desde la fila

- **WHEN** el usuario pulsa la acción de ver (Eye) sobre un test o un archivo del catálogo
- **THEN** se abre el visor de archivo existente con el archivo correspondiente, sin modificar la selección de tests

### Requirement: Footer de corrida fijo y configuración agrupada

El bloque de acciones «Ejecutar N test» y «Abortar» de «Configuración de corrida» SHALL permanecer visible mediante un footer fijo (`sticky`) mientras se desplaza el contenido de la columna. Los controles SHALL agruparse en las secciones «Básico» (Proyecto/Workers), «Entorno» (Docker/Variables) y «Apps bajo prueba», conservando campos, valores por defecto y el payload de corrida actuales.

#### Scenario: Acciones visibles al desplazar la configuración

- **WHEN** el usuario desplaza el contenido de «Configuración de corrida» más allá del alto visible
- **THEN** los botones «Ejecutar N test» y «Abortar» siguen visibles en el footer fijo y conservan sus estados habilitado/deshabilitado

#### Scenario: Secciones agrupadas sin cambiar la corrida

- **WHEN** el usuario abre cualquiera de las secciones «Básico», «Entorno» o «Apps bajo prueba» y ejecuta la selección
- **THEN** la corrida se inicia con los mismos campos y valores por defecto que antes de la agrupación

### Requirement: Consola de ejecución colapsable

La consola de ejecución SHALL poder minimizarse y expandirse desde su encabezado, conservando visible su estado resumido (progreso y accesos existentes) al estar minimizada. Minimizarla SHALL liberar el espacio vertical ocupado por el registro de logs sin detener una corrida en curso ni perder su contenido.

#### Scenario: Minimizar la consola durante una corrida

- **WHEN** el usuario minimiza la consola mientras hay una corrida en curso
- **THEN** el registro deja de ocupar espacio vertical, la corrida continúa y los logs nuevos se siguen acumulando para mostrarse al expandir

#### Scenario: Expandir la consola minimizada

- **WHEN** el usuario expande una consola minimizada
- **THEN** el registro completo acumulado vuelve a mostrarse en su posición anterior

### Requirement: Contraste de fondo en cajas internas de Tests

Las cajas internas de la vista de Tests (lista de tests del catálogo e inputs de la configuración de corrida) SHALL usar un fondo ligeramente distinto del fondo de la tarjeta principal, manteniendo legibles texto, estados de selección y foco de los inputs en temas claro y oscuro.

#### Scenario: Contraste entre tarjeta principal y cajas internas

- **WHEN** el usuario visualiza el catálogo o la configuración de corrida en la vista de Tests
- **THEN** la lista de tests y los inputs se distinguen visualmente del fondo `bg-card` de su tarjeta contenedora

#### Scenario: Tema oscuro con fondo diferenciado

- **WHEN** el usuario visualiza la vista de Tests con el tema oscuro activo
- **THEN** las cajas internas siguen distinguiéndose del fondo de la tarjeta y los textos conservan contraste legible
