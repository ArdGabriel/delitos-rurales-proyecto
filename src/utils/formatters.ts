import { ClaseRegistro, EstadoHecho } from '../types/domain';

export const ICONOS_DISPONIBLES: Array<{ codigo: string; etiqueta: string }> = [
  { codigo: 'cow', etiqueta: 'Ganado / Abigeato' },
  { codigo: 'meat', etiqueta: 'Carne / Faena' },
  { codigo: 'bird', etiqueta: 'Aves / Fauna' },
  { codigo: 'fish', etiqueta: 'Pesca / Lacustre' },
  { codigo: 'tree', etiqueta: 'Forestal / Desmonte' },
  { codigo: 'mountain', etiqueta: 'Áridos / Minería' },
  { codigo: 'truck', etiqueta: 'Transporte / Carga (Ley 26735)' },
  { codigo: 'wrench', etiqueta: 'Maquinaria / Herramientas / Agro' },
  { codigo: 'car', etiqueta: 'Vehículo / Art. 289' },
  { codigo: 'shield', etiqueta: 'Estupefacientes / Control Especial' },
  { codigo: 'check', etiqueta: 'Operativo Preventivo' },
  { codigo: 'alert', etiqueta: 'Alerta General' },
];

// Colores de pin sugeridos: son dato del mapa, no del tema.
export const COLORES_PIN_SUGERIDOS = [
  '#D32F2F',
  '#C62828',
  '#EF6C00',
  '#0277BD',
  '#2E7D32',
  '#6D4C41',
  '#6A1B9A',
  '#AD1457',
  '#1565C0',
  '#455A64',
  '#00838F',
  '#0F172A',
];

