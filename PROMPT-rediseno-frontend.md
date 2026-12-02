# Prompt: rediseño del frontend de DGDRyA con el estilo de DGD y Dirr-Uni-Especiales

> Pegá todo lo que sigue, desde la línea de las skills, en una sesión nueva de Claude Code abierta en
> `C:\Users\flavi\OneDrive\Escritorio\delitos-rurales-proyecto`.

---

/emil-design-eng /impeccable init /ui-ux-pro-max:ui-ux-pro-max /frontend-design:frontend-design

Rediseñá el frontend del **Sistema Operativo DGDRyA** (Dirección General de Delitos Rurales y
Ambientales, Policía de Tucumán): registro de procedimientos y hechos denunciados, mapa delictivo,
libro operativo, matriz estadística mensual y catálogos. Tiene que quedar como parte de la **misma
familia visual** que los otros dos sistemas de la institución:

- **DIGEDROP** (`C:\Users\flavi\OneDrive\Escritorio\DGD`).
- **Operativo Lapacho** (`C:\Users\flavi\OneDrive\Escritorio\Dirr-Uni-Especiales\lapacho-operativo\frontend`).

Los dos usan el mismo sistema visual, la "consola operativa" del `kit-estilo-lapacho`: seria,
precisa, institucional, con temas elegibles y mucho movimiento. Quien conozca esos dos sistemas tiene
que abrir este y reconocerlo al instante. Tomá vos las decisiones de detalle y no me presentes menús
de opciones. Si algo de verdad me toca decidir, preguntame una sola vez.

## Fuentes de verdad (leelas completas antes de tocar código)

