# Spec Delta

## Purpose

Define el contrato observable entre el dashboard y la API para ejecutar tests en un único proyecto de Playwright, conservar resultados y evidencias por proyecto y mostrar el alcance de la corrida antes de lanzarla.

## ADDED Requirements

### Requirement: Selección explícita del proyecto de Playwright

La interfaz SHALL resolver un único proyecto antes de ejecutar: cuando el catálogo contiene un solo proyecto lo usa por defecto, y cuando contiene varios SHALL exigir una elección explícita. Toda petición de ejecución SHALL incluir el proyecto resuelto y la interfaz SHALL mostrarlo junto al alcance de la corrida.

#### Scenario: Catálogo con un único proyecto

- **WHEN** el usuario ejecuta un test y el catálogo contiene un solo proyecto
- **THEN** la petición incluye ese proyecto y los controles muestran el proyecto usado antes de iniciar

#### Scenario: Catálogo con varios proyectos sin elegir

- **WHEN** el usuario intenta ejecutar con varios proyectos disponibles y no ha elegido uno
- **THEN** la ejecución no se inicia y la interfaz indica que debe seleccionar un proyecto

#### Scenario: Catálogo con varios proyectos y elección

- **WHEN** el usuario elige un proyecto y ejecuta
- **THEN** la petición incluye únicamente ese proyecto y la interfaz muestra el proyecto elegido

### Requirement: Alcance de la ejecución por selección de tests

Cuando el usuario selecciona tests concretos, la ejecución SHALL limitarse a esos títulos dentro del proyecto elegido; el filtro puede derivarse en la API a partir de los identificadores recibidos o enviarse explícitamente. Sin selección, la ejecución SHALL limitarse a todos los tests del proyecto elegido. En ningún caso una ejecución SHALL incluir tests de otros projects del mismo catálogo.

#### Scenario: Ejecutar un solo test seleccionado

- **WHEN** el usuario selecciona un test de una lista con cientos de tests y pulsa ejecutar
- **THEN** el comando de ejecución filtra por el título de ese test dentro del proyecto elegido, sin ejecutar el resto del archivo

#### Scenario: Ejecutar varios tests seleccionados

- **WHEN** el usuario selecciona varios tests y pulsa ejecutar
- **THEN** el filtro incluye todos esos títulos y el resumen muestra la cantidad seleccionada como total esperado

#### Scenario: Ejecutar sin selección

- **WHEN** el usuario pulsa ejecutar sin tests seleccionados
- **THEN** se ejecutan todos los tests del proyecto elegido y ningún otro proyecto del catálogo

### Requirement: Validación del proyecto en la API

La API SHALL validar el proyecto recibido contra la lista de proyectos del catálogo activo y SHALL NO ejecutar todos los projects cuando el campo falta o no es válido. Un proyecto ausente o inválido SHALL producir un error accionable antes de lanzar cualquier proceso de Playwright.

#### Scenario: Proyecto válido

- **WHEN** la API recibe un proyecto presente en el catálogo del perfil
- **THEN** la ejecución se lanza únicamente para ese proyecto y el reporte registra el proyecto usado

#### Scenario: Proyecto ausente o inválido

- **WHEN** la API recibe una petición sin proyecto o con un nombre inexistente en el catálogo
- **THEN** la petición se rechaza con un mensaje que indica el proyecto recibido y los proyectos disponibles, y no se inicia ninguna ejecución

#### Scenario: Catálogo todavía no recolectado

- **WHEN** una petición llega antes de que exista un catálogo con proyectos
- **THEN** la API responde que debe actualizarse el catálogo y no lanza una corrida ambigua

### Requirement: Identidad de resultados por proyecto

Cada resultado emitido durante la corrida SHALL identificarse con el id del test y el proyecto, y la interfaz SHALL conservar los resultados bajo esa identidad. Los mensajes de salida y errores SHALL vincularse al resultado correspondiente. Un mismo test ejecutado en dos projects SHALL producir dos resultados distintos, nunca un único resultado sobrescrito.

#### Scenario: Un test en un proyecto

- **WHEN** se emite el resultado de un test del proyecto seleccionado
- **THEN** la interfaz muestra ese resultado con el sufijo del proyecto y conserva su salida y error asociados

#### Scenario: Dos projects del mismo test

- **WHEN** dos resultados del mismo test pero de projects distintos llegan en la misma corrida
- **THEN** la tabla de resultados muestra dos filas y el estado de una no reemplaza a la otra

#### Scenario: Reporte final coherente con el vivo

- **WHEN** la corrida termina y llega el reporte final
- **THEN** los ids del reporte coinciden con los ids mostrados en vivo y el resumen cuantifica los mismos resultados

### Requirement: Evidencias identificadas por proyecto

Las evidencias publicadas SHALL incluir el proyecto en su nombre y en su manifiesto, y la galería SHALL mostrar también las evidencias de corridas ejecutadas por un agente remoto. Las descripciones recolectadas por el agente SHALL conservarse tras una actualización del catálogo.

#### Scenario: Captura de un test con proyecto

- **WHEN** un test falla o la política de captura genera una imagen en el proyecto seleccionado
- **THEN** la evidencia publicada muestra el proyecto en su nombre y aparece en la galería sin sobrescribir la de otro proyecto

#### Scenario: Corrida del agente remoto

- **WHEN** una corrida se ejecuta en la workstation asignada al perfil
- **THEN** sus imágenes y reportes aparecen en la galería y sus descripciones siguen disponibles tras «Actualizar»

#### Scenario: Límite de tamaño de evidencias alcanzado

- **WHEN** el tamaño de las evidencias supera el límite configurado
- **THEN** la interfaz avisa de los archivos descartados en lugar de mostrar una corrida aparentemente completa

### Requirement: Alcance de las programaciones y del estado de carga

Las programaciones SHALL reenviar proyecto, filtro de tests y workers con el mismo significado que una ejecución manual. Mientras el catálogo se está recolectando, la interfaz SHALL mostrar un estado informativo que no bloquea el resto de la página.

#### Scenario: Programación con proyecto

- **WHEN** se crea o ejecuta una programación con un proyecto y un conjunto de tests
- **THEN** la corrida resultante usa ese proyecto y ese filtro, igual que la ejecución manual

#### Scenario: Recolección en curso

- **WHEN** el catálogo está siendo recolectado y tarda varios segundos
- **THEN** la interfaz muestra un indicador de carga con texto explicativo y los demás módulos siguen interactivos
