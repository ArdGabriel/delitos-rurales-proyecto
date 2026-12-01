-- ============================================================================
-- BASE DE DATOS: DIRECCIÓN GENERAL DE DELITOS RURALES Y AMBIENTALES (DGDRyA)
-- Propósito: Registro operativo de procedimientos, mapeo georreferenciado de
--            hechos ocurridos y generación automática de estadísticas mensuales.
-- Compatible con: PostgreSQL / Supabase (adaptable a SQLite/MySQL)
-- Basado en planillas históricas: Nov 2023 - Oct 2026
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABLAS CATÁLOGO (Maestros)
-- ----------------------------------------------------------------------------

CREATE TABLE cat_dependencias (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL UNIQUE,
    zona VARCHAR(60),
    activa BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE cat_unidades_medida (
    codigo VARCHAR(20) PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL,
    tipo_dato VARCHAR(20) NOT NULL CHECK (tipo_dato IN ('ENTERO', 'DECIMAL'))
);

CREATE TABLE cat_categorias_secuestro (
    id SERIAL PRIMARY KEY,
    rubro VARCHAR(80) NOT NULL,          -- Ej: 'CARNE SECUESTRADA', 'FORESTAL', 'FAUNA'
    subcategoria VARCHAR(100) NOT NULL,  -- Ej: 'VACUNA', 'CARBON', 'AVES'
    permite_origen BOOLEAN NOT NULL DEFAULT TRUE, -- Si distingue Procesal/Causa vs Infracción
    unidad_defecto VARCHAR(20) REFERENCES cat_unidades_medida(codigo),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (rubro, subcategoria)
);

CREATE TABLE cat_tipificaciones_mapa (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE, -- Ej: 'Abigeato', 'Faena Clandestina', 'Tala Ilegal', 'Caza Furtiva', etc.
    color_pin VARCHAR(20) NOT NULL DEFAULT '#D32F2F', -- Color del marcador en el mapa
    icono VARCHAR(40) NOT NULL DEFAULT 'alert',
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

-- ----------------------------------------------------------------------------
-- 2. TABLA PRINCIPAL: PROCEDIMIENTOS Y HECHOS GEORREFERENCIADOS
-- Permite cargar tanto un procedimiento realizado como un hecho ocurrido
-- tipificado directamente sobre el mapa.
-- ----------------------------------------------------------------------------

CREATE TABLE procedimientos (
    id BIGSERIAL PRIMARY KEY,
    clase_registro VARCHAR(25) NOT NULL DEFAULT 'PROCEDIMIENTO' CHECK (
        clase_registro IN ('PROCEDIMIENTO', 'HECHO_DENUNCIADO')
    ),
    fecha_hora TIMESTAMP NOT NULL,
    anio_estadistico INT GENERATED ALWAYS AS (EXTRACT(YEAR FROM fecha_hora)) STORED,
    mes_estadistico INT GENERATED ALWAYS AS (EXTRACT(MONTH FROM fecha_hora)) STORED,
    nro_expediente_acta VARCHAR(60),
    dependencia_id INT REFERENCES cat_dependencias(id),
    tipo_procedimiento VARCHAR(20) NOT NULL CHECK (tipo_procedimiento IN ('CAUSA', 'INFRACCION')),
    tipificacion_id INT REFERENCES cat_tipificaciones_mapa(id),
    ley_aplicada VARCHAR(120),           -- Ej: 'Ley 26735 Régimen Penal Tributario', 'Ley Fauna', etc.
    es_evasion_tributaria BOOLEAN NOT NULL DEFAULT FALSE,
    localidad_paraje VARCHAR(120),
    latitud DECIMAL(9,6),                -- Coordenada para pin en Google Maps / mapa satelital
    longitud DECIMAL(9,6),               -- Coordenada para pin en Google Maps / mapa satelital
    estado_hecho VARCHAR(25) NOT NULL DEFAULT 'ACTIVO' CHECK (
        estado_hecho IN ('ACTIVO', 'EN_INVESTIGACION', 'ESCLARECIDO', 'ARCHIVADO')
    ),
    observaciones TEXT,
    usuario_carga VARCHAR(80),
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 3. ALLANAMIENTOS VINCULADOS AL PROCEDIMIENTO
-- ----------------------------------------------------------------------------

CREATE TABLE allanamientos (
    id BIGSERIAL PRIMARY KEY,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    resultado VARCHAR(15) NOT NULL CHECK (resultado IN ('POSITIVO', 'NEGATIVO')),
    domicilio_zona VARCHAR(150),
    latitud DECIMAL(9,6),
    longitud DECIMAL(9,6),
    juzgado_interviniente VARCHAR(120),
    observaciones TEXT
);

-- ----------------------------------------------------------------------------
-- 4. PERSONAS INVOLUCRADAS (DETENIDOS / DEMORADOS / CAPTURAS)
-- ----------------------------------------------------------------------------

CREATE TABLE personas_involucradas (
    id BIGSERIAL PRIMARY KEY,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    situacion VARCHAR(25) NOT NULL CHECK (
        situacion IN ('PROCESAL', 'CONTRAVENCIONAL', 'DEMORADO', 'CAPTURA')
    ),
    cantidad INT NOT NULL DEFAULT 1 CHECK (cantidad > 0),
    -- Campos opcionales para registro nominal (pueden quedar nulos si solo se carga cantidad)
    apellido_nombre VARCHAR(120),
    dni VARCHAR(20),
    edad INT,
    observaciones TEXT
);

-- ----------------------------------------------------------------------------
-- 5. VEHÍCULOS SECUESTRADOS / DEPOSITADOS
-- ----------------------------------------------------------------------------

CREATE TABLE vehiculos_secuestrados (
    id BIGSERIAL PRIMARY KEY,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    tipo_vehiculo VARCHAR(40) NOT NULL CHECK (
        tipo_vehiculo IN (
            'MOTO', 'AUTO', 'CAMIONETA', 'CAMION', 'TRAILER',
            'CARRO_TRACCION_SANGRE', 'BICICLETA', 'ACOPLADO', 'OTRO'
        )
    ),
    motivo VARCHAR(45) NOT NULL CHECK (
        motivo IN ('PROCESAL', 'PEDIDO_SECUESTRO_ART_289', 'DEPOSITO', 'INFRACCION')
    ),
    cantidad INT NOT NULL DEFAULT 1 CHECK (cantidad > 0),
    marca_modelo VARCHAR(100),
    dominio_patente VARCHAR(20),
    observaciones TEXT
);

-- ----------------------------------------------------------------------------
-- 6. ANIMALES (SECUESTRADOS Y RESCATADOS)
-- ----------------------------------------------------------------------------

CREATE TABLE animales_involucrados (
    id BIGSERIAL PRIMARY KEY,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    accion VARCHAR(20) NOT NULL CHECK (accion IN ('SECUESTRADO', 'RESCATADO')),
    origen VARCHAR(20) CHECK (origen IN ('PROCESAL', 'INFRACCION')),
    especie VARCHAR(40) NOT NULL CHECK (
        especie IN (
            'VACUNO', 'EQUINO', 'PORCINO', 'CAPRINO', 'OVINO',
            'AVE', 'PEZ', 'REPTIL', 'OTRO'
        )
    ),
    cantidad INT NOT NULL CHECK (cantidad > 0),
    detalle_especie VARCHAR(100) -- Ej: 'Cardeal', 'Dorado', 'Tortuga', etc.
);

-- ----------------------------------------------------------------------------
-- 7. SECUESTROS DE ELEMENTOS, CARNE, ARMAS, FORESTAL, ÁRIDOS, DROGAS, ETC.
-- Separa SIEMPRE la cantidad numérica de la unidad de medida para poder sumar.
-- ----------------------------------------------------------------------------

CREATE TABLE secuestros_elementos (
    id BIGSERIAL PRIMARY KEY,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    categoria_id INT NOT NULL REFERENCES cat_categorias_secuestro(id),
    origen VARCHAR(20) NOT NULL CHECK (origen IN ('PROCESAL_CAUSA', 'INFRACCION', 'NO_APLICA')),
    cantidad DECIMAL(14,3) NOT NULL CHECK (cantidad >= 0),
    unidad_codigo VARCHAR(20) NOT NULL REFERENCES cat_unidades_medida(codigo),
    valor_estimado_ars DECIMAL(14,2), -- Útil para agroquímicos u otros bienes
    descripcion_detalle TEXT          -- Ej: 'vainas servidas', 'peines de 15', 'trampa p/vaca'
);

-- ============================================================================
-- 8. PRECARGA DE CATÁLOGOS CON TODOS LOS RUBROS DE LOS EXCEL (2023 - 2026)
-- ============================================================================

INSERT INTO cat_tipificaciones_mapa (nombre, color_pin, icono) VALUES
('Abigeato / Hurto de Ganado', '#D32F2F', 'cow'),
('Faena Clandestina / Carne Ilegal', '#C62828', 'meat'),
('Caza Furtiva / Tráfico de Fauna', '#EF6C00', 'bird'),
('Pesca Ilegal', '#0277BD', 'fish'),
('Desmonte / Tala / Transporte Forestal Ilegal', '#2E7D32', 'tree'),
('Extracción Ilegal de Áridos', '#6D4C41', 'mountain'),
('Evasión Tributaria / Carga Irregular (Ley 26735)', '#6A1B9A', 'truck'),
('Robo / Hurto Rural (Maquinaria, Herramientas, Agroquímicos)', '#AD1457', 'wrench'),
('Infracción Vial / Vehículo Adulterado (Art. 289)', '#1565C0', 'car'),
('Estupefacientes / Hoja de Coca', '#455A64', 'shield'),
('Control Preventivo / Operativo Rural', '#00838F', 'check');

INSERT INTO cat_unidades_medida (codigo, nombre, tipo_dato) VALUES
('UNID', 'Unidades', 'ENTERO'),
('KG', 'Kilogramos', 'DECIMAL'),
('TN', 'Toneladas', 'DECIMAL'),
('LT', 'Litros', 'DECIMAL'),
('M3', 'Metros cúbicos', 'DECIMAL'),
('MTS', 'Metros lineales', 'DECIMAL'),
('P2', 'Pies cuadrados', 'DECIMAL'),
('MEDIA_RES', 'Medias reses', 'ENTERO'),
('CAJA', 'Cajas / Cajones', 'ENTERO'),
('BOLSA', 'Bolsas / Bolsones', 'ENTERO'),
('FRASCO', 'Frascos / Goteros', 'ENTERO'),
('PAQUETE', 'Paquetes / Envoltorios / Ravioles', 'ENTERO');

INSERT INTO cat_categorias_secuestro (rubro, subcategoria, permite_origen, unidad_defecto) VALUES
-- Carne
('CARNE SECUESTRADA', 'VACUNA', TRUE, 'KG'),
('CARNE SECUESTRADA', 'PORCINA', TRUE, 'KG'),
('CARNE SECUESTRADA', 'POLLO / OTRAS', TRUE, 'KG'),
('CARNE SECUESTRADA', 'ACHURAS / VISCERAS / REBOZADOS', TRUE, 'KG'),

-- Armas y municiones
('ARMAS Y MUNICIONES', 'ARMA DE FUEGO', TRUE, 'UNID'),
('ARMAS Y MUNICIONES', 'ARMA BLANCA', TRUE, 'UNID'),
('ARMAS Y MUNICIONES', 'RIFLE AIRE COMPRIMIDO', TRUE, 'UNID'),
('ARMAS Y MUNICIONES', 'CARTUCHOS', TRUE, 'UNID'),
('ARMAS Y MUNICIONES', 'BALINES / MUNICIONES / VAINAS', TRUE, 'UNID'),

-- Ley Penal Tributaria (Carga)
('EVASION TRIBUTARIA (LEY 26735)', 'CARGA TRANSPORTADA', FALSE, 'KG'),

-- Fauna y Caza/Pesca
('FAUNA Y PESCA', 'AVES', TRUE, 'UNID'),
('FAUNA Y PESCA', 'JAULAS Y TRAMPERAS', TRUE, 'UNID'),
('FAUNA Y PESCA', 'PECES', FALSE, 'UNID'),
('FAUNA Y PESCA', 'REDES Y TRASMALLOS', FALSE, 'UNID'),
('FAUNA Y PESCA', 'REPTILES', FALSE, 'UNID'),

-- Forestal
('FORESTAL', 'LEÑA MIXTA', FALSE, 'M3'),
('FORESTAL', 'CARBON', FALSE, 'KG'),
('FORESTAL', 'POSTES / ROLLOS / VARILLAS', FALSE, 'UNID'),

-- Frutihortícola
('CITRICOS / FRUTAS / VERDURAS', 'CITRICOS / FRUTAS / VERDURAS', TRUE, 'KG'),

-- Minería
('MINERIA', 'ARIDOS (ARENA / RIPIO / YESO)', FALSE, 'M3'),

-- Estupefacientes y Hoja de Coca
('ESTUPEFACIENTES', 'PLANTAS / PLANTINES', FALSE, 'UNID'),
('ESTUPEFACIENTES', 'GAJOS', FALSE, 'UNID'),
('ESTUPEFACIENTES', 'SEMILLAS', FALSE, 'UNID'),
('ESTUPEFACIENTES', 'MARIHUANA / PAQUETES / GRAMOS', FALSE, 'KG'),
('ESTUPEFACIENTES', 'FRASCOS / GOTEROS ACEITE', FALSE, 'FRASCO'),
('ESTUPEFACIENTES', 'SUSTANCIA NARCOTICO (RAVIOLES/ENVOLTORIOS)', FALSE, 'PAQUETE'),
('HOJA DE COCA', 'HOJA DE COCA', FALSE, 'KG'),

-- Agroquímicos
('AGROQUIMICOS', 'GRANO / SOLIDO', FALSE, 'KG'),
('AGROQUIMICOS', 'LIQUIDO', FALSE, 'LT'),

-- Bienes y Elementos Rurales / Varios
('BIENES Y ELEMENTOS', 'CELULARES', FALSE, 'UNID'),
('BIENES Y ELEMENTOS', 'LAZO DE CUERO / MONTURAS / APEROS', FALSE, 'UNID'),
('BIENES Y ELEMENTOS', 'MUEBLES / ACCESORIOS / GRIFERIA / CHAPAS', FALSE, 'UNID'),
('BIENES Y ELEMENTOS', 'ELECTRODOMESTICOS / ELECTRONICOS', FALSE, 'UNID'),
('BIENES Y ELEMENTOS', 'HERRAMIENTAS', FALSE, 'UNID'),
('BIENES Y ELEMENTOS', 'MAQUINARIAS / INSTRUMENTOS DE CAMPO', FALSE, 'UNID'),
('BIENES Y ELEMENTOS', 'CUBIERTAS', FALSE, 'UNID');

-- ============================================================================
-- 9. ÍNDICES RECOMENDADOS PARA CONSULTAS ESTADÍSTICAS Y MAPA
-- ============================================================================

CREATE INDEX idx_proc_fecha ON procedimientos (anio_estadistico, mes_estadistico);
CREATE INDEX idx_proc_tipo ON procedimientos (tipo_procedimiento);
CREATE INDEX idx_proc_geo ON procedimientos (latitud, longitud) WHERE latitud IS NOT NULL AND longitud IS NOT NULL;
CREATE INDEX idx_sec_cat_unidad ON secuestros_elementos (categoria_id, unidad_codigo);

-- ============================================================================
-- 10. VISTA AUTOMÁTICA DE ESTADÍSTICAS MENSUALES (SECUESTROS)
-- Genera los totales limpios por año, mes, rubro, subcategoría y unidad.
-- ============================================================================

CREATE OR REPLACE VIEW vw_estadisticas_mensuales_secuestros AS
SELECT
    p.anio_estadistico AS anio,
    p.mes_estadistico AS mes,
    c.rubro,
    c.subcategoria,
    s.origen,
    s.unidad_codigo,
    SUM(s.cantidad) AS total_cantidad,
    COUNT(DISTINCT p.id) AS cantidad_procedimientos
FROM secuestros_elementos s
JOIN procedimientos p ON p.id = s.procedimiento_id
JOIN cat_categorias_secuestro c ON c.id = s.categoria_id
WHERE p.clase_registro = 'PROCEDIMIENTO'
GROUP BY
    p.anio_estadistico,
    p.mes_estadistico,
    c.rubro,
    c.subcategoria,
    s.origen,
    s.unidad_codigo
ORDER BY anio DESC, mes DESC, c.rubro, c.subcategoria;