1. **El kit:** `C:\Users\flavi\OneDrive\Escritorio\Dirr-Uni-Especiales\kit-estilo-lapacho\`.
   - `DESIGN.md`: sus valores (colores, tipografía, medidas, curvas, duraciones, prohibiciones de §1)
     ganan sobre cualquier costumbre tuya o del proyecto.
   - `tokens.css`: los tokens de los temas.
   - `fonts/`: Public Sans autoalojada.
   - `INSTRUCCION.md`: el procedimiento general para aplicar el kit a otro sistema.
   - `referencia/`: la implementación original, en React + CSS plano. `global.css` tiene los
     componentes. `Motion.jsx`, `ThemeSwitcher.jsx`, `useTheme.js` e `index.html` tienen los temas,
     el script anti-destello y las animaciones.
2. **DIGEDROP como precedente de adaptación.** Es el caso más parecido a este: una Dirección General
   de la misma policía, con mapa, carga de procedimientos y cuadros estadísticos. Leé:
   - `DGD/DESIGN.md`, sobre todo la **§8 "Aplicación en DIGEDROP"**.
   - `DGD/PRODUCT.md`.
   - `DGD/src/tokens.css`, `DGD/src/styles.css`, `DGD/src/components/Motion.jsx` y `DGD/src/theme/`.
   - `DGD/index.html`.

   Copiá sus decisiones cuando apliquen acá:
   - El tema "Escudo" con los colores institucionales.
   - El filtro del mapa solo en la capa de calles.
   - Los acordeones que no desmontan los campos.
   - `--field-line` para el contraste de los campos.
   - El contenido a todo el ancho.
3. **El escudo de la DGDRyA ya está dentro del proyecto**, en la carpeta `escudo/` de la raíz.
   Todavía no está en git.
   - `escudo/Diseño sin título (1).png` es la versión con fondo transparente (RGBA). Usá esa en toda
     la app.
   - `escudo/Diseño sin título.png` es la misma con fondo blanco opaco.

   **Sus colores definen el tema por defecto** (ver "Temas", más abajo). Las dos imágenes pesan unos
   3 MB y miden 2048 px. Los originales quedan en `escudo/`. Generá versiones livianas en `public/`:
   - `escudo-dgdrya.webp`, de 512 px (con fallback PNG si hace falta).
   - Un favicon de 32 px y un `apple-touch-icon` de 180 px, como DGD.

   Para generarlas usá una herramienta que ya tengas: no agregues dependencias al proyecto para
   esto. El escudo va **sin filtros ni desaturar** (como en DGD).

## Qué es este sistema (lo que encontré al revisarlo)

- **Stack.** React 18 + TypeScript + Vite 6 + **Tailwind 3**, con Leaflet, lucide-react y xlsx. El
  backend es Express + SQLite en `server/` y **no se toca**.
- **Sin router.** `src/App.tsx` cambia de módulo con el estado `modulo`. Los módulos son `MAPA`,
  `CARGA`, `LIBRO`, `ESTADISTICAS` y `CATALOGOS`. No agregues react-router: conservá ese estado y su
  forma de pasar datos entre módulos:
  - `focoMapa`.
  - `borradorMapa`.
  - `registroEditar`.
  - `refreshTrigger`.
- **Pantallas** (en `src/components/`):

  | Archivo | Qué es |
  | --- | --- |
  | `MapaOperativo.tsx` | La pantalla principal. Mapa con filtros, heatmap, pines por tipificación y alta por clic. |
  | `FormularioProcedimiento.tsx` | Formulario largo, de unas 1500 líneas. Cabecera con Ley 26.735 y ubicación. Bloques dinámicos de Secuestros, Allanamientos, Personas, Vehículos y Animales. |
  | `LibroRegistroOperativo.tsx` | Listado con filtros y acciones (ver, editar, ver en mapa). |
  | `MatrizEstadisticas.tsx` | Matriz mensual ancha. Ciclo noviembre–octubre o año calendario. Exporta a xlsx y csv. |
  | `AdministracionCatalogos.tsx` | Alta y baja de dependencias, tipificaciones (con vista previa del pin), categorías y unidades. |
  | `ModalDetalleProcedimiento.tsx` | La ficha completa, con cambio de estado, eliminar y ver en mapa. |
  | `ModalCargaRapidaMapa.tsx` | Carga rápida desde un clic en el mapa. |
  | `SelectorMapaUbicacion.tsx` | Selector de ubicación dentro del formulario. |

- **Estilos actuales.**
  - `tailwind.config.js` tiene las paletas `policial` y `rural`, con Inter y JetBrains Mono.
  - `src/index.css` tiene los ajustes de Leaflet, el pulso de los pines y el scrollbar.
  - Hay unas **800 clases de color fijas** (`slate-*`, `blue-*`, etc.) y 26 usos de `font-mono`.
- **Autenticación sin pantalla.**
  - El backend exige sesión en `/api/config`, `/api/catalogos`, `/api/procedimientos` y
    `/api/estadisticas`. Las escrituras de catálogos exigen el rol ADMIN.
  - `src/services/api.ts` ya tiene `login`, `logout`, `me` y `cambiarPassword`. En un 401 emite el
    evento `dgdrya:sesion-expirada`.
  - Pero **no hay pantalla de login** ni nadie escucha ese evento. Hoy la app arranca en "Error HTTP
    401".
- **Otras APIs sin pantalla.** `listarUsuarios`/`crearUsuario` y `getAjustes`/Google Maps tienen API
  pero no tienen pantalla.
- **Errores y confirmaciones.** Hay 3 `alert()`/`confirm()`.

## Qué se conserva

- **Tailwind.** No migres a CSS plano, CSS-in-JS ni otro framework. Traducí el kit así:
  - Los tokens van como variables CSS globales, en `src/styles/tokens.css`, importado desde
    `index.css`.
  - `tailwind.config.js` apunta a esas variables: colores semánticos (`bg`, `surface`,
    `surface-2/3`, `line`, `line-strong`, `text`, `text-2/3`, `accent`, `on-accent`, `ok`, `warn`,
    `danger`, `info`, `side-*`, etc.).
  - También en `tailwind.config.js`: `fontFamily.sans` con Public Sans, la escala `fs-*`, los radios
    `r-sm/md/lg`, las curvas `ease-out`, `ease-in-out` y `ease-drawer`, y las duraciones `t-*`.
  - Eliminá las paletas `policial` y `rural`, Inter y JetBrains Mono.
  - Para las piezas que se repiten mucho (`.btn`, `.btn-primary`, `.field`, `.panel`, `.badge`,
    `.table`, `.skeleton`), creá clases en `@layer components`, tomando las medidas de
    `referencia/global.css`. Así no repetís cadenas larguísimas de utilidades.
- **Lógica y datos.** Toda la lógica, los tipos, `src/services/api.ts`, `src/utils/*` (pines,
  heatmap, formatters), las validaciones, la exportación a Excel y CSV y el backend. Cambiás markup y
  estilos, no contratos de datos.
- **Colores que son datos.** El color e ícono de cada tipificación vienen del catálogo, y está la
  distinción **P** (procedimiento) / **!** (hecho denunciado) en los pines. Esos colores se
  conservan; solo se ajusta el trazo del pin para que se lea sobre las teselas de cada tema (como
  `--marker-stroke` en DGD).
- **Formato.** Textos en español rioplatense, con fechas y números en `es-AR`.
- **Datos.** No inventes datos, cifras ni indicadores que el backend no devuelva.
- **Accesibilidad.** La que ya existe puede mejorar, nunca empeorar.

## Qué tiene que tener el resultado

1. **Temas.** Los mismos tres que DIGEDROP, con el selector exactamente como en el kit (§2).
   - Los tres temas:
     - **Escudo DGDRyA** (`data-theme="escudo"`, por defecto). Reemplaza al negro y amarillo, igual
       que DIGEDROP lo reemplazó con su escudo. Los colores ya están medidos sobre
       `escudo/Diseño sin título (1).png`:

       | Color del escudo | Hex | Dónde va |
       | --- | --- | --- |
       | Verde del anillo y del fondo | `#066828` | Barra lateral, acento, botón primario, `theme-color`, serie 1 de los gráficos |
       | Oro del borde | `#d5c127` | Marca activa de 3 px de la barra lateral, y foco y líneas dentro de ella |
       | Verde claro del mapa provincial | `#99c36d` | Base de los tintes de las superficies (no sirve como texto: 2:1 sobre blanco) |
       | Negro de las letras y siluetas | `#000000` | Trazo de los pines (`--marker-stroke`) |
       | Celeste del agua, marrón del tronco y amarillo del pájaro | `#50b1ac`, `#8b5e08`, `#f7c800` | No se usan en la interfaz: son detalle de la ilustración |

       Partí de estos valores, que siguen la estructura del tema escudo de `DGD/src/tokens.css`. Ya
       verifiqué el contraste de cada par:

       ```css
       :root, :root[data-theme="escudo"] {
         color-scheme: light;
         --bg: #ffffff; --surface: #ffffff; --surface-2: #eef5ea; --surface-3: #dfecd6;
         --line: #c8d8c0; --line-strong: #a9bfa0;
         --text: #0f2216; --text-2: #34493a; --text-3: #56695a;
         --accent: #066828; --accent-hover: #05561f; --on-accent: #ffffff; --accent-text: #066828;
         --accent-soft: rgba(6, 104, 40, .08); --accent-line: rgba(6, 104, 40, .4);
         --focus: #8a7300;
         --ok: #1b7340; --ok-soft: #e2f2e7;
         --warn: #9c4a12; --warn-soft: #fbebdd;
         --danger: #b42525; --danger-soft: #fbe5e5; --danger-ink: #7c1414;
         --info: #0b62a0; --info-soft: #e1eefa;
         --side-bg: #066828; --side-line: rgba(213, 193, 39, .3); --side-text: #f4faf0; --side-text-2: #cfe6c0; --side-hover: #055a22;
         --side-active-bg: rgba(0, 0, 0, .22); --side-active-text: #f2e27c; --side-mark: #d5c127;
         --scrim: rgba(15, 34, 22, .45);
         --shadow-pop: 0 14px 34px rgba(15, 34, 22, .16), 0 2px 6px rgba(15, 34, 22, .08);
         --skeleton: #e8f0e4; --skeleton-hi: #f5f9f3;
         --map-bg: #eef5ea; --map-filter: saturate(.85);
         --chart-1: #066828; --chart-2: #9e8700;
         --field-line: #6c8562; --marker-stroke: #000000;
       }
       /* Dentro de la barra verde: foco en oro (3,8:1) y estados en tonos claros, como en DGD. */
       :root[data-theme="escudo"] .sidebar { --focus: #d5c127; --ok: #9ee6bd; --warn: #ffc38f; --danger: #ffc9c3; }
       ```

       Contrastes medidos:

       | Par | Contraste | Uso |
       | --- | --- | --- |
       | Blanco sobre verde `#066828` | 6,96:1 | Texto |
       | `--side-text-2` sobre verde | 5,21:1 | Texto |
       | `--side-active-text` sobre verde | 5,28:1 | Texto |
       | Acento sobre blanco | 6,96:1 | Texto y botones |
       | Acento sobre `--surface-2` | 6,26:1 | Texto y botones |
       | Foco `#8a7300` sobre blanco | 4,63:1 | Foco |
       | `--text-3` sobre blanco | 5,89:1 | Texto |
       | `--field-line` sobre blanco | 4,06:1 | Bordes de campo |
       | `--field-line` sobre `--surface-2` | 3,65:1 | Bordes de campo |
       | `--chart-2` sobre blanco | 3,55:1 | Gráficos |
       | Oro `#d5c127` sobre verde | 3,81:1 | Solo marcas y foco, nunca texto chico |
       | Oro `#d5c127` sobre blanco | 1,83:1 | Por eso, fuera de la barra el oro va oscurecido: `#8a7300` en el foco y `#9e8700` en la serie 2 |

       Podés afinar tonos, pero sin salirte de esta paleta y volviendo a medir el contraste. La
       barra superior va en `--surface`, como en el kit. DGD la pintó de verde a pedido de su
       usuario, y acá no se pidió.
     - **Azul institucional oscuro** (`azul-noche`), con los valores del kit.
     - **Azul institucional claro** (`azul-dia`), con los valores del kit.
   - El selector va en la barra superior y en el login.
   - La clave de `localStorage` es `dgdrya-tema`, dentro de try/catch. Una preferencia guardada
     `tactico` cae en el escudo.
   - El script anti-destello va en `index.html`, con `<meta name="theme-color">`.
   - La clase `theme-changing` va solo durante el cambio de tema.
   - Ningún color fijo fuera de los tokens, salvo los colores que son datos (pines y heatmap).
2. **Tipografía.**
   - Public Sans en `public/fonts/` (copiala del kit), con la escala fija de §3.
   - `tabular-nums` en tablas, matriz, fechas, horas, coordenadas e indicadores.
   - Sacá `font-mono`: las coordenadas y los números de expediente van en Public Sans tabular.
3. **Marco** (§4–§5).
   - Barra lateral de 272 px (cajón debajo de 980 px). Arriba, el escudo y "DGDRyA · Delitos Rurales
     y Ambientales". Abajo, el estado de conexión con pulso y la hora de la última actualización.
   - Los cinco módulos con íconos lucide y el fondo activo que viaja entre links.
   - Catálogos solo para el rol ADMIN, porque el backend rechaza sus escrituras a los demás.
   - Barra superior sticky de 64 px. A la izquierda, la sección y el título. A la derecha:
     - Estado.
     - Actualizar (dispara `refreshTrigger`).
     - Tema.
     - Avatar con iniciales, `nombre_completo` y `jerarquia_cargo`/rol.
     - Salir.
   - Pie institucional con el escudo, como en DGD.
   - Contenido a todo el ancho, como en DGD.
   - **Excepción del Mapa:** ocupa todo el área de contenido, sin padding ni pie. Sus paneles
     flotantes (filtros, leyenda, detalle) son los únicos con `--shadow-pop` en reposo, porque
     flotan sobre el mapa.
4. **Login y sesión.** La pantalla de login de §5 (dos columnas, identidad con el escudo grande al
   9 % y deriva lenta, formulario y selector de tema) usa los `api.login`/`api.me`/`api.logout` que
   ya existen.
   - Al arrancar, `me()` decide si se muestra el login o la app.
   - El evento `dgdrya:sesion-expirada` devuelve al login con un aviso.
   - Ese es el único flujo nuevo. Usuarios, Ajustes y Cambiar contraseña tienen API pero **no los
     construyas en este pase**: anotalos en el reporte.
5. **Componentes** (§5), aplicados a todas las pantallas:
   - **Libro operativo.** Tabla de §5 con encabezado sticky, filas con entrada escalonada y acciones
     fantasma. Badges con punto y texto, nunca solo con color:
     - Estados: `ACTIVO` en warn, `EN_INVESTIGACION` en info, `ESCLARECIDO` en ok y `ARCHIVADO` en
       neutro (`--text-3`).
     - Clase: Procedimiento / Hecho denunciado.
   - **Formulario.** "Formulario largo" del kit:
     - Cabecera en un panel.
     - Cada bloque dinámico (Secuestros, Allanamientos, Personas, Vehículos y Animales) en un
       acordeón, con un contador de filas cargadas.
     - Los campos siguen montados e inertes mientras su acordeón está cerrado. Si uno es inválido al
       enviar, su acordeón se abre solo (igual que DGD).
     - Barra de acciones sticky abajo, con una nota de estado.
     - "Guardar" pasa a "Guardando…" y después a "Guardado", con fundido y blur de 2 px.
   - **Matriz estadística.** Tabla ancha con encabezado **y primera columna** sticky y números a la
     derecha en tabular. Las unidades de medida, en columnas separadas como ya están. Exportar es un
     botón secundario.
   - **Catálogos.** Tablas y formularios del kit, con la vista previa del pin dentro de un panel.
   - **Modales** (Detalle y Carga rápida). El kit no los define, así que derivalos así:
     - Panel `--surface` con radio `--r-lg` sobre `--scrim`, con `--shadow-pop`.
     - Foco atrapado. Escape cierra y devuelve el foco al disparador.
     - Las acciones destructivas (Eliminar) piden confirmación dentro del propio modal, no con
       `confirm()`.
   - **Avisos.** Reemplazá los `alert()` por el toast del kit (o por la caja de error, si es un
     error de carga).
   - **Estados en cada pantalla que trae datos:**
     - Carga: esqueletos con la forma del contenido, incluido el arranque inicial. Hoy es el texto
       "Inicializando…".
     - Vacío: caja punteada con qué hacer.
     - Error: caja `--danger-soft` con Reintentar. Incluye el "Error de Conexión Operativa" actual.
6. **Mapa.**
   - `filter: var(--map-filter)` **solo en la capa de calles (OSM)**. Nunca en la satelital o
     híbrida de Esri, ni en Google Maps.
   - Los controles de Leaflet, los popups, el selector de capas y la leyenda usan los tokens.
   - El popup y el panel de detalle entran desde su lado.
   - Los pines aparecen escalonados al cargar, de `scale(0.9)` a 1 con opacidad.
   - El pulso de los hechos se conserva, con su variante de movimiento reducido.
   - El heatmap mantiene su rampa de color.
7. **Movimiento** (§6), con la tabla de valores como guía.
   - Instalá `motion`, igual que DGD y Lapacho, para:
     - El cambio de módulo (`AnimatePresence` con la clave `modulo`; la entrada nunca bloquea el
       clic).
     - El indicador activo compartido (`layoutId`).
     - Menús, acordeones, modales y avisos.
     - El conteo de números.
   - Tomá `DGD/src/components/Motion.jsx` como modelo y pasalo a TypeScript.
   - Hover y press siempre en CSS, con el hover detrás de `(hover: hover) and (pointer: fine)`.
   - Solo `transform`, `opacity` y `clip-path`. Nada de `transition: all`, `ease-in` ni `scale(0)`.
   - Cada animación lleva su variante para `prefers-reduced-motion`.
8. **Accesibilidad** (§7):
   - Skip link.
   - Foco visible con `--focus`.
   - Nombre accesible en cada botón de ícono.
   - Contraste AA en los tres temas, también en los estados y en los bordes de campo
     (`--field-line` a 3:1).
9. **Prohibiciones** de §1: sin gradientes, glass, eyebrows, sombras en reposo (salvo lo que flota
   sobre el mapa), emojis, monoespaciada ni tarjetas genéricas repetidas.

## Cómo usar cada skill

- **`/impeccable init`** (primero): escribí `PRODUCT.md` para la DGDRyA. Seguí el modelo de
  `DGD/PRODUCT.md`: usuarios, propósito, para quién son los cuadros, plataforma web y uso de
  escritorio con alguna tablet en el campo. Las respuestas salen de este prompt, del README y del
  código. Preguntame solo lo que no puedas deducir.
  - Después, copiá `kit-estilo-lapacho/DESIGN.md` como `DESIGN.md` del proyecto, con el tema Escudo
    DGDRyA en la tabla de §2.
  - Agregá una **§8 "Aplicación en DGDRyA"**, como la de DGD: archivos, traducción a Tailwind, mapa,
    login, modales y desvíos del kit con su motivo.
  - Después de esto, `impeccable context` carga ese contexto. Al final corré `/impeccable audit`.
- **`/frontend-design`**: la calidad de la implementación de cada pantalla, dentro de las reglas del
  kit. El kit manda sobre cualquier preferencia estética de la skill.
- **`/ui-ux-pro-max`**: revisá con sus reglas de UX, sobre todo:
  - Formularios largos y validación.
  - Tablas densas.
  - Navegación.
  - Accesibilidad, contraste y tamaños táctiles en la tablet.
- **`/emil-design-eng`**: toda la capa de movimiento y la autorrevisión final de animaciones, con su
  tabla **Antes / Después / Por qué**, y una pasada con `prefers-reduced-motion: reduce`.

## Proceso

1. Leé las fuentes de verdad y recorré este proyecto completo: `App.tsx`, los ocho componentes,
   `index.css`, `tailwind.config.js`, `services`, `utils` y `types`.
2. **Antes.** Levantá el sistema (`npm run dev`, en los puertos 3001 y 5173). Ingresá con un usuario
   de `server/db` (seed) y no escribas la contraseña en el chat. Sacá capturas de cada módulo a 1440
   y 390 px con el navegador integrado y guardalas en `.impeccable/before/`.
3. `/impeccable init`, después `DESIGN.md` con su §8 (ver arriba).
4. **Construcción, primero quieta**, en este orden:
   1. Tokens, temas, fuente, escudo y la config de Tailwind.
   2. Marco: barra lateral, barra superior y pie.
   3. Login y sesión.
   4. Mapa.
   5. Formulario y Libro.
   6. Matriz y Catálogos.
   7. Modales, avisos y estados.

   Recién después, la capa de movimiento.
5. **Barrido final de colores fijos.** Esta búsqueda tiene que dar **cero** resultados fuera de
   `src/utils` (pines y heatmap):

   `grep -rnE "(bg|text|border|ring|divide|from|to|fill|stroke)-(slate|gray|zinc|blue|red|green|amber|emerald|yellow|sky|policial|rural)-[0-9]+|font-mono" src`

## Verificación antes de decir que terminaste

- `npx tsc --noEmit` y `npm run build` sin errores. `build` es solo `vite build` y no chequea tipos.
- Probá con `npm run build && npm start` en `http://127.0.0.1:3001`, para que las fuentes y el escudo
  se sirvan desde `dist`.
- Cada módulo, el login y los dos modales en los **tres temas** a 1440, 768 y 390 px:
  - Sin desborde horizontal.
  - El mapa legible en cada tema, en las capas calles y satelital.
- Capturas en `.impeccable/after/` comparadas con `before`.
- Recorrido completo:
  - Login, logout y sesión expirada.
  - Los cinco módulos.
  - Alta por clic en el mapa y carga rápida.
  - Pasar al formulario completo con el borrador.
  - Crear y editar un procedimiento.
  - Ver en mapa desde el Libro.
  - Cambiar el estado y eliminar desde la ficha.
  - Exportar la matriz.
  - Alta y baja en Catálogos como ADMIN, y Catálogos oculto para un USUARIO.
  - El menú móvil con Tab, Shift+Tab y Escape.
- El tema persiste al recargar y no hay destello del tema equivocado.
- Contraste AA verificado con números en los tres temas: texto, estados, foco y bordes de campo.
- Revisión del movimiento con la tabla de §6 del kit y con `/emil-design-eng`, más la pasada con
  movimiento reducido.
- `/impeccable audit` del resultado.

## Reporte final (breve, sin commitear)

- Cómo tradujiste el kit a Tailwind: qué quedó en `tailwind.config.js`, qué en `@layer components` y
  qué en CSS de Leaflet.
- Los colores finales del tema Escudo DGDRyA. Si cambiaste alguno de los propuestos, cuál cambiaste,
  por qué y con qué contraste quedó.
- Las dependencias agregadas (`motion` y cualquier otra), con su justificación.
- Los cambios de comportamiento:
  - El login y la sesión expirada.
  - Catálogos oculto para quien no es ADMIN.
  - Los `alert`/`confirm` reemplazados.
- Qué quedó sin verificar.
- Las pantallas pendientes que tienen API: Usuarios, Ajustes de Google Maps y Cambiar contraseña.
