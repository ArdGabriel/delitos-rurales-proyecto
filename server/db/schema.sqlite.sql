-- ============================================================================
-- BASE DE DATOS SQLite: DIRECCIÓN GENERAL DE DELITOS RURALES Y AMBIENTALES (DGDRyA)
-- Adaptación directa 1:1 de delitos_rurales_schema.sql para ejecución local con SQLite
-- Respeta todas las tablas, restricciones CHECK, claves foráneas, índices,
-- catálogos precargados y la vista estadística oficial vw_estadisticas_mensuales_secuestros.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- ----------------------------------------------------------------------------
-- 1. TABLAS CATÁLOGO (Maestros)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS cat_dependencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre VARCHAR(120) NOT NULL UNIQUE,
    zona VARCHAR(60),
    activa BOOLEAN NOT NULL DEFAULT 1 CHECK (activa IN (0, 1))
);

CREATE TABLE IF NOT EXISTS cat_unidades_medida (
    codigo VARCHAR(20) PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL,
    tipo_dato VARCHAR(20) NOT NULL CHECK (tipo_dato IN ('ENTERO', 'DECIMAL'))
);

CREATE TABLE IF NOT EXISTS cat_categorias_secuestro (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rubro VARCHAR(80) NOT NULL,
    subcategoria VARCHAR(100) NOT NULL,
    permite_origen BOOLEAN NOT NULL DEFAULT 1 CHECK (permite_origen IN (0, 1)),
    unidad_defecto VARCHAR(20) REFERENCES cat_unidades_medida(codigo),
    activo BOOLEAN NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    UNIQUE (rubro, subcategoria)
);

CREATE TABLE IF NOT EXISTS cat_tipificaciones_mapa (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    color_pin VARCHAR(20) NOT NULL DEFAULT '#D32F2F',
    icono VARCHAR(40) NOT NULL DEFAULT 'alert',
    activo BOOLEAN NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);

-- ----------------------------------------------------------------------------
-- 2. TABLA PRINCIPAL: PROCEDIMIENTOS Y HECHOS GEORREFERENCIADOS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS procedimientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    clase_registro VARCHAR(25) NOT NULL DEFAULT 'PROCEDIMIENTO' CHECK (
        clase_registro IN ('PROCEDIMIENTO', 'HECHO_DENUNCIADO')
    ),
    fecha_hora TIMESTAMP NOT NULL CHECK (
        length(fecha_hora) >= 10 AND substr(fecha_hora, 5, 1) = '-' AND substr(fecha_hora, 8, 1) = '-'
    ),
    anio_estadistico INT GENERATED ALWAYS AS (CAST(substr(fecha_hora, 1, 4) AS INTEGER)) STORED,
    mes_estadistico INT GENERATED ALWAYS AS (CAST(substr(fecha_hora, 6, 2) AS INTEGER)) STORED,
    nro_expediente_acta VARCHAR(60),
    dependencia_id INT REFERENCES cat_dependencias(id),
    tipo_procedimiento VARCHAR(20) NOT NULL CHECK (tipo_procedimiento IN ('CAUSA', 'INFRACCION')),
    tipificacion_id INT REFERENCES cat_tipificaciones_mapa(id),
    ley_aplicada VARCHAR(120),
    es_evasion_tributaria BOOLEAN NOT NULL DEFAULT 0 CHECK (es_evasion_tributaria IN (0, 1)),
    localidad_paraje VARCHAR(120),
    latitud DECIMAL(9,6),
    longitud DECIMAL(9,6),
    estado_hecho VARCHAR(25) NOT NULL DEFAULT 'ACTIVO' CHECK (
        estado_hecho IN ('ACTIVO', 'EN_INVESTIGACION', 'ESCLARECIDO', 'ARCHIVADO')
    ),
    observaciones TEXT,
    usuario_carga VARCHAR(80),
    creado_en TIMESTAMP NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- ----------------------------------------------------------------------------
-- 3. ALLANAMIENTOS VINCULADOS AL PROCEDIMIENTO
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS allanamientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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

CREATE TABLE IF NOT EXISTS personas_involucradas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    situacion VARCHAR(25) NOT NULL CHECK (
        situacion IN ('PROCESAL', 'CONTRAVENCIONAL', 'DEMORADO', 'CAPTURA')
    ),
    cantidad INT NOT NULL DEFAULT 1 CHECK (cantidad > 0),
    apellido_nombre VARCHAR(120),
    dni VARCHAR(20),
    edad INT,
    observaciones TEXT
);

