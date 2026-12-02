# Sistema visual "consola operativa" · DGDRyA

Es el sistema visual de Operativo Lapacho y DIGEDROP (el `kit-estilo-lapacho`), aplicado a la DGDRyA. Es la
fuente de verdad: los valores de acá ganan sobre cualquier costumbre. Los archivos de `referencia/`
muestran cómo quedó implementado en React + CSS plano.

## 1. Carácter

Consola de un centro de operaciones: seria, precisa, institucional y con movimiento. No es un
template de SaaS ni un videojuego. La identidad sale de la institución (escudos y logos reales, sus
colores), de la jerarquía clara, de los estados legibles y de los números tabulares. Nada de
decoración "policial de película": sin cinta de precaución, miras, camuflaje ni insignias inventadas.

Prohibido en todo el sistema:

- Gradientes de fondo, en botones o en texto (la única excepción es el brillo de los esqueletos de carga).
- Glassmorphism y paneles con `backdrop-filter` decorativo.
- Etiquetas chicas en mayúsculas arriba de un título ("eyebrows") y numeración 01 / 02 / 03.
- Sombras en elementos en reposo (solo flota lo que de verdad flota: menús, avisos, paneles sobre el mapa).
- Monoespaciada fuera de código. Emojis como íconos.
- Tarjetas de ícono + título + texto repetidas como estructura de página.
- Bordes de color gruesos a un costado de tarjetas o alertas.
- Datos, cifras o indicadores inventados.

## 2. Temas

Tres temas comparten **los mismos nombres de tokens** y solo cambian los valores
(`:root[data-theme="..."]`). Los valores exactos están en `tokens.css`.

| Tema | `data-theme` | Fondo | Acento | Foco | Barra lateral |
| --- | --- | --- | --- | --- | --- |
| Escudo DGDRyA (por defecto) | `escudo` | blanco `#ffffff` | verde `#066828` | oro oscuro `#8a7300` | verde `#066828` con marca oro `#d5c127` |
| Azul institucional oscuro | `azul-noche` | `#07111f` | `#4ea4ff` | dorado `#f2c230` | `#040b16` |
| Azul institucional claro | `azul-dia` | `#f2f5fa` | `#0b4fb3` | ámbar `#b86f00` | azul marino `#0b1f3f` |

Si el sistema destino ya tiene colores institucionales propios distintos, se mapean sobre estos
mismos tokens (fondo, superficies, tinta, acento) y se mantienen las proporciones.

### Tokens y para qué se usa cada uno

- `--bg`: fondo de la página. `--surface`, `--surface-2`, `--surface-3`: tres escalones de tono para paneles, filas en hover y controles. Las superficies se separan por **tono**, no por sombras.
- `--line`, `--line-strong`: bordes de 1 px suaves (paneles) y de controles (inputs, botones secundarios).
- `--text`, `--text-2`, `--text-3`: tinta principal, secundaria (descripciones) y terciaria (notas, metadatos). Todas pasan AA sobre `--surface`.
- `--accent`: acción primaria, selección actual e indicadores. **Nunca** decoración. `--on-accent`: texto sobre el acento. `--accent-text`: el acento cuando se usa como color de texto o link. `--accent-soft` y `--accent-line`: fondo y borde de lo seleccionado.
- `--focus`: anillo de foco de teclado (2 px, offset 2 px).
- Estados: `--ok`, `--warn`, `--danger`, `--info`, cada uno con su `-soft` de fondo. `--danger-ink` es el texto de las cajas de error.
- Barra lateral: `--side-bg`, `--side-line`, `--side-text`, `--side-text-2`, `--side-hover`, `--side-active-bg`, `--side-active-text`, `--side-mark` (la marca de 3 px del link activo).
- `--scrim` (fondo detrás del menú móvil), `--shadow-pop` (única sombra, para lo que flota), `--skeleton` y `--skeleton-hi`, `--map-bg` y `--map-filter` (el filtro CSS que oscurece las teselas del mapa en los temas oscuros), `--chart-1` y `--chart-2`.

### Selector de tema

- Botón de ícono (paleta) en la barra superior **y** en el login, que abre un menú con tres opciones (`role="menuitemradio"`) con muestra de color, nombre y check.
- La elección se guarda en `localStorage` con la clave del sistema, siempre dentro de try/catch. Sin elección guardada se usa el escudo (clave `dgdrya-tema`; una preferencia `tactico` cae en el escudo).
- Un script inline en el `<head>` del HTML aplica el tema antes del primer pintado y actualiza `<meta name="theme-color">`, para que no haya destello del tema equivocado (ver `referencia/index.html`).
- Al cambiar de tema, la clase temporal `theme-changing` en `<html>` funde colores en 220 ms y se quita a los 260 ms. Así los colores no transicionan durante el uso normal.
- Si hay un mapa, se adapta: `filter: var(--map-filter)` sobre la capa de teselas y los controles con los tokens.

