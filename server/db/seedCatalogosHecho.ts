import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

interface GeoFeatureJurisdiccion {
  properties?: {
    nombre?: string;
    unidad_regional?: string;
    lat_centro?: number;
    lng_centro?: number;
  };
  geometry?: {
    type?: 'Polygon' | 'MultiPolygon';
    coordinates?: any;
  };
}

function puntoEnAnilloGeo(lat: number, lng: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][1];
    const yi = ring[i][0];
    const xj = ring[j][1];
    const yj = ring[j][0];
    const intersect = yi > lng !== yj > lng && lat < ((xj - xi) * (lng - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function puntoEnPoligonoSimpleGeo(lat: number, lng: number, rings: number[][][]): boolean {
  if (!Array.isArray(rings) || rings.length === 0) return false;
  if (!puntoEnAnilloGeo(lat, lng, rings[0])) return false;
  for (let h = 1; h < rings.length; h++) {
    if (puntoEnAnilloGeo(lat, lng, rings[h])) return false;
  }
  return true;
}

function puntoEnGeometriaJurisdiccion(lat: number, lng: number, geom?: { type?: string; coordinates?: any }): boolean {
  if (!geom || !Array.isArray(geom.coordinates)) return false;
  if (geom.type === 'Polygon') {
    return puntoEnPoligonoSimpleGeo(lat, lng, geom.coordinates as number[][][]);
  }
  if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates as number[][][][]) {
      if (puntoEnPoligonoSimpleGeo(lat, lng, poly)) return true;
    }
  }
  return false;
}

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
    const insJur = db.prepare(
      'INSERT OR IGNORE INTO cat_jurisdicciones (nombre, unidad_regional, latitud, longitud, activo) VALUES (?, ?, ?, ?, 1)'
    );
    const updJur = db.prepare(
      'UPDATE cat_jurisdicciones SET unidad_regional = ?, latitud = ?, longitud = ?, activo = 1 WHERE lower(nombre) = lower(?)'
    );
    const getJurId = db.prepare('SELECT id FROM cat_jurisdicciones WHERE lower(nombre) = lower(?) LIMIT 1');

    // Sembrar y organizar las 130 jurisdicciones oficiales de Comisarías de Tucumán según su Unidad Regional (desde el KML convertido)
    const geoCandidates = [
      process.env.DGDRYA_DIST_DIR
        ? path.join(path.resolve(process.env.DGDRYA_DIST_DIR), 'data', 'jurisdicciones_tucuman.geojson')
        : '',
      path.join(process.cwd(), 'dist', 'data', 'jurisdicciones_tucuman.geojson'),
      path.join(process.cwd(), 'public', 'data', 'jurisdicciones_tucuman.geojson'),
    ].filter(Boolean);
    const geoPath = geoCandidates.find((p) => fs.existsSync(p));
    const featuresConId: Array<{ id: number; feat: GeoFeatureJurisdiccion }> = [];

    if (geoPath) {
      try {
        const raw = fs.readFileSync(geoPath, 'utf8');
        const geo = JSON.parse(raw) as { features?: GeoFeatureJurisdiccion[] };
        if (Array.isArray(geo.features)) {
          for (const feat of geo.features) {
            const nombre = feat.properties?.nombre?.trim();
            if (!nombre) continue;
            const ur = feat.properties?.unidad_regional?.trim() || null;
            const lat = Number.isFinite(feat.properties?.lat_centro) ? Number(feat.properties?.lat_centro) : null;
            const lng = Number.isFinite(feat.properties?.lng_centro) ? Number(feat.properties?.lng_centro) : null;
            insJur.run(nombre, ur, lat, lng);
            updJur.run(ur, lat, lng, nombre);
            const row = getJurId.get(nombre) as { id: number } | undefined;
            if (row) featuresConId.push({ id: Number(row.id), feat });
          }

          // Desactivar filas históricas genéricas que no pertenecen a ninguna Unidad Regional oficial
          db.prepare("UPDATE cat_jurisdicciones SET activo = 0 WHERE unidad_regional IS NULL OR trim(unidad_regional) = ''").run();

          // Asignar automáticamente Comisaría y Regional a todo hecho/procedimiento geolocalizado sin jurisdicción válida
          if (featuresConId.length > 0) {
            const resolverJurisdiccion = (lat: number, lng: number): number | null => {
              if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
              for (const item of featuresConId) {
                if (puntoEnGeometriaJurisdiccion(lat, lng, item.feat.geometry)) return item.id;
              }
              if (lat >= -28.2 && lat <= -25.9 && lng >= -66.3 && lng <= -64.3) {
                let bestId: number | null = null;
                let bestDist = Infinity;
                for (const item of featuresConId) {
                  const clat = Number(item.feat.properties?.lat_centro);
                  const clng = Number(item.feat.properties?.lng_centro);
                  if (!Number.isFinite(clat) || !Number.isFinite(clng)) continue;
                  const d2 = (lat - clat) * (lat - clat) + (lng - clng) * (lng - clng);
                  if (d2 < bestDist) {
                    bestDist = d2;
                    bestId = item.id;
                  }
                }
                return bestId;
              }
              return null;
            };

            const sinJur = db
              .prepare(
                `
                SELECT p.id, p.latitud, p.longitud
                FROM procedimientos p
                LEFT JOIN cat_jurisdicciones j ON j.id = p.jurisdiccion_id
                WHERE p.latitud IS NOT NULL AND p.longitud IS NOT NULL
                  AND (p.jurisdiccion_id IS NULL OR j.id IS NULL OR j.activo = 0)
              `
              )
              .all() as Array<{ id: number; latitud: number; longitud: number }>;

            if (sinJur.length > 0) {
              const updProcJur = db.prepare('UPDATE procedimientos SET jurisdiccion_id = ? WHERE id = ?');
              for (const p of sinJur) {
                const jid = resolverJurisdiccion(Number(p.latitud), Number(p.longitud));
                if (jid) updProcJur.run(jid, Number(p.id));
              }
            }

            const allanSinJur = db
              .prepare(
                `
                SELECT a.id, a.latitud, a.longitud
                FROM allanamientos a
                LEFT JOIN cat_jurisdicciones j ON j.id = a.jurisdiccion_id
                WHERE a.latitud IS NOT NULL AND a.longitud IS NOT NULL
                  AND (a.jurisdiccion_id IS NULL OR j.id IS NULL OR j.activo = 0)
              `
              )
              .all() as Array<{ id: number; latitud: number; longitud: number }>;

            if (allanSinJur.length > 0) {
              const updAllanJur = db.prepare('UPDATE allanamientos SET jurisdiccion_id = ? WHERE id = ?');
              for (const a of allanSinJur) {
                const jid = resolverJurisdiccion(Number(a.latitud), Number(a.longitud));
                if (jid) updAllanJur.run(jid, Number(a.id));
              }
            }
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
