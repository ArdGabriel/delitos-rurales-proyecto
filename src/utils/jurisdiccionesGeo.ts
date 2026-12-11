import { Jurisdiccion } from '../types/domain';
import { detectarJurisdiccionPorCoords } from './wizardHelpers';

export interface JurisdiccionGeoProperties {
  nombre: string;
  unidad_regional: string;
  color: string;
  color_ur: string;
  lat_centro: number;
  lng_centro: number;
}

export interface JurisdiccionGeoFeature {
  type: 'Feature';
  properties: JurisdiccionGeoProperties;
  geometry:
    | { type: 'Polygon'; coordinates: number[][][] }
    | { type: 'MultiPolygon'; coordinates: number[][][][] };
}

export interface JurisdiccionesFeatureCollection {
  type: 'FeatureCollection';
  name?: string;
  features: JurisdiccionGeoFeature[];
}

let cachePromesa: Promise<JurisdiccionesFeatureCollection> | null = null;
let cacheData: JurisdiccionesFeatureCollection | null = null;

export function cargarJurisdiccionesGeoJson(): Promise<JurisdiccionesFeatureCollection> {
  if (cacheData) return Promise.resolve(cacheData);
  if (!cachePromesa) {
    cachePromesa = fetch('/data/jurisdicciones_tucuman.geojson')
      .then((res) => {
        if (!res.ok) throw new Error('No se pudo cargar el mapa de jurisdicciones.');
        return res.json() as Promise<JurisdiccionesFeatureCollection>;
      })
      .then((data) => {
        cacheData = data;
        return data;
      })
      .catch((err) => {
        cachePromesa = null;
        throw err;
      });
  }
  return cachePromesa;
}

export function getJurisdiccionesCache(): JurisdiccionesFeatureCollection | null {
  return cacheData;
}

function puntoEnAnillo(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function puntoEnPoligono(lng: number, lat: number, rings: number[][][]): boolean {
  if (rings.length === 0 || !puntoEnAnillo(lng, lat, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (puntoEnAnillo(lng, lat, rings[i])) return false; // dentro de un hueco
  }
  return true;
}

export function buscarFeatureJurisdiccion(
  lat: number,
  lng: number,
  coleccion?: JurisdiccionesFeatureCollection | null
): JurisdiccionGeoFeature | null {
  const data = coleccion || cacheData;
  if (!data?.features?.length) return null;

  for (const feat of data.features) {
    if (feat.geometry.type === 'Polygon') {
      if (puntoEnPoligono(lng, lat, feat.geometry.coordinates)) return feat;
    } else if (feat.geometry.type === 'MultiPolygon') {
      for (const poly of feat.geometry.coordinates) {
        if (puntoEnPoligono(lng, lat, poly)) return feat;
      }
    }
  }
  return null;
}

export function detectarJurisdiccionExacta(
  lat: number,
  lng: number,
  catalogoJurisdicciones: Jurisdiccion[],
  coleccion?: JurisdiccionesFeatureCollection | null
): { id: number | null; nombre: string | null; unidadRegional: string | null } {
  const feat = buscarFeatureJurisdiccion(lat, lng, coleccion);
  if (feat) {
    const norm = (s: string) => s.trim().toUpperCase();
    const target = norm(feat.properties.nombre);
    const match = catalogoJurisdicciones.find((j) => norm(j.nombre) === target);
    return {
      id: match ? match.id : null,
      nombre: feat.properties.nombre,
      unidadRegional: feat.properties.unidad_regional,
    };
  }

  const fallbackRaw = detectarJurisdiccionPorCoords(lat, lng, catalogoJurisdicciones);
  const fallbackId = typeof fallbackRaw === 'number' ? fallbackRaw : null;
  const match = fallbackId ? catalogoJurisdicciones.find((j) => j.id === fallbackId) : null;
  return {
    id: fallbackId,
    nombre: match ? match.nombre : null,
    unidadRegional: match?.unidad_regional || null,
  };
}
