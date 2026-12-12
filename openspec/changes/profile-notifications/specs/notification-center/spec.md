# Spec Delta

## Purpose

Definir la experiencia de centro de notificaciones en la interfaz: campana con contador de no leídas, panel desplegable con el historial y sus acciones de lectura, actualización en tiempo real y switches de configuración en Ajustes.

## ADDED Requirements

### Requirement: Campana de notificaciones en la cabecera

La cabecera SHALL mostrar un icono `Bell` accesible que abra el panel de notificaciones. Cuando existan notificaciones no leídas, la campana MUST mostrar un badge numérico con el total de no leídas; con cero no leídas, el badge MUST ocultarse.

#### Scenario: Hay notificaciones no leídas

- **WHEN** el perfil tiene al menos una notificación no leída
- **THEN** la campana muestra un badge con la cantidad de no leídas

#### Scenario: Todas leídas

- **WHEN** todas las notificaciones del perfil están leídas
- **THEN** la campana no muestra badge

#### Scenario: Perfil sin notificaciones

- **WHEN** el perfil no tiene notificaciones
- **THEN** la campana se muestra sin badge y el panel presenta un estado vacío

### Requirement: Panel de notificaciones

El panel SHALL abrirse como popover desde la campana y listar las notificaciones de la más reciente a la más antigua, en una zona con scroll vertical cuando el contenido exceda el alto disponible. Cada entrada MUST mostrar el título, la fecha o el tiempo relativo y un icono acorde a su severidad (`info`, `warning`, `error`). Las entradas no leídas MUST distinguirse visualmente con un fondo atenuado respecto de las leídas.

#### Scenario: Apertura del panel

- **WHEN** el usuario activa la campana
- **THEN** se muestra el popover con las notificaciones del perfil activo ordenadas por fecha descendente

#### Scenario: Lista extensa

- **WHEN** la cantidad de notificaciones supera el alto del panel
- **THEN** la lista permite desplazamiento vertical sin desbordar el popover

#### Scenario: Severidades

- **WHEN** el panel muestra notificaciones de severidades distintas
- **THEN** cada entrada usa el icono correspondiente a su severidad

### Requirement: Acciones de lectura en el panel

Cada entrada no leída SHALL poder marcarse como leída al seleccionarla. El panel MUST ofrecer una acción para marcar todas las notificaciones como leídas, deshabilitada o ausente cuando no haya no leídas. Tras marcar, el contador de la campana y los estilos de las entradas MUST actualizarse sin recargar la página.

#### Scenario: Marcar una entrada

- **WHEN** el usuario selecciona una notificación no leída
- **THEN** la notificación queda leída, deja el fondo atenuado y el contador disminuye

#### Scenario: Marcar todas

- **WHEN** el usuario activa "marcar todas como leídas" con notificaciones pendientes
- **THEN** todas quedan leídas y el badge desaparece

#### Scenario: Error al marcar

- **WHEN** la operación de marcado falla
- **THEN** el sistema informa el error y mantiene el estado previo de las notificaciones

### Requirement: Actualización reactiva del centro de notificaciones

El centro de notificaciones SHALL actualizar sus datos sin intervención del usuario mediante consulta periódica y mediante el evento `notification:new` del perfil activo. Al cambiar de perfil activo, la lista y el contador MUST corresponder al nuevo perfil y MUST NOT mostrar datos del anterior.

#### Scenario: Notificación en tiempo real

- **WHEN** llega el evento `notification:new` para el perfil activo
- **THEN** el panel y el badge reflejan la nueva notificación

#### Scenario: Cambio de perfil

- **WHEN** el usuario cambia el perfil activo
- **THEN** la campana y el panel muestran únicamente las notificaciones del nuevo perfil

### Requirement: Configuración de notificaciones en Ajustes

La vista Ajustes > Proyecto SHALL incluir una sección "Notificaciones" con switches para `enabled`, `docs` y `testFailures`. Los switches MUST reflejar la configuración guardada del perfil y sus cambios MUST persistirse junto con el guardado de la configuración del proyecto, respetando la validación de la API.

#### Scenario: Leer la configuración actual

- **WHEN** se abre Ajustes > Proyecto para un perfil con notificaciones configuradas
- **THEN** los switches muestran los valores guardados del perfil

#### Scenario: Guardar cambios

- **WHEN** el usuario cambia un switch y guarda la configuración
- **THEN** la API persiste el objeto de notificaciones y el formulario refleja la respuesta guardada

#### Scenario: Error de guardado

- **WHEN** el guardado de la configuración falla
- **THEN** el sistema informa el error y no presenta los cambios como aplicados