-- ----------------------------------------------------------------------------
-- 5. VEHÍCULOS SECUESTRADOS / DEPOSITADOS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vehiculos_secuestrados (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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

CREATE TABLE IF NOT EXISTS animales_involucrados (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    accion VARCHAR(20) NOT NULL CHECK (accion IN ('SECUESTRADO', 'RESCATADO')),
    origen VARCHAR(20) CHECK (origen IS NULL OR origen IN ('PROCESAL', 'INFRACCION')),
    especie VARCHAR(40) NOT NULL CHECK (
        especie IN (
            'VACUNO', 'EQUINO', 'PORCINO', 'CAPRINO', 'OVINO',
            'AVE', 'PEZ', 'REPTIL', 'OTRO'
        )
    ),
    cantidad INT NOT NULL CHECK (cantidad > 0),
    detalle_especie VARCHAR(100)
);

-- ----------------------------------------------------------------------------
-- 7. SECUESTROS DE ELEMENTOS, CARNE, ARMAS, FORESTAL, ÁRIDOS, DROGAS, ETC.
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS secuestros_elementos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    categoria_id INT NOT NULL REFERENCES cat_categorias_secuestro(id),
    origen VARCHAR(20) NOT NULL CHECK (origen IN ('PROCESAL_CAUSA', 'INFRACCION', 'NO_APLICA')),
    cantidad DECIMAL(14,3) NOT NULL CHECK (cantidad >= 0),
    unidad_codigo VARCHAR(20) NOT NULL REFERENCES cat_unidades_medida(codigo),
    valor_estimado_ars DECIMAL(14,2),
    descripcion_detalle TEXT
);

-- ============================================================================
-- 8. PRECARGA DE CATÁLOGOS OFICIALES (2023 - 2026) + DEPENDENCIAS TUCUMÁN
-- ============================================================================

INSERT OR IGNORE INTO cat_dependencias (nombre, zona, activa) VALUES
('Dirección General DGDRyA - Sede Central', 'Capital / Provincial', 1),
('División Delitos Rurales y Ambientales N° 1 - Capital / Tapia', 'Centro / Norte', 1),
('División Delitos Rurales y Ambientales N° 2 - Burruyacú', 'Este / Noreste', 1),
('División Delitos Rurales y Ambientales N° 3 - Leales (Bella Vista)', 'Este / Sudeste', 1),
('División Delitos Rurales y Ambientales N° 4 - Simoca / Graneros', 'Sur', 1),
('División Delitos Rurales y Ambientales N° 5 - Trancas / San Pedro', 'Norte', 1),
('División Delitos Rurales y Ambientales N° 6 - Lules / Monteros', 'Oeste / Pedemonte', 1),
('División Policía Lacustre y Pesca (El Cadillal / Escaba / La Angostura)', 'Diques y Cuencas', 1);

INSERT OR IGNORE INTO cat_tipificaciones_mapa (nombre, color_pin, icono, activo) VALUES
('Abigeato / Hurto de Ganado', '#D32F2F', 'cow', 1),
('Faena Clandestina / Carne Ilegal', '#C62828', 'meat', 1),
('Caza Furtiva / Tráfico de Fauna', '#EF6C00', 'bird', 1),
('Pesca Ilegal', '#0277BD', 'fish', 1),
('Desmonte / Tala / Transporte Forestal Ilegal', '#2E7D32', 'tree', 1),
('Extracción Ilegal de Áridos', '#6D4C41', 'mountain', 1),
('Evasión Tributaria / Carga Irregular (Ley 26735)', '#6A1B9A', 'truck', 1),
('Robo / Hurto Rural (Maquinaria, Herramientas, Agroquímicos)', '#AD1457', 'wrench', 1),
('Infracción Vial / Vehículo Adulterado (Art. 289)', '#1565C0', 'car', 1),
('Estupefacientes / Hoja de Coca', '#455A64', 'shield', 1),
('Control Preventivo / Operativo Rural', '#00838F', 'check', 1);

INSERT OR IGNORE INTO cat_unidades_medida (codigo, nombre, tipo_dato) VALUES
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

INSERT OR IGNORE INTO cat_categorias_secuestro (rubro, subcategoria, permite_origen, unidad_defecto, activo) VALUES
-- Carne
('CARNE SECUESTRADA', 'VACUNA', 1, 'KG', 1),
('CARNE SECUESTRADA', 'PORCINA', 1, 'KG', 1),
('CARNE SECUESTRADA', 'POLLO / OTRAS', 1, 'KG', 1),
('CARNE SECUESTRADA', 'ACHURAS / VISCERAS / REBOZADOS', 1, 'KG', 1),

