import { FranjaHoraria, Jurisdiccion } from '../types/domain';

const MESES_ES = [
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SEPTIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE',
];

const DIAS_ES = ['DOMINGO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO'];

export function calcularMesYDia(fechaYmd: string): { mes: string; dia: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaYmd)) return { mes: '—', dia: '—' };
  const [y, m, d] = fechaYmd.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  if (Number.isNaN(dt.getTime())) return { mes: '—', dia: '—' };
  return {
    mes: MESES_ES[dt.getMonth()] || '—',
    dia: DIAS_ES[dt.getDay()] || '—',
  };
}

export function calcularMesDesdeFecha(fechaYmd: string): string {
  return calcularMesYDia(fechaYmd).mes;
}

export function calcularFranjaHoraria(horaHm: string): FranjaHoraria | '' {
  if (!/^\d{2}:\d{2}/.test(horaHm)) return '';
  const hh = Number(horaHm.slice(0, 2));
  if (Number.isNaN(hh)) return '';
  if (hh >= 0 && hh <= 4) return 'MADRUGADA';
  if (hh >= 5 && hh <= 8) return 'MANANA';
  if (hh >= 9 && hh <= 12) return 'VESPERTINA';
  if (hh >= 13 && hh <= 16) return 'SIESTA';
  if (hh >= 17 && hh <= 19) return 'TARDE';
  return 'NOCHE';
}

export const ETIQUETAS_FRANJA: Record<FranjaHoraria, string> = {
  MADRUGADA: 'Madrugada (00:00-04:59)',
  MANANA: 'Mañana (05:00-08:59)',
  VESPERTINA: 'Vespertina (09:00-12:59)',
  SIESTA: 'Siesta (13:00-16:59)',
  TARDE: 'Tarde (17:00-19:59)',
  NOCHE: 'Noche (20:00-23:59)',
};

export function detectarJurisdiccionPorCoords(
  lat: number | null,
  lng: number | null,
  jurisdicciones: Jurisdiccion[]
): number | '' {
  if (lat === null || lng === null || Number.isNaN(lat) || Number.isNaN(lng)) return '';
  let mejorId: number | '' = '';
  let menorDist = Infinity;

  const toRad = (g: number) => (g * Math.PI) / 180;
  for (const j of jurisdicciones) {
    if (j.latitud === null || j.longitud === null) continue;
    const dLat = toRad(j.latitud - lat);
    const dLng = toRad(j.longitud - lng);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat)) * Math.cos(toRad(j.latitud)) * Math.sin(dLng / 2) ** 2;
    const distKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    if (distKm < menorDist) {
      menorDist = distKm;
      mejorId = j.id;
    }
  }
  return mejorId;
}

export function limpiarYFormatearResena(texto: string): string {
  if (!texto || !texto.trim()) return '';
  let t = texto
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  t = t.replace(/\s+([,;])/g, '$1');
  t = t.replace(/([A-Za-záéíóúÁÉÍÓÚñÑ])\s+\./g, '$1.');
  t = t.replace(/([,;])([A-Za-záéíóúÁÉÍÓÚñÑ])/g, '$1 $2');
  t = t.replace(/([a-záéíóúñ]{2,})\.([A-Za-záéíóúÁÉÍÓÚñÑ])/g, '$1. $2');
  t = t.replace(/\bdni\b/gi, 'DNI');
  t = t.replace(/\bs\/n\b/gi, 'S/N');
  t = t.replace(/\bhrs\.?\b/gi, 'hs.');
  t = t.replace(/(^|\n\s*|[.!?]\s+)([a-záéíóúñ])/g, (_m, pref, letra) => pref + letra.toUpperCase());

  if (!/[.!?]$/.test(t)) {
    t += '.';
  }
  return t;
}

export const OPCIONES_RESUELTO_POR = [
  'Procedimiento',
  'Allanamiento',
  'Hallazgo',
  'Control Policial',
  'Operativo',
  'Detención Civil',
  'Flagrancia',
  'Seguridad Privada',
  'Faltan Datos',
];

export const OPCIONES_VEHICULOS_UTILIZADOS = [
  'No consta',
  'Otro',
  'A pie',
  'Automotor',
  'Bicicleta',
  'Motovehículo',
  'Semoviente',
];

export const OPCIONES_ARMAS_UTILIZADAS = [
  'Ninguna',
  'Arma blanca',
  'Arma casera/tumbera',
  'Arma de fuego',
  'Otro tipo de arma',
  'Réplica arma blanca',
  'Réplica arma de fuego',
];
