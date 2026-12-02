# Product

<!-- impeccable:product-schema 1 -->

> Armado con `PROMPT-rediseno-frontend.md`, el README, el esquema `delitos_rurales_schema.sql` y el código del repo. Usuarios, lectores de la matriz y uso del escudo confirmados por el usuario el 02/12/2026.

## Platform

web

## Users

- **Usuarios principales:** el personal policial de la DGDRyA (Dirección General de Delitos Rurales y Ambientales, Policía de Tucumán) y de sus divisiones: Delitos Rurales y Ambientales N° 1 a 6 y la Policía Lacustre y de Pesca.
- **Qué hacen:**
  - Cargan cada procedimiento realizado y cada hecho denunciado.
  - Los georreferencian en el mapa, a veces con un clic directo sobre el punto rural.
  - Consultan el libro operativo y la ficha de cada registro.
  - Arman la matriz estadística mensual.
  - Los administradores mantienen los catálogos (dependencias, tipificaciones, categorías y unidades).
- **Situación de uso:** trabajo de escritorio en una dependencia, con cargas repetidas a lo largo de la jornada. A veces se usa tablet en el campo.
- **Roles:** `ADMIN` (además edita catálogos) y `USUARIO`.
- **Lectores de la matriz:** la jefatura recibe la matriz exportada a Excel. No opera la aplicación.

## Product Purpose

El sistema registra procedimientos y hechos denunciados de delitos rurales y ambientales en una base local. Con esos mismos registros:

- Los ubica en un mapa de Tucumán. Cada pin tiene el color y el ícono de su tipificación. El pin **P** es un procedimiento realizado y el **!**, un hecho denunciado.
- Calcula una matriz estadística mensual solo sobre los procedimientos. Usa el ciclo policial noviembre–octubre o el año calendario, y separa cada unidad de medida sin mezclar magnitudes. Se exporta a xlsx y csv.

**Éxito** es cargar rápido y sin errores y leer el mapa y la matriz sin ambigüedad. Cada cifra que llega a la jefatura tiene que poder rastrearse hasta los registros que la originan.

## Positioning

Es una herramienta interna y local. Una sola carga alimenta el libro, el mapa, el mapa de calor y la matriz mensual, con las mismas reglas de conteo.

## Operating Context

- **Red interna.** Sin CDN para fuentes ni recursos.
- **Mapa.** Leaflet con Esri satelital y OpenStreetMap. Pasa a Google Maps si se configura la clave.
- **Sesión.** Con cookie (`/api/auth`).
- **Datos.** El backend Express + SQLite es la fuente de verdad. El frontend no lo modifica.
- **Familia de sistemas.** Es parte de la familia visual de la institución, junto con DIGEDROP (`Escritorio/DGD`) y Operativo Lapacho (`Escritorio/Dirr-Uni-Especiales`). Comparte con ellos el `kit-estilo-lapacho`.

## Capabilities and Constraints

- **Módulos:**
  - Mapa Operativo.
  - Cargar Procedimiento (formulario completo).
  - Libro Operativo.
  - Estadísticas Mensuales.
  - Catálogos (solo ADMIN).
- **Formulario.** Cabecera con la Ley N° 26.735 (evasión tributaria) y la ubicación. Bloques dinámicos de Secuestros, Allanamientos, Personas, Vehículos y Animales.
- **Estados del hecho:** `ACTIVO`, `EN_INVESTIGACION`, `ESCLARECIDO` y `ARCHIVADO`.
- **Clases de registro:** `PROCEDIMIENTO` y `HECHO_DENUNCIADO`.
- **Sin pantalla todavía.** Usuarios, Ajustes (clave de Google Maps) y Cambiar contraseña tienen API pero no tienen pantalla.
- **Formato.** Textos en español rioplatense, con fechas y números en `es-AR`.

## Brand Commitments

- **El escudo oficial de Delitos Rurales y Ambientales** (`escudo/Diseño sin título (1).png`, con fondo transparente):
  - Se usa **tal cual**, sin filtros, desaturación ni tinte. En hover solo puede crecer apenas.
  - Sus colores (verde `#066828`, oro `#d5c127` y verde claro `#99c36d`) son la identidad del tema por defecto.
- **Sin decoración policial de película:** nada de cintas de precaución, miras ni insignias inventadas.

## Evidence on Hand

- El escudo, en dos versiones de 2048 px dentro de `escudo/`.
- Catálogos precargados y datos de demostración en `server/db`.
- No hay otras marcas, fotos ni cifras institucionales. No se deben inventar.

## Product Principles

1. **Una carga, muchas lecturas.** El registro es la única fuente del mapa, del libro y de la matriz.
2. **Densidad sin ambigüedad.** Ver muchos datos a la vez, con estados que se leen por texto y no solo por color.
3. **Rastreable.** Toda cifra de la matriz vuelve a sus registros.
4. **Familia institucional.** Se ve y se siente como DIGEDROP y Lapacho.

## Accessibility & Inclusion

- Contraste WCAG AA en todos los temas.
- Uso completo con teclado.
- Objetivos táctiles de 44 px en tablet.
- Respeta `prefers-reduced-motion`.