-- Armas y municiones
('ARMAS Y MUNICIONES', 'ARMA DE FUEGO', 1, 'UNID', 1),
('ARMAS Y MUNICIONES', 'ARMA BLANCA', 1, 'UNID', 1),
('ARMAS Y MUNICIONES', 'RIFLE AIRE COMPRIMIDO', 1, 'UNID', 1),
('ARMAS Y MUNICIONES', 'CARTUCHOS', 1, 'UNID', 1),
('ARMAS Y MUNICIONES', 'BALINES / MUNICIONES / VAINAS', 1, 'UNID', 1),

-- Ley Penal Tributaria (Carga)
('EVASION TRIBUTARIA (LEY 26735)', 'CARGA TRANSPORTADA', 0, 'KG', 1),

-- Fauna y Caza/Pesca
('FAUNA Y PESCA', 'AVES', 1, 'UNID', 1),
('FAUNA Y PESCA', 'JAULAS Y TRAMPERAS', 1, 'UNID', 1),
('FAUNA Y PESCA', 'PECES', 0, 'UNID', 1),
('FAUNA Y PESCA', 'REDES Y TRASMALLOS', 0, 'UNID', 1),
('FAUNA Y PESCA', 'REPTILES', 0, 'UNID', 1),

-- Forestal
('FORESTAL', 'LEÑA MIXTA', 0, 'M3', 1),
('FORESTAL', 'CARBON', 0, 'KG', 1),
('FORESTAL', 'POSTES / ROLLOS / VARILLAS', 0, 'UNID', 1),

-- Frutihortícola
('CITRICOS / FRUTAS / VERDURAS', 'CITRICOS / FRUTAS / VERDURAS', 1, 'KG', 1),

-- Minería
('MINERIA', 'ARIDOS (ARENA / RIPIO / YESO)', 0, 'M3', 1),

-- Estupefacientes y Hoja de Coca
('ESTUPEFACIENTES', 'PLANTAS / PLANTINES', 0, 'UNID', 1),
('ESTUPEFACIENTES', 'GAJOS', 0, 'UNID', 1),
('ESTUPEFACIENTES', 'SEMILLAS', 0, 'UNID', 1),
('ESTUPEFACIENTES', 'MARIHUANA / PAQUETES / GRAMOS', 0, 'KG', 1),
('ESTUPEFACIENTES', 'FRASCOS / GOTEROS ACEITE', 0, 'FRASCO', 1),
('ESTUPEFACIENTES', 'SUSTANCIA NARCOTICO (RAVIOLES/ENVOLTORIOS)', 0, 'PAQUETE', 1),
('HOJA DE COCA', 'HOJA DE COCA', 0, 'KG', 1),

-- Agroquímicos
('AGROQUIMICOS', 'GRANO / SOLIDO', 0, 'KG', 1),
('AGROQUIMICOS', 'LIQUIDO', 0, 'LT', 1),

-- Bienes y Elementos Rurales / Varios
('BIENES Y ELEMENTOS', 'CELULARES', 0, 'UNID', 1),
('BIENES Y ELEMENTOS', 'LAZO DE CUERO / MONTURAS / APEROS', 0, 'UNID', 1),
('BIENES Y ELEMENTOS', 'MUEBLES / ACCESORIOS / GRIFERIA / CHAPAS', 0, 'UNID', 1),
('BIENES Y ELEMENTOS', 'ELECTRODOMESTICOS / ELECTRONICOS', 0, 'UNID', 1),
('BIENES Y ELEMENTOS', 'HERRAMIENTAS', 0, 'UNID', 1),
('BIENES Y ELEMENTOS', 'MAQUINARIAS / INSTRUMENTOS DE CAMPO', 0, 'UNID', 1),
('BIENES Y ELEMENTOS', 'CUBIERTAS', 0, 'UNID', 1);

-- ============================================================================
-- 9. ÍNDICES RECOMENDADOS PARA CONSULTAS ESTADÍSTICAS Y MAPA
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_proc_fecha ON procedimientos (anio_estadistico, mes_estadistico);
CREATE INDEX IF NOT EXISTS idx_proc_tipo ON procedimientos (tipo_procedimiento);
CREATE INDEX IF NOT EXISTS idx_proc_geo ON procedimientos (latitud, longitud) WHERE latitud IS NOT NULL AND longitud IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sec_cat_unidad ON secuestros_elementos (categoria_id, unidad_codigo);

-- ============================================================================
-- 10. VISTA AUTOMÁTICA DE ESTADÍSTICAS MENSUALES (SECUESTROS)
-- ============================================================================

