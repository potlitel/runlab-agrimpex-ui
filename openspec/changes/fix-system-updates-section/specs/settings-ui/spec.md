# Spec Delta

## Purpose

Define el comportamiento de la sección Sistema de Ajustes: consulta y refresco del estado de actualizaciones, ejecución autorizada, presentación de resultados y bitácora persistida de eventos del sistema.

## ADDED Requirements

### Requirement: Refresco visible del estado de actualizaciones

La UI SHALL consultar `GET /system/updates` al abrir la sección y al pulsar «Actualizar», y SHALL mostrar una consulta en curso y deshabilitar el botón mientras haya una petición pendiente.

#### Scenario: Consulta inicial

- **WHEN** el usuario abre la sección Sistema
- **THEN** la UI muestra «Consultando estado…» hasta recibir la respuesta y no presenta un estado de habilitación definitivo

#### Scenario: Refresco manual

- **WHEN** el usuario pulsa «Actualizar»
- **THEN** el icono gira, el botón queda deshabilitado mientras se ejecuta la consulta y se vuelve a habilitar al terminar, con o sin error

### Requirement: Estado de habilitación sin ambigüedad

La UI SHALL representar la actualización remota con tres estados observables —consultando, habilitada y deshabilitada— y MUST NOT presentar como deshabilitada una respuesta que todavía no se recibió.

#### Scenario: Backend habilitado

- **WHEN** la respuesta de estado indica `enabled: true`
- **THEN** la UI muestra «Actualización remota habilitada»

#### Scenario: Backend deshabilitado

- **WHEN** la respuesta de estado indica `enabled: false`
- **THEN** la UI muestra «Actualización remota deshabilitada» junto con la indicación de que se requiere `UPDATE_TOKEN`

#### Scenario: Estado todavía desconocido

- **WHEN** la consulta está en curso o falló sin respuesta previa
- **THEN** la UI muestra un estado de consulta o error, nunca «deshabilitada» como si fuera un dato confirmado

### Requirement: Vista legible del estado por repositorio

La UI SHALL mostrar por repositorio la etiqueta, rama, commit actual, commits pendientes por detrás y por delante, archivos locales modificados y estado de error o actualización, y SHALL ofrecer el JSON crudo en un detalle expandible para diagnóstico.

#### Scenario: Repositorio con actualizaciones pendientes

- **WHEN** un repositorio reporta `behind` mayor que cero
- **THEN** la UI lo presenta como pendiente de actualización e indica cuántos commits faltan

#### Scenario: Repositorio con cambios locales

- **WHEN** un repositorio reporta archivos rastreados modificados (`dirty` mayor que cero)
- **THEN** la UI advierte que la actualización puede rechazarse hasta resolverlos

#### Scenario: Repositorio inválido o con error

- **WHEN** un repositorio reporta `ok: false` o un `error`
- **THEN** la UI muestra el motivo del error sin romper el resto de la lista

#### Scenario: Campos desconocidos en la respuesta

- **WHEN** un repositorio incluye campos no contemplados por el contrato
- **THEN** la UI mantiene la vista legible con los campos conocidos y permite ver el JSON crudo completo

### Requirement: Ejecución de actualización y resultado visible

La UI SHALL enviar el token a `POST /system/update`, SHALL impedir el envío mientras la operación está en curso o el token está vacío, y SHALL presentar el resultado de la respuesta (`success`, `error`, `disabled` y `results`) como resumen visible además de los eventos en vivo.

#### Scenario: Actualización exitosa

- **WHEN** la API responde `success: true` con `results`
- **THEN** la UI muestra un resumen indicando qué repositorios se actualizaron y cuáles quedaron sin cambios, y limpia el token del formulario

#### Scenario: Resultado recibido sin socket

- **WHEN** la operación termina y el socket no entrega eventos
- **THEN** la UI sigue mostrando el resultado a partir de la respuesta HTTP

#### Scenario: Rechazo por token inválido o función deshabilitada

- **WHEN** la API responde `401` o `503` con `error` o `disabled`
- **THEN** la UI muestra el motivo, conserva el token para reintentar y vuelve a habilitar el formulario

### Requirement: Bitácora persistida de eventos del sistema

El backend SHALL anexar cada evento `system:update` a un archivo JSONL bajo `RUNLABQA_DATA_DIR`, SHALL exponer la lectura acotada de los eventos más recientes y SHALL permitir su limpieza únicamente con un `UPDATE_TOKEN` válido.

#### Scenario: Persistencia entre reinicios

- **WHEN** ocurren eventos de actualización y el proceso de la API se reinicia
- **THEN** `GET /system/update-log` devuelve los eventos persistidos más recientes, hasta el límite configurado

#### Scenario: Limpieza autorizada

- **WHEN** se solicita `DELETE /system/update-log` con el token correcto
- **THEN** el backend vacía la bitácora y responde con la operación confirmada

#### Scenario: Limpieza no autorizada

- **WHEN** se solicita la limpieza sin token, con token inválido o sin `UPDATE_TOKEN` configurado
- **THEN** el backend responde `401` o `503` y conserva la bitácora intacta

#### Scenario: Crecimiento acotado

- **WHEN** la bitácora supera el límite de entradas o tamaño definido
- **THEN** el backend descarta los eventos más antiguos y conserva los más recientes

### Requirement: Historial de eventos en la UI

La UI SHALL cargar la bitácora persistida al abrir la sección, fusionarla con los eventos recibidos por socket, deduplicar repeticiones, ordenarla por fecha y conservar los últimos 200 eventos.

#### Scenario: Historial tras recargar o cambiar de pestaña

- **WHEN** el usuario vuelve a la sección después de recargar o de cambiar de pestaña
- **THEN** la UI muestra los eventos persistidos además de los nuevos eventos en vivo

#### Scenario: Evento duplicado

- **WHEN** el mismo evento llega por historial y por socket, o el socket lo repite
- **THEN** la UI lo muestra una sola vez

#### Scenario: Limpiar la bitácora

- **WHEN** el usuario pulsa «Limpiar» con un token válido
- **THEN** la UI elimina la bitácora persistida y la vista local, y confirma la operación

#### Scenario: Limpiar sin token

- **WHEN** no hay token ingresado o la API rechaza la limpieza
- **THEN** la UI mantiene los eventos visibles, informa el motivo y no simula una limpieza exitosa

#### Scenario: API sin endpoints de bitácora

- **WHEN** la API responde error o no implementa `/system/update-log`
- **THEN** la UI sigue mostrando los eventos en vivo, avisa que el historial no está disponible y deshabilita la limpieza persistida

### Requirement: Fallo de consulta sin bloquear la actualización

Si `GET /system/updates` falla, la UI SHALL mostrar el error y mantener disponible el formulario de token y ejecución, conservando el último estado conocido cuando exista.

#### Scenario: Error de consulta con datos previos

- **WHEN** falla un refresco después de haber obtenido estado
- **THEN** la UI muestra el error junto al último estado conocido y permite reintentar

#### Scenario: Error de consulta sin datos previos

- **WHEN** falla la primera consulta de estado
- **THEN** la UI muestra el error, el estado queda como desconocido y el formulario de actualización sigue habilitado