## 3. Tipografía

- Una sola familia: **Public Sans** variable (100–900), autoalojada en woff2 (`fonts/`, licencia SIL OFL). Sin CDN: es una red interna.
- Escala fija en rem, sin tipografía fluida en la aplicación: `--fs-xs` 12 px, `--fs-sm` 13 px, `--fs-base` 14 px (cuerpo de la interfaz), `--fs-md` 16 px, `--fs-lg` 20 px, `--fs-xl` 28 px (título de página), `--fs-2xl` 40 px (título del panel principal).
- Títulos: peso 700–800, `letter-spacing` de -0.015em a -0.035em, `text-wrap: balance`. Cuerpo: line-height 1.5.
- Números con cifras tabulares (`font-variant-numeric: tabular-nums`) en tablas, indicadores, fechas y horas.
- En móvil, inputs a 16 px para que iOS no haga zoom.

## 4. Espacio, forma y marco

- Radios: `--r-sm` 6 px, `--r-md` 8 px (controles), `--r-lg` 12 px (paneles). Píldoras solo para estados y badges.
- Contenido a todo el ancho disponible (sin el máximo de 1480 px del kit, como en DIGEDROP; ver §8), padding de 28 px (16 px en móvil), separación de 20 px entre bloques.
- Marco: barra lateral fija de 272 px a la izquierda, barra superior sticky de 64 px, contenido y pie. Debajo de 980 px la barra lateral pasa a ser un cajón que entra desde la izquierda.
- Breakpoints: 1180 px (indicadores a 2 columnas), 980 px (cajón móvil, una columna), 680 px (móvil chico).

## 5. Componentes

**Botones.** Altura mínima de 40 px, radio de 8 px, peso 600. Primario: fondo `--accent` con `--on-accent`. Secundario: `--surface-2` con borde `--line-strong`. Fantasma: transparente. Peligro: texto `--danger`. Íconos lucide de 16–18 px. Al presionar, `scale(0.97)`. El hover solo cambia el tono y va dentro de `@media (hover: hover) and (pointer: fine)`.

**Campos.** Label visible arriba (13 px, `--text-2`), input de 40 px con borde `--line-strong` y fondo `--bg`. Con foco: borde `--accent` y anillo `0 0 0 3px var(--accent-soft)`. Los placeholders no reemplazan al label.

**Barra lateral.** Logo y nombre de la institución arriba, el nombre del sistema en el color activo. Links de 42 px con ícono de 18 px. El link activo tiene fondo `--side-active-bg` con una marca interna de 3 px en `--side-mark`, y **ese fondo viaja de un link a otro** (animación compartida). Los grupos se despliegan con un chevron que gira. Abajo va el estado de la conexión (punto con pulso) y la hora de la última actualización.

**Barra superior.** A la izquierda, la sección en chico y el título de la página. A la derecha: estado de conexión, botón de actualizar (el ícono gira mientras carga), selector de tema, avatar con iniciales y nombre/rol, y Salir.

**Encabezado de página.** H1 de 28 px (40 px en el panel principal), una línea de descripción en `--text-2` y las acciones a la derecha. Sin eyebrow.

**Banda de indicadores.** Los indicadores van en **un solo panel dividido en celdas** (no en tarjetas sueltas): etiqueta de 13 px con un ícono en el acento, número de 44 px peso 800 tabular, nota de 12 px. Cada celda es un link y tiene hover.

**Paneles.** `--surface`, borde `--line` de 1 px, radio de 12 px, padding de 18 px. Encabezado con h2 de 16 px, descripción en `--text-2` y un link de texto con chevron a la derecha.

**Listas de actividad.** Filas con el ID en una caja de tono, título y metadatos, estado y fecha a la derecha, y un chevron que avanza 3 px en hover.

**Tablas.** Dentro de un panel con scroll horizontal. Encabezado sticky en `--surface-2` de 12 px. Celdas de 12×16 px. Los números se alinean a la derecha y en tabular. Hover de fila en `--surface-2`. Las acciones de fila son botones fantasma chicos ("Ver", "Editar", "Anular" en tono de peligro).

**Estados (badges).** Píldora con un punto de color: borrador en `--warn`, cerrada/activa en `--ok`, anulada/inactiva en `--danger`, sobre su `-soft`.