DROP VIEW IF EXISTS vw_estadisticas_mensuales_secuestros;

CREATE VIEW vw_estadisticas_mensuales_secuestros AS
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


-- ============================================================================
-- 11. USUARIOS Y ROLES (Login) + CONFIGURACIÓN DEL SISTEMA
-- ============================================================================

CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username VARCHAR(50) NOT NULL UNIQUE,
    nombre_completo VARCHAR(120) NOT NULL,
    jerarquia_cargo VARCHAR(80),
    dependencia_id INT REFERENCES cat_dependencias(id),
    password_hash VARCHAR(100) NOT NULL,
    rol VARCHAR(10) NOT NULL DEFAULT 'USUARIO' CHECK (rol IN ('ADMIN', 'USUARIO')),
    activo BOOLEAN NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_en TIMESTAMP NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS configuracion (
    clave VARCHAR(60) PRIMARY KEY,
    valor TEXT
);


-- ============================================================================
-- 12. WIZARD DE CARGA GUIADA: CATÁLOGOS Y TABLAS NUEVAS
-- ============================================================================

CREATE TABLE IF NOT EXISTS cat_jurisdicciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    latitud DECIMAL(9,6),
    longitud DECIMAL(9,6),
    activo BOOLEAN NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);

CREATE TABLE IF NOT EXISTS cat_lugares_hecho (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    activo BOOLEAN NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);

CREATE TABLE IF NOT EXISTS cat_detalles_lugar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    activo BOOLEAN NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);

CREATE TABLE IF NOT EXISTS cat_delitos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre VARCHAR(120) NOT NULL UNIQUE,
    tipificacion_id INT REFERENCES cat_tipificaciones_mapa(id),
    activo BOOLEAN NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);

CREATE TABLE IF NOT EXISTS cat_modus_operandi (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    delito_id INT NOT NULL REFERENCES cat_delitos(id),
    nombre VARCHAR(120) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    UNIQUE (delito_id, nombre)
);

CREATE TABLE IF NOT EXISTS cat_elementos_sustraidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre VARCHAR(120) NOT NULL UNIQUE,
    es_personalizado BOOLEAN NOT NULL DEFAULT 0 CHECK (es_personalizado IN (0, 1)),
    activo BOOLEAN NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);

CREATE TABLE IF NOT EXISTS elementos_sustraidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    elemento VARCHAR(120) NOT NULL
);

CREATE TABLE IF NOT EXISTS victimas_hecho (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    apellido_nombre VARCHAR(120),
    sexo VARCHAR(12) CHECK (sexo IS NULL OR sexo IN ('MASCULINO', 'FEMENINO', 'OTRO', 'NO_CONSTA')),
    edad INT,
    dni VARCHAR(20),
    direccion VARCHAR(200)
);

CREATE TABLE IF NOT EXISTS denunciantes_hecho (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    apellido_nombre VARCHAR(120),
    sexo VARCHAR(12) CHECK (sexo IS NULL OR sexo IN ('MASCULINO', 'FEMENINO', 'OTRO', 'NO_CONSTA')),
    edad INT,
    dni VARCHAR(20),
    direccion VARCHAR(200)
);

CREATE TABLE IF NOT EXISTS causantes_hecho (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    procedimiento_id BIGINT NOT NULL REFERENCES procedimientos(id) ON DELETE CASCADE,
    apellido_nombre VARCHAR(120),
    alias VARCHAR(80),
    sexo VARCHAR(12) CHECK (sexo IS NULL OR sexo IN ('MASCULINO', 'FEMENINO', 'OTRO', 'NO_CONSTA')),
    edad INT,
    dni VARCHAR(20),
    direccion VARCHAR(200),
    situacion_procesal VARCHAR(20) NOT NULL DEFAULT 'NO_CONSTA' CHECK (
        situacion_procesal IN ('NO_CONSTA', 'PROCESAL', 'CONTRAVENCIONAL', 'DEMORADO', 'CAPTURA')
    ),
    descripcion TEXT
);

CREATE INDEX IF NOT EXISTS idx_elem_sust_proc ON elementos_sustraidos (procedimiento_id);
CREATE INDEX IF NOT EXISTS idx_victimas_proc ON victimas_hecho (procedimiento_id);
CREATE INDEX IF NOT EXISTS idx_denunciantes_proc ON denunciantes_hecho (procedimiento_id);
CREATE INDEX IF NOT EXISTS idx_causantes_proc ON causantes_hecho (procedimiento_id);
