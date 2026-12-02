import React from 'react';

export type TipoSimboloDelito =
  | 'ganado'
  | 'faena'
  | 'fauna'
  | 'pesca'
  | 'forestal'
  | 'incendio'
  | 'ambiental'
  | 'estupefacientes'
  | 'armas'
  | 'transporte'
  | 'robo'
  | 'alerta';

export interface IconoDelitoSpec {
  simbolo: TipoSimboloDelito;
  color: string;
  colorOscuro: string;
  etiqueta: string;
}

function normalizar(txt?: string | null): string {
  return (txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Asigna automáticamente un ícono vectorial temático y color distintivo según el Delito / Tipificación.
 */
export function resolverIconoDelito(params: {
  delitoNombre?: string | null;
  tipificacionNombre?: string | null;
  modusNombre?: string | null;
  colorPin?: string | null;
  claseRegistro?: 'PROCEDIMIENTO' | 'HECHO_DENUNCIADO';
}): IconoDelitoSpec {
  const texto = `${normalizar(params.delitoNombre)} ${normalizar(params.tipificacionNombre)} ${normalizar(params.modusNombre)}`;

  let simbolo: TipoSimboloDelito = 'alerta';
  let colorDefault = '#DC2626';
  let colorOscuro = '#991B1B';
  let etiqueta = 'Delito rural';

  if (/abigeato|vacun|ganad|equin|ovino|porcin|caprin|semovient|animal|arreo|cuatrer/.test(texto)) {
    simbolo = 'ganado';
    colorDefault = '#DC2626';
    colorOscuro = '#991B1B';
    etiqueta = 'Abigeato / Ganado';
  } else if (/faena|carne|matadero|frigorif|bromatolog/.test(texto)) {
    simbolo = 'faena';
    colorDefault = '#BE123C';
    colorOscuro = '#881337';
    etiqueta = 'Faena clandestina';
  } else if (/pesca|pez|dorado|rio|dique|red/.test(texto)) {
    simbolo = 'pesca';
    colorDefault = '#0284C7';
    colorOscuro = '#075985';
    etiqueta = 'Pesca ilegal';
  } else if (/caza|fauna|ave|silvestre|furtiv|jaula|trampero/.test(texto)) {
    simbolo = 'fauna';
    colorDefault = '#D97706';
    colorOscuro = '#92400E';
    etiqueta = 'Caza / Fauna';
  } else if (/tala|forest|lena|madera|desmonte|aserradero|carbon|monte/.test(texto)) {
    simbolo = 'forestal';
    colorDefault = '#15803D';
    colorOscuro = '#14532D';
    etiqueta = 'Forestal / Tala';
  } else if (/incend|quema|fuego|cana|pastizal/.test(texto)) {
    simbolo = 'incendio';
    colorDefault = '#EA580C';
    colorOscuro = '#9A3412';
    etiqueta = 'Incendio / Quema';
  } else if (/agroquim|contamin|ambient|mineria|arido|residuo|efluente/.test(texto)) {
    simbolo = 'ambiental';
    colorDefault = '#7C3AED';
    colorOscuro = '#5B21B6';
    etiqueta = 'Ambiental / Agroquímicos';
  } else if (/estupefac|droga|coca|marihuana|narco|23737|23\.737/.test(texto)) {
    simbolo = 'estupefacientes';
    colorDefault = '#0F766E';
    colorOscuro = '#115E59';
    etiqueta = 'Estupefacientes';
  } else if (/arma|escopeta|rifle|municion|tumbera|disparo/.test(texto)) {
    simbolo = 'armas';
    colorDefault = '#4338CA';
    colorOscuro = '#312E81';
    etiqueta = 'Armas';
  } else if (/evasion|26735|26\.735|tributar|carga|camion|transporte|grano|citrus|fruta/.test(texto)) {
    simbolo = 'transporte';
    colorDefault = '#2563EB';
    colorOscuro = '#1E40AF';
    etiqueta = 'Carga / Ley 26.735';
  } else if (/robo|hurto|dano|usurpacion|alambrado|maquinaria|herramienta/.test(texto)) {
    simbolo = 'robo';
    colorDefault = '#E11D48';
    colorOscuro = '#9F1239';
    etiqueta = 'Robo / Hurto rural';
  }

  const color =
    params.colorPin && /^#[0-9a-f]{6}$/i.test(params.colorPin) ? params.colorPin : colorDefault;

  return {
    simbolo,
    color,
    colorOscuro,
    etiqueta,
  };
}

/**
 * Paths SVG limpios (viewBox 0 0 24 24) en trazo blanco de alto contraste.
 */
function glyphSvgPaths(simbolo: TipoSimboloDelito): string {
  switch (simbolo) {
    case 'ganado':
      // Silueta estilizada de cabeza de ganado vacuno
      return `
        <path d="M5 6.5c-1.5 0-2.5 1-2.5 2.5 0 1.3.9 2.2 2.2 2.4L6 15.5c.3 1.4 1.5 2.5 3 2.5h6c1.5 0 2.7-1.1 3-2.5l1.3-4.1c1.3-.2 2.2-1.1 2.2-2.4 0-1.5-1-2.5-2.5-2.5-.8 0-1.5.4-2 1l-1.3-.5H8.3L7 7.5c-.5-.6-1.2-1-2-1Z" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="9.5" cy="11.5" r="1" fill="#FFFFFF"/>
        <circle cx="14.5" cy="11.5" r="1" fill="#FFFFFF"/>
        <path d="M9.5 15h5" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>
      `;
    case 'faena':
      // Cuchilla / alerta bromatológica
      return `
        <path d="M6 18l4.5-4.5M14.5 4.5l5 5-7.8 7.8a1.5 1.5 0 0 1-2.1 0l-2.9-2.9a1.5 1.5 0 0 1 0-2.1L14.5 4.5Z" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="15" cy="8.5" r="1" fill="#FFFFFF"/>
      `;
    case 'fauna':
      // Huella de fauna silvestre
      return `
        <circle cx="7.5" cy="9.5" r="1.7" fill="#FFFFFF"/>
        <circle cx="11" cy="7.2" r="1.7" fill="#FFFFFF"/>
        <circle cx="14.8" cy="7.8" r="1.7" fill="#FFFFFF"/>
        <circle cx="17.2" cy="11" r="1.6" fill="#FFFFFF"/>
        <path d="M8.2 14.5c0-2 1.8-3.4 3.8-3.4s3.8 1.4 3.8 3.4c0 1.7-1.2 3-3.8 3s-3.8-1.3-3.8-3Z" fill="#FFFFFF"/>
      `;
    case 'pesca':
      // Pez estilizado
      return `
        <path d="M4 12s3.5-5 9.5-5c3.2 0 5.5 2.5 6.5 5-1 2.5-3.3 5-6.5 5C7.5 17 4 12 4 12Z" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M4 12l-2-3v6l2-3Z" fill="#FFFFFF"/>
        <circle cx="15.5" cy="11.2" r="1.1" fill="#FFFFFF"/>
      `;
    case 'forestal':
      // Árbol / monte nativo
      return `
        <path d="M12 3.5l5.5 6.5h-2.5l4 5.5H5l4-5.5H6.5L12 3.5Z" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M12 15.5v5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
      `;
    case 'incendio':
      // Llama
      return `
        <path d="M12.3 3.5c.8 2.6-.5 4.4-2 5.9-1.5 1.5-2.8 3-2.8 5.4A4.7 4.7 0 0 0 12.2 19.5a4.8 4.8 0 0 0 4.8-4.8c0-3.1-2-5.4-3-7.6-.4 1.3-1 2.1-1.7 2.5.4-2 .4-4.1 0-6.1Z" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
      `;
    case 'ambiental':
      // Gota / matraz ambiental
      return `
        <path d="M12 3.5C9.5 7.2 6.5 10.5 6.5 14a5.5 5.5 0 0 0 11 0c0-3.5-3-6.8-5.5-10.5Z" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M9.8 14.5a2.4 2.4 0 0 0 2.2 2" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>
      `;
    case 'estupefacientes':
      // Hoja estilizada
      return `
        <path d="M19 5c-6 0-11 3.5-12.5 10.5C8 17 10 18 12.5 18c4.5 0 7-4 6.5-13Z" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M5 19c2-2.5 5-5.5 10-8.5" fill="none" stroke="#FFFFFF" stroke-width="1.7" stroke-linecap="round"/>
      `;
    case 'armas':
      // Mira / objetivo
      return `
        <circle cx="12" cy="12" r="6.5" fill="none" stroke="#FFFFFF" stroke-width="1.8"/>
        <circle cx="12" cy="12" r="2" fill="#FFFFFF"/>
        <path d="M12 3v3M12 18v3M3 12h3M18 12h3" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
      `;
    case 'transporte':
      // Camión / carga
      return `
        <path d="M3.5 7.5h10v8h-10v-8Zm10 2.5h3.8l2.2 2.5v3h-6v-5.5Z" fill="none" stroke="#FFFFFF" stroke-width="1.7" stroke-linejoin="round"/>
        <circle cx="7.2" cy="17.2" r="1.6" fill="#FFFFFF"/>
        <circle cx="16.5" cy="17.2" r="1.6" fill="#FFFFFF"/>
      `;
    case 'robo':
      // Escudo / candado de propiedad rural
      return `
        <path d="M12 3.5l7 3v5.5c0 4.2-2.9 7.5-7 8.8-4.1-1.3-7-4.6-7-8.8V6.5l7-3Z" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M12 8.5v4M12 15.5h.01" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
      `;
    default:
      return `
        <path d="M12 4L3.5 19h17L12 4Z" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M12 9.5v4M12 16.2h.01" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
      `;
  }
}

/**
 * Pin vectorial moderno para Leaflet L.divIcon:
 * - Procedimiento: pin gota elegante con ícono temático en blanco y sombra suave.
 * - Hecho denunciado: insignia circular con doble aro blanco + pulso si está ACTIVO.
 */
export function buildDelitoMarkerHtml(params: {
  delitoNombre?: string | null;
  tipificacionNombre?: string | null;
  modusNombre?: string | null;
  colorPin?: string | null;
  claseRegistro: 'PROCEDIMIENTO' | 'HECHO_DENUNCIADO';
  estadoHecho: string;
  seleccionado?: boolean;
}): string {
  const spec = resolverIconoDelito(params);
  const esHecho = params.claseRegistro === 'HECHO_DENUNCIADO';
  const esActivo = params.estadoHecho === 'ACTIVO';
  const scale = params.seleccionado ? 'transform:scale(1.2);' : '';
  const pulse = esHecho && esActivo ? `<span class="pin-pulse" style="border-color:${spec.color}"></span>` : '';

  if (esHecho) {
    return `
      <div style="position:relative;width:34px;height:34px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.42));${scale}">
        ${pulse}
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="16" r="14" fill="${spec.color}" stroke="#FFFFFF" stroke-width="2.6"/>
          <circle cx="16" cy="16" r="11.2" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1" stroke-dasharray="2.5 2"/>
          <g transform="translate(6.4, 6.4) scale(0.8)">${glyphSvgPaths(spec.simbolo)}</g>
        </svg>
      </div>
    `;
  }

  return `
    <div style="position:relative;width:34px;height:40px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.42));${scale}">
      <svg xmlns="http://www.w3.org/2000/svg" width="34" height="40" viewBox="0 0 34 40" aria-hidden="true">
        <path d="M17 2C9.3 2 3 8.3 3 16c0 9.6 14 22 14 22s14-12.4 14-22C31 8.3 24.7 2 17 2Z" fill="${spec.color}" stroke="#FFFFFF" stroke-width="2.4" stroke-linejoin="round"/>
        <g transform="translate(7.4, 6.2) scale(0.8)">${glyphSvgPaths(spec.simbolo)}</g>
      </svg>
    </div>
  `;
}

/**
 * Insignia circular moderna para el Cuadro de Referencia, Tabla de Atributos, Libro y Wizard.
 */
export const DelitoIconSvg: React.FC<{
  delitoNombre?: string | null;
  tipificacionNombre?: string | null;
  modusNombre?: string | null;
  colorPin?: string | null;
  claseRegistro?: 'PROCEDIMIENTO' | 'HECHO_DENUNCIADO';
  size?: number;
}> = ({ delitoNombre, tipificacionNombre, modusNombre, colorPin, claseRegistro, size = 22 }) => {
  const spec = resolverIconoDelito({
    delitoNombre,
    tipificacionNombre,
    modusNombre,
    colorPin,
    claseRegistro,
  });

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'inline-block', verticalAlign: 'middle' }}
      dangerouslySetInnerHTML={{
        __html: `
          <circle cx="14" cy="14" r="12.5" fill="${spec.color}" stroke="rgba(255,255,255,0.85)" stroke-width="1.5"/>
          <g transform="translate(4.8, 4.8) scale(0.76)">${glyphSvgPaths(spec.simbolo)}</g>
        `,
      }}
    />
  );
};