**Alertas.** Tarjetas con nivel (píldora con ícono), tipo, título, descripción y el valor detectado abajo. Ordenadas de mayor a menor gravedad. La crítica tiene borde tintado de peligro y un destello único.

**Barras de datos.** Pista `--surface-3` de 8 px y relleno `--chart-1`, crecen desde la izquierda con `transform: scaleX(valor)`. Las columnas de evolución crecen desde abajo.

**Formularios largos.** Acordeones por categoría con contador "3/5 cargadas" (que se pone en `--ok` con un check al completarse), filas de métrica con una marca de 3 px cuando tienen valor y una barra de acciones sticky abajo con una nota de estado a la izquierda.

**Estados de pantalla.** Carga: esqueletos con la forma del contenido real y brillo lineal, nunca un spinner suelto en el medio. Vacío: caja punteada con ícono, título y qué hacer. Error: caja `--danger-soft` con el problema y un botón Reintentar.

**Avisos (toast).** Abajo a la derecha (a todo el ancho en móvil). Panel con sombra, check en `--ok` que se dibuja. Entra y sale por abajo y se oculta a los 3,6 s.

**Login.** Dos columnas: identidad a la izquierda sobre `--side-bg` (logo, institución, nombre del sistema en 40–72 px con la segunda palabra en `--side-mark`, una línea de descripción, tres datos del sistema, el escudo grande al 9 % de opacidad con una deriva lenta) y el formulario a la derecha con el selector de tema arriba. En móvil, la identidad queda arriba y más baja.

**Pie institucional.** Tarjetas de unidad (logo de 40 px algo desaturado, nombre y dependencia) a la izquierda, y nombre del sistema en el acento con "Sistema de uso interno · © año" a la derecha. En hover el logo recupera el color y crece a 1,06.

## 6. Movimiento

Regla general: la aplicación se siente viva también en el uso diario. Lo frecuente se anima **rápido
y fino**; lo que se ve poco puede lucirse. Solo se anima `transform`, `opacity` y `clip-path` (la
altura solo en acordeones). Nunca `transition: all`, `ease-in` ni `scale(0)`.

