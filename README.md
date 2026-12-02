# Sistema Operativo DGDRyA — Registro, Mapa Delictivo y Estadísticas

Aplicación web integral desarrollada para la **Dirección General de Delitos Rurales y Ambientales (DGDRyA)** de la Policía de Tucumán, basada en el esquema maestro `delitos_rurales_schema.sql`.

## Funcionalidades Principales

1. **Base de Datos y Catálogos Precargados (`SQLite` local listo para usar)**:
   - Implementa todas las tablas, restricciones `CHECK`, claves foráneas (`ON DELETE CASCADE`), columnas generadas (`anio_estadistico`, `mes_estadistico`), índices y la vista oficial `vw_estadisticas_mensuales_secuestros`.
   - Precarga todas las tipificaciones del mapa (`cat_tipificaciones_mapa`), unidades de medida (`cat_unidades_medida`), las 36 subcategorías históricas de secuestros (`cat_categorias_secuestro`) y las divisiones operativas de Tucumán (`cat_dependencias`).

2. **Mapa Operativo y Delictivo Interactivo**:
   - Centrado en Tucumán con selector **Mapa / Calles** y **Vista Satelital Híbrida** (rutas y parajes).
   - Funciona de inmediato sin clave externa mediante **Leaflet + Esri World Imagery + OpenStreetMap**, y activa **Google Maps JS API** automáticamente si se configura `GOOGLE_MAPS_API_KEY` en `.env`.
   - **Carga directa por clic en el mapa**: autocompleta latitud y longitud para registrar al instante un `HECHO_DENUNCIADO` o un `PROCEDIMIENTO` (o continuar hacia el formulario completo).
   - Pines diferenciados por color e ícono según tipificación y distinción visual entre **Procedimiento Realizado (`P`)** y **Hecho Denunciado (`!`)**.
   - Filtros por rango de fechas, clase, dependencia, tipificación, estado (`ACTIVO`, `EN_INVESTIGACION`, `ESCLARECIDO`, `ARCHIVADO`) y **Mapa de Calor (Heatmap)**.

3. **Módulo de Carga Completa y Libro Operativo**:
   - Cabecera completa con checkbox para **Ley N° 26.735 (Evasión Tributaria)**, selector interactivo de ubicación en mapa y coordenadas manuales.
   - Bloques dinámicos en una sola transacción: **Secuestros de Elementos** (Rubro → Subcategoría → Cantidad → Unidad → Origen → Detalle), **Allanamientos**, **Personas**, **Vehículos** (incluyendo Art. 289 y Depósito) y **Animales** (Secuestrados/Rescatados).

4. **Matriz Estadística Mensual Automática**:
   - Filtros por **Ciclo Policial Noviembre–Octubre** o **Año Calendario**, y por dependencia.
   - Calculada exclusivamente sobre `clase_registro = 'PROCEDIMIENTO'`, separando cada unidad de medida (`KG`, `MEDIA_RES`, `CAJA`, `BOLSA`, `M3`, `LT`, `UNID`, etc.) sin mezclar magnitudes.
   - Exportación directa a **Excel (`.xlsx`)** y **CSV (`.csv`)**.

5. **Administración de Catálogos**:
   - Alta y habilitación/deshabilitación de dependencias, tipificaciones del mapa (con vista previa del pin), categorías de secuestro y unidades de medida sin tocar código.

## Ejecución en Oficina / Entorno Local

```bash
# 1. Instalar dependencias (si aún no se instalaron)
npm install

# 2. Iniciar servidor backend (puerto 3001) + interfaz web Vite (puerto 5173)
npm run dev
```

Luego abrir `http://localhost:5173` en el navegador.

Para compilar y servir todo desde un único puerto (`http://127.0.0.1:3001`):

```bash
npm run build
npm start
```

Si el puerto 3001 ya lo usa otro sistema en la misma PC, copiá `.env.example` a `.env` y cambiá `PORT` (por ejemplo `PORT=3030`). El servidor y el proxy de `npm run dev` toman ese mismo puerto.
