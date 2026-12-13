# Spec Delta

## Purpose

Define el comportamiento de renderizado del visor Markdown compartido: diagramas Mermaid como gráficos, resolución de imágenes relativas según el origen del documento, acabado visual de notas y tablas, y carga diferida de imágenes y diagramas, sin debilitar el render seguro existente.

## ADDED Requirements

### Requirement: Diagramas Mermaid renderizados como gráficos

El visor SHALL interceptar los bloques de código `language-mermaid` y mostrarlos como diagrama renderizado, no como código crudo; MUST aplicar el tema claro u oscuro vigente y re-renderizar al cambiar el tema o el contenido; MUST no ejecutar scripts ni insertar HTML del documento al renderizar.

#### Scenario: Diagrama Mermaid válido

- **WHEN** el `.md` contiene un bloque ` ```mermaid ` con sintaxis válida
- **THEN** el visor muestra el gráfico renderizado en lugar de su código fuente, con colores legibles en el tema activo

#### Scenario: Diagrama Mermaid inválido o librería no disponible

- **WHEN** la definición de un bloque Mermaid es inválida o el renderizado falla
- **THEN** el visor muestra el código fuente del bloque dentro de un bloque de código legible y el resto del documento sigue visible sin romperse

#### Scenario: Cambio de tema claro/oscuro

- **WHEN** el usuario cambia el tema de la aplicación con un diagrama Mermaid visible
- **THEN** el diagrama se re-renderiza con la paleta del nuevo tema sin recargar el documento ni perder el scroll del visor

### Requirement: Resolución de imágenes relativas según el origen

El visor SHALL resolver las rutas relativas de imagen contra la carpeta del `.md` abierto y el endpoint de assets de su origen: Docs y README de proyecto vía `GET /api/tests/assets/<ruta-relativa-al-projectPath>` y reportes vía `GET /api/reports/:id/assets/*`; MUST preservar `alt` y `title`; MUST dejar intactas las URLs externas `http(s)` y las rutas ya absolutas.

#### Scenario: Imagen relativa en un documento de Docs

- **WHEN** un `.md` de `/docs` en `guia/uso.md` contiene `![img](evidencia/listado.png)`
- **THEN** la imagen se carga desde `GET /api/tests/assets/<raíz-de-docs>/guia/evidencia/listado.png` del perfil activo y se muestra con sus clases de presentación

#### Scenario: Imagen relativa en el README del proyecto

- **WHEN** el `README.md` de la raíz del proyecto contiene `![img](terminal-inventory-evidence/listado.png)`
- **THEN** la imagen se carga desde `GET /api/tests/assets/terminal-inventory-evidence/listado.png` del perfil activo

#### Scenario: Imagen relativa en un reporte Markdown

- **WHEN** un reporte con `assetPath` `markdown/informe.md` contiene `![img](capturas/a.png)` y el asset existe en el reporte
- **THEN** la imagen se carga desde `GET /api/reports/:id/assets/markdown/capturas/a.png`

#### Scenario: Imagen externa o ruta ya absoluta

- **WHEN** el `.md` referencia `https://ejemplo.com/a.png` o una ruta que ya empieza por `/`
- **THEN** el `src` se usa sin prefijo ni endpoint de assets, conservando `alt` y `title`

### Requirement: Protección de rutas de imagen

La resolución SHALL rechazar rutas que escapan de la raíz permitida (`. .`, absolutas, NUL, esquemas `javascript:`/`data:`/`vbscript:`/`file:` o protocol-relative `//`) en cliente y servidor; el endpoint MUST verificar contención por `realpath`, servir solo imágenes regulares de extensiones permitidas y operar scopeado por perfil, sin revelar rutas fuera de la raíz.

#### Scenario: Intentar escapar de la raíz desde el Markdown

- **WHEN** un `.md` referencia `../../secreto.png`, `/etc/passwd.png` o una URL con esquema peligroso
- **THEN** la imagen no se carga desde ningún endpoint de assets, no se lee ningún archivo fuera de la raíz y el resto del documento sigue legible

#### Scenario: Archivo no-imagen o inexistente vía endpoint

- **WHEN** se solicita vía `GET /api/tests/assets/*` un archivo `.txt`, `.env`, un directorio o una ruta inexistente
- **THEN** el endpoint responde error sin cuerpo del archivo y la interfaz muestra el `alt` de la imagen sin romper el documento

#### Scenario: Symlink que sale de la raíz

- **WHEN** una imagen dentro de la raíz es un symlink cuyo destino resuelve fuera del `projectPath` del perfil
- **THEN** el endpoint rechaza la petición y no sirve el destino

### Requirement: Acabado visual de notas y tablas

El visor SHALL presentar los blockquotes como notas con fondo `muted` semitransparente, borde izquierdo `primary` de 4px, padding y sin comillas decorativas, y las tablas con bordes sutiles, cabecera con fondo `muted`, celdas con padding y scroll horizontal cuando no caben, en tema claro y oscuro.

#### Scenario: Nota con blockquote

- **WHEN** el documento contiene un blockquote, incluidas variantes de aviso habituales (`> [!NOTE]`, `> Nota:`)
- **THEN** se muestra como una nota destacada con borde izquierdo primario y fondo suave, legible en claro y oscuro, sin comillas tipográficas decorativas

#### Scenario: Tabla GFM ancha

- **WHEN** el documento contiene una tabla con celdas cuyo contenido no cabe en el ancho del visor
- **THEN** la tabla conserva bordes y cabecera diferenciada, las celdas mantienen su padding y aparece scroll horizontal sin deformar el resto del documento

### Requirement: Carga diferida de imágenes y diagramas

El visor SHALL cargar las imágenes con `loading="lazy"` y clases `rounded-lg shadow-md max-w-full h-auto`, y SHALL cargar el renderizador de diagramas solo cuando el documento contiene bloques Mermaid, renderizando cada diagrama después del montaje en el DOM y limpiando el estado al cambiar de documento, contenido o tema.

#### Scenario: Documento largo sin Mermaid

- **WHEN** se abre un `.md` grande sin bloques Mermaid, con varias imágenes
- **THEN** las imágenes se piden de forma diferida al acercarse a la zona visible y no se descarga el renderizador de diagramas

#### Scenario: Documento con Mermaid y cambio de documento

- **WHEN** se abre un documento con Mermaid y luego se abre otro distinto en el mismo visor
- **THEN** cada diagrama se renderiza tras montarse, sin restos visuales ni identificadores duplicados del documento anterior
