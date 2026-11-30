# Spec Delta

## Purpose

Orienta a los operadores nuevos del dashboard QA mediante un recorrido breve anclado a controles reales, con activación única, reingreso manual y ayuda contextual que no interrumpe el trabajo.

## ADDED Requirements

### Requirement: Secuencia «Primeros pasos» anclada a controles reales

El sistema SHALL ofrecer un recorrido de cinco pasos que señalan, en este orden, el selector de perfil activo, la actualización del catálogo de specs, la configuración de corrida, el estado de Docker/agente y el historial de reportes. Cada paso SHALL mostrar su posición en la secuencia y una explicación breve del concepto, y SHALL enlazar a las guías `/live-flow` y `/agent-flow` cuando corresponda en lugar de repetir su contenido.

#### Scenario: Inicio del recorrido desde el encabezado

- **WHEN** el usuario activa «Primeros pasos» desde el encabezado
- **THEN** aparece el primer paso señalando el selector de perfil activo con el texto «Paso 1 de 5» y una explicación del perfil como contexto global

#### Scenario: Avance a un paso en otra vista

- **WHEN** el usuario pulsa «Siguiente» en un paso cuyo objetivo está en otra ruta
- **THEN** el sistema navega a esa ruta, señala el control correspondiente y actualiza el contador sin perder los pasos ya vistos

#### Scenario: Paso de Docker sin agente conectado

- **WHEN** el recorrido llega al paso de Docker y el agente de la workstation no está conectado
- **THEN** el paso explica la dependencia del agente y ofrece el enlace a `/agent-flow`, sin afirmar que la ejecución remota está disponible

### Requirement: Activación única y reingreso manual

El sistema SHALL iniciar el recorrido automáticamente como máximo una vez por versión del recorrido en el navegador, y SHALL mantener disponible «Ver de nuevo» en el encabezado para cualquier perfil activo. El cambio de perfil SHALL NO reiniciar automáticamente un recorrido ya mostrado. El estado del marcador SHALL ser local al navegador y no SHALL enviarse al API.

#### Scenario: Primera visita

- **WHEN** un usuario abre el dashboard por primera vez con un perfil activo y la interfaz está lista
- **THEN** el recorrido se inicia automáticamente en el primer paso y el marcador de la versión queda registrado al completarlo o al omitirlo

#### Scenario: Recarga después de omitirlo

- **WHEN** el usuario omite el recorrido y recarga la página
- **THEN** el recorrido no se inicia automáticamente

#### Scenario: Reingreso manual

- **WHEN** el usuario pulsa «Ver de nuevo» desde el encabezado
- **THEN** el recorrido comienza desde el primer paso aunque ya exista un marcador de visto

#### Scenario: Cambio de perfil activo

- **WHEN** el usuario cambia el perfil activo después de haber visto el recorrido
- **THEN** el recorrido no se inicia de nuevo de forma automática

### Requirement: Recorrido no bloqueante con salida explícita

El recorrido SHALL NO usar un backdrop modal: el objetivo SHALL resaltarse sin impedir la interacción con el resto de la interfaz. El usuario SHALL poder cerrarlo con `Escape`, con «Omitir» o haciendo clic fuera del popover, y el cierre SHALL NO navegar ni modificar la configuración de corrida.

#### Scenario: Cerrar con teclado

- **WHEN** el usuario pulsa `Escape` durante cualquier paso
- **THEN** el recorrido se cierra, el foco vuelve al control que lo inició y no se produce ninguna navegación

#### Scenario: Interactuar durante el recorrido

- **WHEN** el usuario edita un campo de la configuración de corrida mientras un paso está visible
- **THEN** el campo conserva su valor y el recorrido permanece visible sin capturar ni revertir la edición

#### Scenario: Clic fuera del popover

- **WHEN** el usuario hace clic en una zona distinta del popover del paso
- **THEN** el recorrido se cierra sin aplicar cambios a la corrida ni a los filtros de la vista

### Requirement: Continuidad ante cambios de contexto

Cuando el objetivo de un paso deja de estar disponible por navegación, cambio de perfil o estado de carga, el sistema SHALL NO dejar un resaltado vacío: SHALL esperar a que reaparezca, reposicionarse o cerrar el recorrido de forma limpia. Los pasos ya completados SHALL conservarse durante el cambio de ruta.

#### Scenario: Objetivo ausente al cambiar de ruta

- **WHEN** el usuario navega manualmente a otra vista mientras un paso está activo
- **THEN** el resaltado desaparece y el recorrido ofrece reanudarse en la nueva vista o cerrarse, sin señalar un elemento inexistente

#### Scenario: Cambio de perfil durante el recorrido

- **WHEN** el perfil activo cambia mientras el recorrido está abierto
- **THEN** el recorrido se cierra sin reaparecer automáticamente y los pasos ya vistos quedan registrados

### Requirement: Accesibilidad y movimiento reducido

El recorrido SHALL ser navegable con teclado, SHALL mantener el foco dentro del popover mientras esté abierto y SHALL exponer el contador de pasos y el texto de ayuda a tecnologías de asistencia. Con `prefers-reduced-motion: reduce`, el sistema SHALL mostrar los pasos sin animaciones de desplazamiento.

#### Scenario: Navegación por teclado

- **WHEN** el usuario usa `Tab` y `Enter` dentro del popover del recorrido
- **THEN** puede avanzar, retroceder, omitir y cerrar sin usar el ratón, y el foco permanece en el recorrido hasta cerrarlo

#### Scenario: Preferencia de movimiento reducido

- **WHEN** el sistema operativo declara `prefers-reduced-motion: reduce`
- **THEN** los pasos aparecen sin animaciones de desplazamiento, conservando el resaltado, el texto y el contador

### Requirement: Ayuda contextual complementaria

Los campos con reglas no evidentes de la configuración de corrida SHALL ofrecer ayuda en línea al abrir su icono de ayuda, sin iniciar ni duplicar el recorrido. Esa ayuda SHALL explicar la prioridad entre «archivo `.env`» y «perfil guardado» como fuentes de entorno.

#### Scenario: Ayuda sobre fuentes de entorno

- **WHEN** el usuario abre el icono de ayuda junto a la fuente de entorno en la configuración de corrida
- **THEN** aparece un popover con el orden de prioridad y el recorrido no se inicia

#### Scenario: Ayuda con el recorrido abierto

- **WHEN** el usuario abre una ayuda en línea mientras el recorrido está visible
- **THEN** ambas ayudas pueden mostrar su contenido sin bloquearse mutuamente y sin duplicar el mismo texto
