import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const JURISDICCIONES: Array<[string, number, number]> = [
  ['Capital', -26.8083, -65.2176],
  ['Yerba Buena', -26.8167, -65.3167],
  ['Tafí Viejo', -26.7333, -65.2597],
  ['Lules', -26.9333, -65.3333],
  ['Famaillá', -27.0561, -65.4003],
  ['Monteros', -27.1667, -65.5],
  ['Chicligasta (Concepción)', -27.3436, -65.5933],
  ['Río Chico (Aguilares)', -27.4333, -65.6167],
  ['Juan Bautista Alberdi', -27.5881, -65.6208],
  ['La Cocha', -27.7667, -65.5833],
  ['Graneros', -27.6492, -65.4381],
  ['Simoca', -27.2667, -65.35],
  ['Leales (Bella Vista)', -27.0286, -65.3036],
  ['Cruz Alta (Banda del Río Salí)', -26.8333, -65.1667],
  ['Burruyacú', -26.5, -64.75],
  ['Trancas', -26.2333, -65.2833],
  ['Tafí del Valle', -26.8536, -65.6989],
];

const LUGARES = [
  'Vía pública',
  'Domicilio particular',
  'Establecimiento rural / Finca',
  'Campo abierto / Monte',
  'Ruta nacional / provincial',
  'Camino vecinal',
  'Río / Dique / Curso de agua',
  'Comercio',
  'Galpón / Depósito',
  'Cantera / Yacimiento',
  'Aserradero / Obraje',
  'Frigorífico / Matadero',
  'Puesto de control',
  'Otro',
];

const DETALLES_LUGAR = [
  'Patio / Fondo',
  'Corral / Manga',
  'Galpón',
  'Potrero',
  'Alambrado perimetral',
  'Banquina',
  'Puente',
  'Monte nativo',
  'Cañaveral',
  'Citrus / Frutales',
  'Cultivo de soja / granos',
  'Cauce seco / Río',
  'Vivienda rural',
  'Otro',
];

const DELITOS: Array<[string, string, string[]]> = [
  ['Abigeato', 'Abigeato', ['Arreo a pie o a caballo', 'Carga en vehículo', 'Faena en el lugar', 'Corte de alambrado', 'Sin datos']],
  ['Faena clandestina', 'Faena Clandestina', ['Matadero clandestino', 'Faena en campo', 'Comercialización sin control sanitario', 'Sin datos']],
  ['Caza furtiva', 'Caza Furtiva', ['Armas de fuego / aire comprimido', 'Trampas y jaulas', 'Captura con redes', 'Sin datos']],
  ['Pesca ilegal', 'Pesca Ilegal', ['Redes / trasmallos', 'Uso de explosivos o veneno', 'Pesca en veda', 'Sin datos']],
  ['Tala / desmonte ilegal', 'Desmonte', ['Tala selectiva', 'Desmonte con maquinaria', 'Quema controlada ilegal', 'Sin datos']],
  ['Transporte ilegal de productos forestales', 'Desmonte', ['Sin guía forestal', 'Guía adulterada', 'Carga oculta', 'Sin datos']],
  ['Extracción ilegal de áridos', 'Áridos', ['Extracción mecanizada en cauce', 'Extracción manual', 'Sin permiso minero', 'Sin datos']],
  ['Evasión tributaria / Carga irregular (Ley 26.735)', 'Ley 26735', ['Carga sin carta de porte', 'Documentación adulterada', 'Desvío de mercadería', 'Sin datos']],
  ['Robo rural', 'Robo / Hurto Rural', ['Escalamiento', 'Violencia sobre las cosas', 'Amenazas / armas', 'Aprovechando ausencia del dueño', 'Sin datos']],
  ['Hurto rural', 'Robo / Hurto Rural', ['Sustracción de herramientas', 'Sustracción de agroquímicos', 'Sustracción de combustible', 'Sin datos']],
  ['Adulteración de numeración / Art. 289', 'Art. 289', ['Numeración rebajada', 'Chapa patente adulterada', 'Documentación falsa', 'Sin datos']],
  ['Tenencia ilegal de armas', 'Control Preventivo', ['Arma sin registro', 'Portación sin autorización', 'Sin datos']],
  ['Estupefacientes / Hoja de coca', 'Estupefacientes', ['Transporte oculto en vehículo', 'Cultivo', 'Comercialización', 'Sin datos']],
  ['Daños / Incendio rural', 'Control Preventivo', ['Quema de pastizales', 'Quema de cañaverales', 'Daño a alambrados', 'Sin datos']],
  ['Usurpación', 'Control Preventivo', ['Ocupación de campo', 'Corrimiento de alambrados', 'Sin datos']],
  ['Otros delitos rurales', 'Control Preventivo', ['Sin datos']],
];