export function getSvgPathForIcon(icono: string, strokeColor = '#ffffff'): string {
  switch (icono) {
    case 'cow':
      // Silueta cabeza vacuna con cuernos
      return `<path d="M5 8c-2 0-3-2-3-3 1.5 0 3 .8 3.8 2M19 8c2 0 3-2 3-3-1.5 0-3 .8-3.8 2M7 8h10l1.5 6.5a4 4 0 0 1-3.9 4.5H9.4a4 4 0 0 1-3.9-4.5L7 8Z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9.5" cy="12" r="1" fill="${strokeColor}"/><circle cx="14.5" cy="12" r="1" fill="${strokeColor}"/>`;
    case 'meat':
      // Corte cárnico / cuchilla
      return `<path d="M15.5 4.5a5.5 5.5 0 0 1 4 9.3L9.8 19.5a4 4 0 0 1-5.6-5.6L10 4.2a5.5 5.5 0 0 1 5.5.3Z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="14.5" cy="9.5" r="1.8" fill="none" stroke="${strokeColor}" stroke-width="2"/>`;
    case 'bird':
      return `<path d="M16 7h.01M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20l1.4-2Z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 7l2 .5-2 .5" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round"/>`;
    case 'fish':
      return `<path d="M6.5 12c2.5-4.5 8.5-5.5 13.5-2-5 3.5-11 2.5-13.5-2Z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linejoin="round"/><path d="M6.5 12L3 9v6l3.5-3Z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linejoin="round"/><circle cx="15.5" cy="11.2" r="1" fill="${strokeColor}"/>`;
    case 'tree':
      return `<path d="M12 3L6 11h3.5L7 16h10l-2.5-5H18L12 3Z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linejoin="round"/><path d="M12 16v5" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round"/>`;
    case 'mountain':
      return `<path d="m8 3 4 8 5-5 5 14H2L8 3z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linejoin="round"/>`;
    case 'truck':
      return `<rect x="2" y="6" width="12" height="9" rx="1" fill="none" stroke="${strokeColor}" stroke-width="2"/><path d="M14 9h4l3 3v3h-7V9Z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linejoin="round"/><circle cx="6.5" cy="17" r="2" fill="none" stroke="${strokeColor}" stroke-width="2"/><circle cx="17.5" cy="17" r="2" fill="none" stroke="${strokeColor}" stroke-width="2"/>`;
    case 'wrench':
      return `<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'car':
      return `<path d="M5 11l2-5h10l2 5M3 11h18v5H3v-5Z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linejoin="round"/><circle cx="7" cy="16.5" r="2" fill="none" stroke="${strokeColor}" stroke-width="2"/><circle cx="17" cy="16.5" r="2" fill="none" stroke="${strokeColor}" stroke-width="2"/>`;
    case 'shield':
      return `<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linejoin="round"/>`;
    case 'check':
      return `<path d="M20 6L9 17l-5-5" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    default:
      return `<path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
}

/**
 * Construye el HTML de un marcador diferenciando claramente:
 * - PROCEDIMIENTO: Gota/escudo sólido de color de tipificación + insignia azul "P"
 * - HECHO_DENUNCIADO: Marcador circular blanco con borde grueso de color + halo de alerta + insignia "!"
 */
export function buildMarkerHtml(params: {
  claseRegistro: ClaseRegistro;
  colorPin: string;
  icono: string;
  estadoHecho?: EstadoHecho;
  seleccionado?: boolean;
}): string {
  const color = params.colorPin || '#D32F2F';
  const scaleStyle = params.seleccionado ? 'transform: scale(1.18); z-index: 999;' : '';

  if (params.claseRegistro === 'PROCEDIMIENTO') {
    const iconSvg = getSvgPathForIcon(params.icono || 'check', '#ffffff');
    return `
      <div style="position:relative;width:36px;height:44px;${scaleStyle}filter:drop-shadow(0 3px 5px rgba(15,23,42,0.45));">
        <svg viewBox="0 0 36 44" width="36" height="44" xmlns="http://www.w3.org/2000/svg">
          <path d="M18 2C9.7 2 3 8.7 3 17c0 10.6 15 25 15 25s15-14.4 15-25C33 8.7 26.3 2 18 2z"
                fill="${color}" stroke="#ffffff" stroke-width="2.5"/>
          <g transform="translate(8.4, 7.2) scale(0.8)">
            ${iconSvg}
          </g>
        </svg>
        <span style="position:absolute;top:-3px;right:-3px;width:15px;height:15px;border-radius:9999px;background:#0f172a;color:#f8fafc;border:1.5px solid #ffffff;font-size:9px;font-weight:800;display:flex;align-items:center;justify-content:center;line-height:1;" title="Procedimiento Policial Realizado">P</span>
      </div>
    `;
  }

  // HECHO_DENUNCIADO
  const iconSvg = getSvgPathForIcon(params.icono || 'alert', color);
  const pulseClass = params.estadoHecho === 'ACTIVO' ? 'pin-hecho-pulse' : '';
  return `
    <div style="position:relative;width:36px;height:42px;color:${color};${scaleStyle}filter:drop-shadow(0 3px 5px rgba(15,23,42,0.4));">
      <div class="${pulseClass}" style="position:relative;width:32px;height:32px;margin:0 auto;border-radius:9999px;background:#ffffff;border:3.2px dashed ${color};display:flex;align-items:center;justify-content:center;">
        <svg viewBox="0 0 24 24" width="17" height="17" xmlns="http://www.w3.org/2000/svg">
          ${iconSvg}
        </svg>
      </div>
      <div style="width:0;height:0;margin:-2px auto 0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:9px solid ${color};"></div>
      <span style="position:absolute;top:-4px;right:0px;width:15px;height:15px;border-radius:9999px;background:#dc2626;color:#ffffff;border:1.5px solid #ffffff;font-size:10px;font-weight:900;display:flex;align-items:center;justify-content:center;line-height:1;" title="Hecho Denunciado / Alerta">!</span>
    </div>
  `;
}

export function formatFechaHoraAR(isoLike: string | null | undefined): string {
  if (!isoLike) return '—';
  const normalized = isoLike.replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return isoLike;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())} hs`;
}

export function formatNumberAR(num: number, tipoDato: 'ENTERO' | 'DECIMAL' = 'DECIMAL'): string {
  if (num === 0) return '0';
  if (tipoDato === 'ENTERO' || Number.isInteger(num)) {
    return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(num);
  }
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(num);
}

export function getNowLocalInputValue(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function toInputDatetimeLocal(dbDate: string | null | undefined): string {
  if (!dbDate) return getNowLocalInputValue();
  return dbDate.trim().replace(' ', 'T').slice(0, 16);
}

// Píldora de estado de consola.css: el estado se lee por el texto y el color lo refuerza.
// `tono` es el token del color (--warn, --info, --ok o --text-3) para puntos y filtros.
export const ESTADO_BADGE_STYLES: Record<EstadoHecho, { label: string; classes: string; tono: string }> = {
  ACTIVO: { label: 'Activo', classes: 'status warn', tono: 'var(--warn)' },
  EN_INVESTIGACION: { label: 'En investigación', classes: 'status info', tono: 'var(--info)' },
  ESCLARECIDO: { label: 'Esclarecido', classes: 'status ok', tono: 'var(--ok)' },
  ARCHIVADO: { label: 'Archivado', classes: 'status muted', tono: 'var(--text-3)' },
};
