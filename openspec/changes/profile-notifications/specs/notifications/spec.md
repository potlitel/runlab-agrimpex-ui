# Spec Delta

## Purpose

Definir el comportamiento de las notificaciones por perfil: persistencia en filesystem, consulta y marcado de lectura vía API, entrega en tiempo real a la sala del perfil, detección de documentación nueva y control por configuración del perfil.

## ADDED Requirements

### Requirement: Persistencia de notificaciones por perfil

El sistema SHALL almacenar las notificaciones en un archivo JSON dentro del directorio del perfil, sin base de datos. Cada notificación MUST tener identificador único, tipo, severidad, título, cuerpo opcional, estado de lectura y fecha de creación. El historial SHALL limitarse a una cantidad máxima de entradas, descartando las más antiguas.

#### Scenario: Primera notificación de un perfil

- **WHEN** se crea una notificación para un perfil que todavía no tiene archivo de notificaciones
- **THEN** el sistema crea el archivo del perfil con esa notificación como única entrada no leída

#### Scenario: Historial acotado

- **WHEN** se supera el máximo de notificaciones guardadas
- **THEN** el sistema conserva las más recientes y descarta las más antiguas

#### Scenario: Archivo corrupto o ilegible

- **WHEN** el archivo de notificaciones existe pero no puede parsearse
- **THEN** el sistema responde con una lista vacía en lugar de fallar y no sobrescribe el archivo hasta la siguiente escritura

### Requirement: Aislamiento de notificaciones entre perfiles

El sistema SHALL devolver y modificar únicamente las notificaciones del perfil resuelto para la petición. Ninguna operación MUST permitir leer, marcar o enumerar notificaciones de otro perfil.

#### Scenario: Consulta con dos perfiles

- **WHEN** el perfil A consulta sus notificaciones mientras el perfil B tiene notificaciones propias
- **THEN** la respuesta contiene solo notificaciones del perfil A

#### Scenario: Marcado de una notificación ajena

- **WHEN** se intenta marcar como leída una notificación que no pertenece al perfil resuelto
- **THEN** el sistema responde con error de no encontrado y no modifica ningún archivo

### Requirement: Consulta de notificaciones del perfil

`GET /api/notifications` SHALL devolver las notificaciones del perfil ordenadas por fecha de creación descendente, junto con el total y la cantidad de no leídas.

#### Scenario: Listado ordenado

- **WHEN** el perfil tiene notificaciones con fechas distintas
- **THEN** la respuesta las devuelve de la más reciente a la más antigua e informa el total de no leídas

#### Scenario: Perfil sin notificaciones

- **WHEN** el perfil no tiene notificaciones
- **THEN** la respuesta es exitosa, con lista vacía y contador de no leídas en cero

### Requirement: Marcado de lectura

`PATCH /api/notifications/:id/read` SHALL marcar como leída una notificación del perfil y devolver la notificación actualizada. `POST /api/notifications/read-all` SHALL marcar todas las notificaciones del perfil como leídas y devolver cuántas cambiaron.

#### Scenario: Marcar una notificación

- **WHEN** se marca como leída una notificación existente y no leída
- **THEN** la notificación queda leída y la respuesta refleja el nuevo estado

#### Scenario: Marcar una notificación ya leída

- **WHEN** se marca como leída una notificación que ya estaba leída
- **THEN** la operación es idempotente y no genera error

#### Scenario: Identificador inexistente

- **WHEN** se marca como leída una notificación que no existe en el perfil
- **THEN** el sistema responde con error de no encontrado

#### Scenario: Marcar todas

- **WHEN** el perfil tiene notificaciones no leídas y se solicita marcar todas
- **THEN** todas quedan leídas y el contador de no leídas pasa a cero

### Requirement: Entrega en tiempo real por sala de perfil

Al crear una notificación, el sistema SHALL emitir el evento `notification:new` a la sala `profile:<id>` del perfil destinatario, con el contenido de la notificación recién creada. El evento MUST NOT difundirse a salas de otros perfiles ni de forma global.

#### Scenario: Cliente conectado al perfil

- **WHEN** se crea una notificación para un perfil con un cliente conectado a su sala
- **THEN** ese cliente recibe `notification:new` con la notificación creada

#### Scenario: Cliente de otro perfil

- **WHEN** se crea una notificación para el perfil A mientras un cliente está en la sala del perfil B
- **THEN** el cliente del perfil B no recibe el evento

### Requirement: Detección de documentación nueva

El sistema SHALL escanear periódicamente la raíz de documentación del perfil, resuelta como `docsPath` configurado o `<projectPath>/docs`, y SHALL crear una notificación de tipo `docs_new` por cada archivo Markdown nuevo detectado. La primera exploración de un perfil SHALL establecer la línea base sin generar notificaciones retroactivas.

#### Scenario: Archivo Markdown nuevo

- **WHEN** aparece un archivo `.md` que no estaba en la línea base del perfil
- **THEN** se crea una notificación `docs_new` con el nombre y la ruta relativa del documento y se emite `notification:new`

#### Scenario: Inicio del watcher con documentación existente

- **WHEN** el watcher comienza a observar un perfil que ya tiene documentos
- **THEN** esos documentos se registran como línea base y no generan notificaciones

#### Scenario: Documentación no disponible

- **WHEN** el perfil no tiene proyecto configurado, la raíz de docs no existe o no es legible
- **THEN** el watcher omite el perfil sin crear notificaciones ni errores fatales, y reintenta en el siguiente ciclo

#### Scenario: Mismo archivo detectado dos veces

- **WHEN** un archivo ya notificado permanece en la raíz de documentación
- **THEN** no se crea una segunda notificación para ese archivo

### Requirement: Configuración de notificaciones del perfil

La configuración del perfil SHALL aceptar un objeto `notifications` con los campos booleanos `enabled`, `docs` y `testFailures`. La API MUST validar los tipos, completar los campos ausentes con valores por defecto y conservar los valores previos cuando el campo no se envía. Con `enabled` en falso, el sistema MUST NOT crear notificaciones automáticas para ese perfil.

#### Scenario: Guardado parcial

- **WHEN** se guarda la configuración enviando solo `notifications.docs`
- **THEN** `enabled` y `testFailures` conservan sus valores previos o sus defaults

#### Scenario: Valor no booleano

- **WHEN** se envía un valor no booleano en un campo de `notifications`
- **THEN** la API responde con error de validación y no persiste el cambio

#### Scenario: Notificaciones deshabilitadas

- **WHEN** el perfil tiene `notifications.enabled` en falso y aparece un documento nuevo
- **THEN** no se crea ninguna notificación

#### Scenario: Fuente de documentación deshabilitada

- **WHEN** `notifications.enabled` es verdadero y `notifications.docs` es falso
- **THEN** el watcher no genera notificaciones de documentación