const ELEMENTOS_SUSTRAIDOS_BASE = [
  'Aberturas',
  'Agroquímicos',
  'Alambrados / Postes / Varillas',
  'Animal Ave',
  'Animal Canino',
  'Animal Caprino',
  'Animal Equino',
  'Animal Ovino',
  'Animal Porcino',
  'Animal Vacuno',
  'Animales (otros)',
  'Antigüedades',
  'Aperos / Monturas / Lazos',
  'Armas blancas',
  'Armas caseras/tumberas',
  'Armas de fuego',
  'Baterías / Paneles solares',
  'Bicicleta',
  'Bombas de agua / Riego',
  'Cables / Transformadores rurales',
  'Caña de azúcar / Cosecha',
  'Carne / Medias reses',
  'Celulares / Equipos de comunicación',
  'Cítricos / Frutas / Verduras',
  'Combustible / Gasoil',
  'Cubiertas / Ruedas',
  'Dinero en efectivo',
  'Electrodomésticos / Electrónicos',
  'Fertilizantes / Semillas / Granos',
  'Grupo electrógeno / Motores',
  'Herramientas de mano',
  'Leña / Carbón / Madera',
  'Maquinaria agrícola / Tractor / Implementos',
  'Motosierra / Desmalezadora',
  'Motovehículo',
  'Vehículo automotor / Camioneta',
];

export function seedCatalogosHecho(db: DatabaseSync): void {
  db.exec('BEGIN;');
  try {
    const insJur = db.prepare('INSERT OR IGNORE INTO cat_jurisdicciones (nombre, latitud, longitud) VALUES (?, ?, ?)');
    for (const [n, la, lo] of JURISDICCIONES) insJur.run(n, la, lo);

    // Sembrar las 130 jurisdicciones oficiales de Comisarías de la Policía de Tucumán (desde el KML convertido)
    const geoCandidates = [
      process.env.DGDRYA_DIST_DIR
        ? path.join(path.resolve(process.env.DGDRYA_DIST_DIR), 'data', 'jurisdicciones_tucuman.geojson')
        : '',
      path.join(process.cwd(), 'dist', 'data', 'jurisdicciones_tucuman.geojson'),
      path.join(process.cwd(), 'public', 'data', 'jurisdicciones_tucuman.geojson'),
    ].filter(Boolean);
    const geoPath = geoCandidates.find((p) => fs.existsSync(p));
    if (geoPath) {
      try {
        const raw = fs.readFileSync(geoPath, 'utf8');
        const geo = JSON.parse(raw) as {
          features?: Array<{ properties?: { nombre?: string; lat_centro?: number; lng_centro?: number } }>;
        };
        if (Array.isArray(geo.features)) {
          for (const feat of geo.features) {
            const nombre = feat.properties?.nombre?.trim();
            if (!nombre) continue;
            const lat = Number.isFinite(feat.properties?.lat_centro) ? Number(feat.properties?.lat_centro) : null;
            const lng = Number.isFinite(feat.properties?.lng_centro) ? Number(feat.properties?.lng_centro) : null;
            insJur.run(nombre, lat, lng);
          }
        }
      } catch (err) {
        console.warn('[DGDRyA] No se pudieron importar las jurisdicciones desde GeoJSON:', err);
      }
    }

    const insLug = db.prepare('INSERT OR IGNORE INTO cat_lugares_hecho (nombre) VALUES (?)');
    for (const n of LUGARES) insLug.run(n);

    const insDet = db.prepare('INSERT OR IGNORE INTO cat_detalles_lugar (nombre) VALUES (?)');
    for (const n of DETALLES_LUGAR) insDet.run(n);

    const buscarTip = db.prepare('SELECT id FROM cat_tipificaciones_mapa WHERE nombre LIKE ? ORDER BY id LIMIT 1');
    const insDel = db.prepare('INSERT OR IGNORE INTO cat_delitos (nombre, tipificacion_id) VALUES (?, ?)');
    const getDel = db.prepare('SELECT id FROM cat_delitos WHERE nombre = ?');
    const insMod = db.prepare('INSERT OR IGNORE INTO cat_modus_operandi (delito_id, nombre) VALUES (?, ?)');

    for (const [delito, tipFrag, modus] of DELITOS) {
      const tip = buscarTip.get(`%${tipFrag}%`) as { id: number } | undefined;
      insDel.run(delito, tip ? Number(tip.id) : null);
      const d = getDel.get(delito) as { id: number } | undefined;
      if (d) for (const m of modus) insMod.run(Number(d.id), m);
    }

    const insElem = db.prepare('INSERT OR IGNORE INTO cat_elementos_sustraidos (nombre, es_personalizado) VALUES (?, 0)');
    for (const el of ELEMENTOS_SUSTRAIDOS_BASE) insElem.run(el);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