Curvas y duraciones (tokens):

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
--t-press: 140ms; --t-fast: 160ms; --t-base: 220ms; --t-slow: 320ms;
```

| Dónde | Qué | Valores |
| --- | --- | --- |
| Cambio de pantalla | La página entrante sube y aparece; no hay salida para no demorar el clic | 220 ms, `translateY(8px)` → 0, `--ease-out` |
| Secciones de cada pantalla | Entrada escalonada al montar (clase `.rise` con `--i`) | 420 ms, 14 px, 60 ms entre bloques |
| Filas de tablas y listas | Entrada escalonada con cada búsqueda o página | 280 ms, 6 px, 28 ms entre filas, tope de 12 |
| Indicadores numéricos | Cuentan hasta el valor la primera vez; en un refresco ruedan desde el valor anterior | 800 ms la primera vez, 300 ms después |
| Barras y columnas | Crecen desde su origen | 600–700 ms, 30–50 ms entre barras |
| Link activo de la barra lateral | El fondo viaja entre links | spring `{ duration: 0.3, bounce: 0 }` |
| Grupos del menú y acordeones | Altura y opacidad, chevron que gira 180° | 220 ms `--ease-out` |
| Cajón móvil | Entra desde la izquierda y sale por donde entró; el fondo se funde | 320 ms `--ease-drawer` |
| Menús flotantes (tema, usuario) | Escalan desde su disparador (`transform-origin` en la esquina del botón) | de `scale(0.96)` a 1 en 160 ms; salida en 120 ms |
| Paneles laterales | Entran desde su lado | 220–250 ms, 16 px |
| Textos de botones que cambian ("Guardar" → "Guardando…") y badges de estado | Fundido con blur de 2 px | 200 ms |
| Avisos | Entran y salen por abajo; el check se dibuja | 250 ms de entrada, 200 ms de salida, check de 300 ms |
| Alertas | Entran escalonadas desde arriba; la crítica destella una sola vez | 240 ms, 50 ms entre tarjetas |
| Botones y elementos presionables | `scale(0.97)` al presionar | 140 ms |
| Hovers | Cambio de tono; chevrons y flechas avanzan 3 px | 150–160 ms `ease` |
| Estado de conexión | Punto con pulso en anillo | 2,4 s en loop, solo cuando está conectado |
| Actualizar | Ícono que gira mientras carga | lineal, 0,9 s por vuelta |
| Esqueletos | Brillo lineal | 1,4 s en loop |
| Login | Entrada escalonada de identidad y formulario; deriva lenta del escudo de fondo | 60 ms entre elementos; deriva lineal de 28 s alternada |

No se anima: atajos de teclado, la escritura en un campo y los datos que el usuario está leyendo sin
que hayan cambiado.

**Movimiento reducido** (`prefers-reduced-motion: reduce`): se conservan los fundidos y los cambios
de color y se quitan los desplazamientos, escalas, giros y loops. Va junto con cada animación, no
como agregado posterior.

## 7. Accesibilidad

- Skip link "Saltar al contenido".
- Foco visible en todo con `--focus`. En el cajón móvil el foco queda atrapado, Escape lo cierra y devuelve el foco al botón que lo abrió.
- Los menús se cierran con Escape y con un clic afuera.
- Cada control tiene nombre accesible: label visible, o `aria-label` cuando solo tiene ícono.
- Los números animados tienen el valor final en un texto oculto para lectores de pantalla.
- Los gráficos de barras tienen una tabla equivalente oculta.
- Contraste AA en los tres temas, también en los estados.

## 8. Aplicación en DGDRyA

**Archivos.** Los tokens de los tres temas están en `src/styles/tokens.css`. Los componentes del kit y el marco están en `src/styles/consola.css`, que se importa antes de `@tailwind base`; las reglas de elemento usan `:where()` para no ganarle a las clases. La lista de temas y la clave `dgdrya-tema` están en `src/theme/theme.ts`. La capa de movimiento está en `src/components/Motion.tsx`: CountUp, PageTransition, Popover, Toast, Morph, Collapse y Modal. El marco está en `src/App.tsx`; el login en `Login.tsx`; el pie en `InstitutionalFooter.tsx`; el selector en `ThemeSwitcher.tsx`. El script anti-flash está en `index.html`. Public Sans se sirve desde `public/`.

**Kit en Tailwind.** `tailwind.config.js` reemplaza `theme.colors` por las variables (`bg`, `surface`, `text`, `accent`, estados…), así una clase utilitaria nunca trae un color fuera del sistema. Las pantallas usan las clases del kit (`panel`, `page-title`, `field`, `segmented`, `data-table`, `tag`, `kpi-band`, `empty-state`, `skeleton`, `accordion`, `modal`); Tailwind queda para algún ajuste puntual de layout. No quedan colores de Tailwind escritos a mano. Los únicos hex en componentes son los colores de datos de los pines.

**Mapa.** Va a sangre, sin pie. El filtro de cada tema se aplica solo a la capa de calles de OSM (`.map-tiles-streets`); el satélite, los rótulos y los pines quedan con sus colores. Los colores de los pines son datos (cada tipificación tiene el suyo en Catálogos) y no siguen al tema. Los paneles que flotan sobre el mapa son los únicos con sombra en reposo. Los pines entran con un escalado corto solo cuando cambian los datos, no en cada re-render.

**Sesión.** Sin sesión se muestra el login. Un 401 en cualquier llamada que no sea de `/api/auth/` vuelve al login con el aviso "Tu sesión venció". Catálogos solo aparece en el menú para el rol ADMIN.

**Modales, avisos y confirmaciones.** Todos los modales usan `Modal`: velo, panel que escala desde 0.96, foco atrapado, Escape y clic en el velo cierran, y el foco vuelve a donde estaba. No hay `alert()` ni `confirm()`. Los resultados se muestran en un toast, y borrar pide confirmación dentro del mismo modal con una franja de peligro y el foco en Cancelar.

**Estados de un registro.** Activo usa warn, En investigación info, Esclarecido ok y Archivado neutro. Se muestran siempre como `status`, con punto y texto, nunca solo por color.

**Ancho.** Ninguna pantalla tiene max-width: el contenido usa todo el ancho que deja el sidebar de 272 px. Por debajo de 980 px el sidebar pasa a cajón y el nombre del usuario se oculta en la barra superior. Por debajo de 680 px también se ocultan el estado de conexión y la línea "Policía de Tucumán · DGDRyA". Por debajo de 480 px se oculta el avatar, para que el título de la sección entre completo.

**Tema Escudo.** Es el tema por defecto. El sidebar es del verde del escudo (#066828), con el amarillo (#d5c127) en la marca del ítem activo y texto amarillo claro. El contenido va sobre blanco con acento verde. Los tonos de estado del sidebar se aclaran para mantener AA sobre el verde. El escudo se muestra tal cual, sin efectos.

**Desarrollo.** El proxy de Vite apunta a `API_PORT` (3001 por defecto), así el frontend puede usar un backend en otro puerto sin tocar la configuración.
