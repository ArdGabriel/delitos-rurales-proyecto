import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Filter,
  Flame,
  Crosshair,
  ShieldCheck,
  Eye,
  Check,
  X,
  Search,
  MapPin,
  ExternalLink,
  PlusCircle,
  Compass,
  Layers,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  Table2,
  Trash2,
  FileText,
  Ruler,
  Shapes,
  Sparkles,
} from 'lucide-react';
import {
  CatalogosPayload,
  colorRegional,
  EstadoHecho,
  etiquetaRegional,
  ordenRegional,
  ProcedimientoResumen,
  UNIDADES_REGIONALES_TUCUMAN,
} from '../types/domain';
import { api } from '../services/api';
import {
  ESTADO_BADGE_STYLES,
  formatFechaHoraAR,
} from '../utils/formatters';
import { buildDelitoMarkerHtml, DelitoIconSvg } from '../utils/delitoIcons';
import { LeafletCanvasHeatmap } from '../utils/heatmapLayer';
import { CoordenadasInicialesWizard } from './WizardCargaHecho';
import { FiltrosInicialesEstadistica } from './TableroEstadisticaDelictual';
import {
  cargarJurisdiccionesGeoJson,
  detectarJurisdiccionExacta,
  JurisdiccionesFeatureCollection,
} from '../utils/jurisdiccionesGeo';
import { easeOut } from './Motion';

const TUCUMAN_CENTER: [number, number] = [-26.8241, -65.2226];
const TUCUMAN_ZOOM = 9;
const ARG_BOUNDS = {
  south: -55.5,
  west: -73.8,
  north: -21.7,
  east: -53.5,
};
const TUCUMAN_VIEWBOX = '-66.18,-26.06,-64.48,-28.02';

type CapaMapa = 'GOOGLE_CALLES' | 'GOOGLE_HIBRIDO' | 'GOOGLE_SATELITE' | 'GOOGLE_TERRENO' | 'OSM' | 'ESRI_SAT';

const CAPA_POR_DEFECTO: CapaMapa = 'GOOGLE_CALLES';
type FlyoutActivo = 'BUSCAR_DIR' | 'FILTROS' | 'CAPAS' | 'REFERENCIA' | null;

interface ResultadoNominatim {
  display_name: string;
  lat: string;
  lon: string;
}

interface PuntoMapaActivo {
  lat: number;
  lng: number;
  direccion: string;
  origen: 'CLIC' | 'BUSQUEDA';
  jurisdiccionId?: number | null;
  jurisdiccionNombre?: string | null;
  unidadRegional?: string | null;
}

interface FiltrosAplicados {
  fechaDesde: string;
  fechaHasta: string;
  regional: string;
  comisariasNombres: string[];
  ningunaComisaria?: boolean;
  delitoId: string;
  elementoSustraido: string;
  lugarHechoId: string;
  dependenciaId: string;
  claseRegistro: string;
}

const FILTROS_VACIOS: FiltrosAplicados = {
  fechaDesde: '',
  fechaHasta: '',
  regional: '',
  comisariasNombres: [],
  ningunaComisaria: false,
  delitoId: '',
  elementoSustraido: '',
  lugarHechoId: '',
  dependenciaId: '',
  claseRegistro: '',
};

const REEMPLAZOS_TILDE_COMISARIA: Record<string, string> = {
  tafi: 'Tafí',
  famailla: 'Famaillá',
  jose: 'José',
  martin: 'Martín',
  marti: 'Martí',
  capitan: 'Capitán',
  caceres: 'Cáceres',
  rio: 'Río',
  sali: 'Salí',
  concepcion: 'Concepción',
  benjamin: 'Benjamín',
  araoz: 'Aráoz',
  andres: 'Andrés',
  simon: 'Simón',
  tucuman: 'Tucumán',
  burruyacu: 'Burruyacú',
  leales: 'Leales',
  garmendia: 'Garmendia',
  alberdi: 'Alberdi',
  delfin: 'Delfín',
  estacion: 'Estación',
  manantial: 'Manantial',
  chañar: 'Chañar',
  colalao: 'Colalao',
};

const CONECTORES_MINUSCULA = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'en']);

function normalizarTextoSinTildes(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function formatearNombreComisaria(nombreRaw: string): string {
  const limpio = nombreRaw.trim();
  let prefijo = '';
  let resto = limpio;

  if (/^COMISARIA\s+/i.test(limpio)) {
    prefijo = 'Cría. ';
    resto = limpio.replace(/^COMISARIA\s+/i, '');
  } else if (/^SUBCOMISARIA\s+/i.test(limpio)) {
    prefijo = 'Subcría. ';
    resto = limpio.replace(/^SUBCOMISARIA\s+/i, '');
  } else if (/^DESTACAMENTO\s+/i.test(limpio)) {
    prefijo = 'Dest. ';
    resto = limpio.replace(/^DESTACAMENTO\s+/i, '');
  }

  const palabras = resto
    .split(/\s+/)
    .filter(Boolean)
    .map((w, idx) => {
      const mOrd = w.match(/^(\d+)A$/i);
      if (mOrd) return `${mOrd[1]}ª`;
      if (/^[IVXLCDM]+\.?$/i.test(w) && w.length <= 4 && w.toUpperCase() !== 'V.') {
        return w.toUpperCase();
      }
      const low = normalizarTextoSinTildes(w.replace(/\./g, ''));
      if (REEMPLAZOS_TILDE_COMISARIA[low]) {
        return REEMPLAZOS_TILDE_COMISARIA[low];
      }
      const wLow = w.toLowerCase();
      if (idx > 0 && CONECTORES_MINUSCULA.has(wLow)) {
        return wLow;
      }
      return wLow.charAt(0).toUpperCase() + wLow.slice(1);
    });

  return `${prefijo}${palabras.join(' ')}`;
}

const UNIDADES_REGIONALES = UNIDADES_REGIONALES_TUCUMAN.map((u) => ({
  id: u.codigo,
  label: u.etiqueta,
  color: u.color,
}));

const CAPAS_MAPA: Array<{ id: CapaMapa; label: string; grupo: 'Google Maps' | 'Mapas alternativos' }> = [
  { id: 'GOOGLE_CALLES', label: 'Google Calles (fijo)', grupo: 'Google Maps' },
  { id: 'GOOGLE_HIBRIDO', label: 'Google Híbrido', grupo: 'Google Maps' },
  { id: 'GOOGLE_SATELITE', label: 'Google Satélite', grupo: 'Google Maps' },
  { id: 'GOOGLE_TERRENO', label: 'Google Terreno', grupo: 'Google Maps' },
  { id: 'OSM', label: 'OpenStreetMap', grupo: 'Mapas alternativos' },
  { id: 'ESRI_SAT', label: 'Esri Satelital', grupo: 'Mapas alternativos' },
];

const ESTADOS_FILTRO: Array<{ code: EstadoHecho; label: string }> = [
  { code: 'ACTIVO', label: 'Activo' },
  { code: 'EN_INVESTIGACION', label: 'En investigación' },
  { code: 'ESCLARECIDO', label: 'Esclarecido' },
  { code: 'ARCHIVADO', label: 'Archivado' },
];

function esCoordValidaArgentina(lat: number | null, lng: number | null): boolean {
  if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return (
    lat >= ARG_BOUNDS.south &&
    lat <= ARG_BOUNDS.north &&
    lng >= ARG_BOUNDS.west &&
    lng <= ARG_BOUNDS.east
  );
}

function streetViewUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
}

function calcularEscalaDenominador(lat: number, zoom: number): number {
  const metrosPorPixel = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
  const escala = metrosPorPixel * 96 * 39.37;
  return Math.max(500, Math.round(escala / 10) * 10);
}

function formatearDistancia(metros: number): string {
  if (metros < 1000) return `${Math.round(metros)} m`;
  return `${(metros / 1000).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`;
}

async function buscarNominatimTucuman(query: string): Promise<ResultadoNominatim[]> {
  const q = query.trim();
  if (!q) return [];
  const urlBounded = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ar&viewbox=${TUCUMAN_VIEWBOX}&bounded=1&limit=5&addressdetails=1&q=${encodeURIComponent(q)}`;
  const res1 = await fetch(urlBounded, {
    headers: { Accept: 'application/json', 'Accept-Language': 'es-AR,es' },
  });
  if (res1.ok) {
    const data1 = (await res1.json()) as ResultadoNominatim[];
    if (Array.isArray(data1) && data1.length > 0) return data1;
  }
  const urlFallback = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ar&limit=5&addressdetails=1&q=${encodeURIComponent(`${q}, Tucumán, Argentina`)}`;
  const res2 = await fetch(urlFallback, {
    headers: { Accept: 'application/json', 'Accept-Language': 'es-AR,es' },
  });
  if (res2.ok) {
    const data2 = (await res2.json()) as ResultadoNominatim[];
    if (Array.isArray(data2)) return data2;
  }
  return [];
}

async function reverseNominatim(lat: number, lng: number): Promise<string> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'Accept-Language': 'es-AR,es' },
    });
    if (!res.ok) return '';
    const data = await res.json();
    if (data?.display_name) {
      return String(data.display_name).split(',').slice(0, 3).join(',').trim();
    }
    return '';
  } catch {
    return '';
  }
}

interface Props {
  catalogos: CatalogosPayload;
  esAdmin: boolean;
  focoMapa: { lat: number; lng: number; id?: number } | null;
  onLimpiarFocoMapa: () => void;
  onAbrirDetalle: (id: number) => void;
  onIrACargaConPunto: (coords?: CoordenadasInicialesWizard) => void;
  onIrAEstadisticas: (filtros?: FiltrosInicialesEstadistica) => void;
  refreshTrigger: number;
  onDatosActualizados: () => void;
  onAviso: (texto: string, tipo?: 'ok' | 'error') => void;
}

export const MapaOperativo: React.FC<Props> = ({
  catalogos,
  esAdmin,
  focoMapa,
  onLimpiarFocoMapa,
  onAbrirDetalle,
  onIrACargaConPunto,
  onIrAEstadisticas,
  refreshTrigger,
  onDatosActualizados,
  onAviso,
}) => {
  const reduce = useReducedMotion();

  // Flyout activo junto al rail izquierdo (estilo Mapa Delictual)
  const [flyout, setFlyout] = useState<FlyoutActivo>(null);

  // Borrador del formulario de Filtros y Filtros efectivamente aplicados al pulsar "Buscar"
  const [borradorFiltros, setBorradorFiltros] = useState<FiltrosAplicados>(FILTROS_VACIOS);
  const [filtrosActivos, setFiltrosActivos] = useState<FiltrosAplicados>(FILTROS_VACIOS);
  const [comisariasDesplegado, setComisariasDesplegado] = useState(false);
  const [busquedaComisaria, setBusquedaComisaria] = useState('');

  const [estadosSeleccionados, setEstadosSeleccionados] = useState<EstadoHecho[]>([
    'ACTIVO',
    'EN_INVESTIGACION',
    'ESCLARECIDO',
  ]);

  // Capas y herramientas GIS
  const [capaMapa, setCapaMapa] = useState<CapaMapa>(CAPA_POR_DEFECTO);
  const [mostrarPines, setMostrarPines] = useState<boolean>(true);
  const [heatmapActivo, setHeatmapActivo] = useState<boolean>(false);
  const [mostrarJurisdicciones, setMostrarJurisdicciones] = useState<boolean>(true);
  const [jurisdiccionesGeo, setJurisdiccionesGeo] = useState<JurisdiccionesFeatureCollection | null>(null);
  const [escalaDenominador, setEscalaDenominador] = useState<number>(() =>
    calcularEscalaDenominador(TUCUMAN_CENTER[0], TUCUMAN_ZOOM)
  );

  // Regla de medición de distancia
  const [modoMedir, setModoMedir] = useState<boolean>(false);
  const [puntosMedicion, setPuntosMedicion] = useState<Array<[number, number]>>([]);
  const modoMedirRef = useRef<boolean>(false);
  modoMedirRef.current = modoMedir;

  // Datos y selección en el mapa
  const [registros, setRegistros] = useState<ProcedimientoResumen[]>([]);
  const [cargando, setCargando] = useState<boolean>(false);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [pinSeleccionadoPopup, setPinSeleccionadoPopup] = useState<ProcedimientoResumen | null>(null);
  const [puntoActivo, setPuntoActivo] = useState<PuntoMapaActivo | null>(null);

  // Tabla de atributos desplegable desde la base de la página
  const [tablaAtributosAbierta, setTablaAtributosAbierta] = useState<boolean>(false);
  const [tablaExpandida, setTablaExpandida] = useState<boolean>(false);
  const [filtroAtributos, setFiltroAtributos] = useState<string>('');
  const [confirmBorrarId, setConfirmBorrarId] = useState<number | null>(null);
  const [borrandoId, setBorrandoId] = useState<number | null>(null);

  // Buscador de direcciones / parajes (Nominatim)
  const [busquedaDir, setBusquedaDir] = useState('');
  const [buscandoDir, setBuscandoDir] = useState(false);
  const [sugerenciasDir, setSugerenciasDir] = useState<ResultadoNominatim[]>([]);

  // Refs Leaflet
  const leafletContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletLayersRef = useRef<Record<CapaMapa, L.Layer> | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const heatLayerRef = useRef<LeafletCanvasHeatmap | null>(null);
  const jurisdiccionesLayerRef = useRef<L.GeoJSON | null>(null);
  const medicionLayerRef = useRef<L.LayerGroup | null>(null);
  const tempPinRef = useRef<L.Marker | null>(null);
  const markersByIdRef = useRef<Map<number, { marker: L.Marker; reg: ProcedimientoResumen }>>(new Map());
  const prevSelectedPinIdRef = useRef<number | null>(null);
  const pinesAnimadosRef = useRef<ProcedimientoResumen[] | null>(null);
  const manejarClicRef = useRef<(lat: number, lng: number) => void>(() => {});

  // Cargar polígonos oficiales de las 130 Comisarías
  useEffect(() => {
    cargarJurisdiccionesGeoJson()
      .then((data) => setJurisdiccionesGeo(data))
      .catch((err) => console.warn('No se pudo cargar jurisdicciones GeoJSON:', err));
  }, []);

  // Todas las Comisarías de la Regional elegida en el borrador, ordenadas por Regional (Capital -> Oeste -> Norte -> Sur -> Este) y luego naturalmente
  const comisariasDeRegionalBorrador = useMemo(() => {
    if (!jurisdiccionesGeo) return [];
    return jurisdiccionesGeo.features
      .filter((f) => !borradorFiltros.regional || f.properties.unidad_regional === borradorFiltros.regional)
      .map((f) => ({
        nombre: f.properties.nombre,
        etiqueta: formatearNombreComisaria(f.properties.nombre),
        unidadRegional: f.properties.unidad_regional,
        etiquetaUr: etiquetaRegional(f.properties.unidad_regional) || f.properties.unidad_regional,
        colorUr: colorRegional(f.properties.unidad_regional),
        regionalCorta: etiquetaRegional(f.properties.unidad_regional).replace(/^Regional\s+/i, ''),
      }))
      .sort((a, b) => {
        const ordDiff = ordenRegional(a.unidadRegional) - ordenRegional(b.unidadRegional);
        if (ordDiff !== 0) return ordDiff;
        return a.etiqueta.localeCompare(b.etiqueta, 'es', { numeric: true, sensitivity: 'base' });
      });
  }, [jurisdiccionesGeo, borradorFiltros.regional]);

  // Lista filtrada por el buscador rápido "Buscar comisaría..."
  const comisariasDisponibles = useMemo(() => {
    const q = normalizarTextoSinTildes(busquedaComisaria.trim());
    if (!q) return comisariasDeRegionalBorrador;
    return comisariasDeRegionalBorrador.filter(
      (item) =>
        normalizarTextoSinTildes(item.etiqueta).includes(q) ||
        normalizarTextoSinTildes(item.nombre).includes(q) ||
        normalizarTextoSinTildes(item.etiquetaUr).includes(q)
    );
  }, [comisariasDeRegionalBorrador, busquedaComisaria]);

  // Agrupación visual por Regional: Regional Capital -> Regional Oeste -> Regional Norte -> Regional Sur -> Regional Este
  const gruposComisariasDisponibles = useMemo(() => {
    const mapa = new Map<
      string,
      {
        codigo: string;
        etiqueta: string;
        color: string;
        items: typeof comisariasDisponibles;
      }
    >();

    for (const ur of UNIDADES_REGIONALES_TUCUMAN) {
      mapa.set(ur.codigo, {
        codigo: ur.codigo,
        etiqueta: ur.etiqueta,
        color: ur.color,
        items: [],
      });
    }

    for (const item of comisariasDisponibles) {
      const key = item.unidadRegional || 'OTRA';
      if (!mapa.has(key)) {
        mapa.set(key, {
          codigo: key,
          etiqueta: item.etiquetaUr || 'Otras jurisdicciones',
          color: item.colorUr,
          items: [],
        });
      }
      mapa.get(key)!.items.push(item);
    }

    return Array.from(mapa.values()).filter((g) => g.items.length > 0);
  }, [comisariasDisponibles]);

  // Resolver IDs de jurisdicción cuando se filtran comisarías específicas
  const jurisdiccionIdsActivos = useMemo(() => {
    if (filtrosActivos.comisariasNombres.length === 0) return '';
    const setUpper = new Set(filtrosActivos.comisariasNombres.map((n) => n.trim().toUpperCase()));
    const ids = catalogos.jurisdicciones
      .filter((j) => setUpper.has(j.nombre.trim().toUpperCase()))
      .map((j) => j.id);
    return ids.join(',');
  }, [filtrosActivos.comisariasNombres, catalogos.jurisdicciones]);

  // Cantidad de filtros activos para mostrar en el badge azul "Filtros [N]"
  const cantidadFiltrosActivos = useMemo(() => {
    let n = 0;
    if (filtrosActivos.fechaDesde || filtrosActivos.fechaHasta) n++;
    if (filtrosActivos.regional) n++;
    if (filtrosActivos.comisariasNombres.length > 0 || filtrosActivos.ningunaComisaria) n++;
    if (filtrosActivos.delitoId) n++;
    if (filtrosActivos.elementoSustraido) n++;
    if (filtrosActivos.lugarHechoId) n++;
    if (filtrosActivos.dependenciaId) n++;
    if (filtrosActivos.claseRegistro) n++;
    return n;
  }, [filtrosActivos]);

  // Consultar registros filtrados desde el backend
  const cargarRegistrosMapa = async () => {
    setCargando(true);
    try {
      if (
        filtrosActivos.ningunaComisaria ||
        (filtrosActivos.comisariasNombres.length > 0 && !jurisdiccionIdsActivos)
      ) {
        setRegistros([]);
        return;
      }

      const data = await api.listarProcedimientos({
        fecha_desde: filtrosActivos.fechaDesde || undefined,
        fecha_hasta: filtrosActivos.fechaHasta || undefined,
        dependencia_id: filtrosActivos.dependenciaId || undefined,
        delito_id: filtrosActivos.delitoId || undefined,
        lugar_hecho_id: filtrosActivos.lugarHechoId || undefined,
        elemento_sustraido: filtrosActivos.elementoSustraido || undefined,
        unidad_regional: filtrosActivos.regional || undefined,
        jurisdiccion_ids: jurisdiccionIdsActivos || undefined,
        clase_registro: filtrosActivos.claseRegistro || undefined,
        estado_hecho: estadosSeleccionados.length > 0 ? estadosSeleccionados.join(',') : 'NINGUNO',
      });
      setRegistros(data);
    } catch (err) {
      console.error('Error cargando puntos del mapa:', err);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarRegistrosMapa();
  }, [
    filtrosActivos,
    jurisdiccionIdsActivos,
    estadosSeleccionados.join(','),
    refreshTrigger,
  ]);

  const registrosGeorreferenciados = useMemo(
    () => registros.filter((r) => esCoordValidaArgentina(r.latitud, r.longitud)),
    [registros]
  );

  // Enfocar automáticamente la zona de la provincia (Comisarías o Regional) al aplicar el filtro "Buscar"
  const enfocarZonaFiltrada = (filtros: FiltrosAplicados) => {
    const map = leafletMapRef.current;
    if (!map) return;

    if (jurisdiccionesGeo && (filtros.comisariasNombres.length > 0 || filtros.regional)) {
      const setCom = new Set(filtros.comisariasNombres);
      const featuresZona = jurisdiccionesGeo.features.filter((f) =>
        setCom.size > 0
          ? setCom.has(f.properties.nombre)
          : f.properties.unidad_regional === filtros.regional
      );

      if (featuresZona.length > 0) {
        const tempGeo = L.geoJSON({ type: 'FeatureCollection', features: featuresZona } as any);
        const bounds = tempGeo.getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [42, 42], maxZoom: 14, animate: true });
          return;
        }
      }
    }

    // Si no se filtró una zona geográfica específica, encuadrar Tucumán
    map.setView(TUCUMAN_CENTER, TUCUMAN_ZOOM, { animate: true });
  };

  const aplicarBusquedaFiltros = (e?: React.FormEvent) => {
    e?.preventDefault();
    setFiltrosActivos({ ...borradorFiltros });
    setMostrarJurisdicciones(true);
    enfocarZonaFiltrada(borradorFiltros);
    setComisariasDesplegado(false);
    setFlyout(null);
  };

  const cambiarRegionalRapida = (nuevaRegional: string) => {
    const actualizado: FiltrosAplicados = {
      ...filtrosActivos,
      regional: nuevaRegional,
      comisariasNombres: [],
      ningunaComisaria: false,
    };
    setBorradorFiltros(actualizado);
    setFiltrosActivos(actualizado);
    setMostrarJurisdicciones(true);
    enfocarZonaFiltrada(actualizado);
  };

  const limpiarTodosLosFiltros = () => {
    setBorradorFiltros(FILTROS_VACIOS);
    setFiltrosActivos(FILTROS_VACIOS);
    setBusquedaComisaria('');
    setComisariasDesplegado(false);
    setEstadosSeleccionados(['ACTIVO', 'EN_INVESTIGACION', 'ESCLARECIDO']);
    setPuntoActivo(null);
    setPinSeleccionadoPopup(null);
    leafletMapRef.current?.setView(TUCUMAN_CENTER, TUCUMAN_ZOOM, { animate: true });
  };

  // Manejar clic sobre el mapa (o agregar punto a la regla si modoMedir está activo)
  const manejarClicPunto = async (lat: number, lng: number) => {
    if (modoMedirRef.current) {
      setPuntosMedicion((prev) => [...prev, [lat, lng]]);
      return;
    }

    setPinSeleccionadoPopup(null);
    setSugerenciasDir([]);
    const jur = detectarJurisdiccionExacta(lat, lng, catalogos.jurisdicciones, jurisdiccionesGeo);
    setPuntoActivo({
      lat,
      lng,
      direccion: 'Consultando ubicación…',
      origen: 'CLIC',
      jurisdiccionId: jur.id,
      jurisdiccionNombre: jur.nombre,
      unidadRegional: jur.unidadRegional,
    });

    const dir = await reverseNominatim(lat, lng);
    setPuntoActivo((prev) =>
      prev && prev.lat === lat && prev.lng === lng
        ? { ...prev, direccion: dir || `Punto ${lat.toFixed(5)}, ${lng.toFixed(5)}` }
        : prev
    );
  };
  manejarClicRef.current = manejarClicPunto;

  // Inicialización del Mapa General (Leaflet + Capas gratuitas Google/OSM/Esri)
  useEffect(() => {
    if (!leafletContainerRef.current || leafletMapRef.current) return;

    const map = L.map(leafletContainerRef.current, {
      center: TUCUMAN_CENTER,
      zoom: TUCUMAN_ZOOM,
      zoomControl: false,
      maxBounds: [
        [ARG_BOUNDS.south, ARG_BOUNDS.west],
        [ARG_BOUNDS.north, ARG_BOUNDS.east],
      ],
      maxBoundsViscosity: 0.7,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

    const googleSubdomains = ['mt0', 'mt1', 'mt2', 'mt3'];

    const capas: Record<CapaMapa, L.Layer> = {
      GOOGLE_HIBRIDO: L.tileLayer('https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        subdomains: googleSubdomains,
        attribution: '&copy; Google Maps (Híbrido)',
      }),
      GOOGLE_SATELITE: L.tileLayer('https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        subdomains: googleSubdomains,
        attribution: '&copy; Google Maps (Satélite)',
      }),
      GOOGLE_CALLES: L.tileLayer('https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        subdomains: googleSubdomains,
        attribution: '&copy; Google Maps (Calles)',
      }),
      OSM: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }),
      GOOGLE_TERRENO: L.tileLayer('https://{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}', {
        maxZoom: 20,
        subdomains: googleSubdomains,
        attribution: '&copy; Google Maps (Terreno)',
      }),
      ESRI_SAT: L.layerGroup([
        L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          { maxZoom: 19, attribution: 'Satélite &copy; Esri World Imagery' }
        ),
        L.tileLayer(
          'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          { maxZoom: 19, opacity: 0.95 }
        ),
      ]),
    };

    capas[capaMapa].addTo(map);

    const markersGroup = L.layerGroup().addTo(map);
    const medicionGroup = L.layerGroup().addTo(map);
    const heatLayer = new LeafletCanvasHeatmap([], 36);

    const actualizarEscala = () => {
      const c = map.getCenter();
      setEscalaDenominador(calcularEscalaDenominador(c.lat, map.getZoom()));
    };

    map.on('zoomend moveend', actualizarEscala);

    map.on('mousemove', (ev: L.LeafletMouseEvent) => {
      setCursorCoords({
        lat: Number(ev.latlng.lat.toFixed(5)),
        lng: Number(ev.latlng.lng.toFixed(5)),
      });
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      const lat = Number(ev.latlng.lat.toFixed(6));
      const lng = Number(ev.latlng.lng.toFixed(6));
      if (!esCoordValidaArgentina(lat, lng)) return;
      manejarClicRef.current(lat, lng);
    });

    leafletMapRef.current = map;
    leafletLayersRef.current = capas;
    markersLayerRef.current = markersGroup;
    medicionLayerRef.current = medicionGroup;
    heatLayerRef.current = heatLayer;

    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      leafletMapRef.current = null;
      leafletLayersRef.current = null;
      markersLayerRef.current = null;
      medicionLayerRef.current = null;
      heatLayerRef.current = null;
      jurisdiccionesLayerRef.current = null;
      tempPinRef.current = null;
    };
  }, []);

  // Cambio de capa base
  useEffect(() => {
    const map = leafletMapRef.current;
    const capas = leafletLayersRef.current;
    if (!map || !capas) return;

    (Object.keys(capas) as CapaMapa[]).forEach((key) => {
      const layer = capas[key];
      if (key === capaMapa) {
        if (!map.hasLayer(layer)) layer.addTo(map);
      } else if (map.hasLayer(layer)) {
        map.removeLayer(layer);
      }
    });

    const c = map.getCenter();
    if (!esCoordValidaArgentina(c.lat, c.lng)) {
      map.setView(TUCUMAN_CENTER, TUCUMAN_ZOOM, { animate: false });
    }
    map.invalidateSize();
  }, [capaMapa]);

  const jurisdiccionActivaNombre = puntoActivo?.jurisdiccionNombre || null;

  // Capa de Jurisdicciones de Comisarías (filtrada por Regional / Comisarías seleccionadas)
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map) return;

    if (jurisdiccionesLayerRef.current) {
      map.removeLayer(jurisdiccionesLayerRef.current);
      jurisdiccionesLayerRef.current = null;
    }

    if (!mostrarJurisdicciones || !jurisdiccionesGeo || filtrosActivos.ningunaComisaria) return;

    const setComisarias = new Set(filtrosActivos.comisariasNombres);
    const filtradas = {
      ...jurisdiccionesGeo,
      features: jurisdiccionesGeo.features.filter((f) => {
        if (setComisarias.size > 0) return setComisarias.has(f.properties.nombre);
        if (filtrosActivos.regional) return f.properties.unidad_regional === filtrosActivos.regional;
        return true;
      }),
    };

    const layer = L.geoJSON(filtradas as any, {
      style: (feature: any) => {
        const col = feature?.properties?.color_ur || '#15803D';
        const nombre = feature?.properties?.nombre || '';
        const seleccionada =
          Boolean(jurisdiccionActivaNombre && nombre === jurisdiccionActivaNombre) ||
          setComisarias.has(nombre);
        return {
          color: seleccionada ? '#FFFFFF' : col,
          weight: seleccionada ? 3 : 1.6,
          opacity: seleccionada ? 1 : 0.88,
          fillColor: col,
          fillOpacity: seleccionada ? 0.34 : 0.1,
        };
      },
      onEachFeature: (feature: any, polyLayer: L.Layer) => {
        const nombre = feature?.properties?.nombre || 'Jurisdicción';
        const nombreLimpio = formatearNombreComisaria(nombre);
        const ur = feature?.properties?.unidad_regional || '';
        const urLabel = etiquetaRegional(ur) || ur;
        (polyLayer as any).bindTooltip(
          `<strong>${nombreLimpio}</strong><br/><span style="font-size:11px;opacity:0.88">${urLabel}</span>`,
          { sticky: true, direction: 'top', opacity: 0.95 }
        );
        polyLayer.on('mouseover', () => {
          const seleccionada =
            Boolean(jurisdiccionActivaNombre && nombre === jurisdiccionActivaNombre) ||
            setComisarias.has(nombre);
          (polyLayer as L.Path).setStyle({
            weight: seleccionada ? 3.2 : 2.5,
            fillOpacity: seleccionada ? 0.4 : 0.22,
          });
        });
        polyLayer.on('mouseout', () => {
          layer.resetStyle(polyLayer as L.Path);
        });
        polyLayer.on('click', (ev: any) => {
          if (ev?.latlng) {
            const lat = Number(ev.latlng.lat.toFixed(6));
            const lng = Number(ev.latlng.lng.toFixed(6));
            if (esCoordValidaArgentina(lat, lng)) {
              L.DomEvent.stopPropagation(ev);
              manejarClicRef.current(lat, lng);
            }
          }
        });
      },
    }).addTo(map);

    layer.bringToBack();
    jurisdiccionesLayerRef.current = layer;
  }, [
    mostrarJurisdicciones,
    filtrosActivos.regional,
    filtrosActivos.comisariasNombres,
    jurisdiccionesGeo,
    jurisdiccionActivaNombre,
  ]);

  // Dibujar regla de medición de distancia
  const distanciaTotalMetros = useMemo(() => {
    if (puntosMedicion.length < 2) return 0;
    let total = 0;
    for (let i = 1; i < puntosMedicion.length; i++) {
      const a = L.latLng(puntosMedicion[i - 1][0], puntosMedicion[i - 1][1]);
      const b = L.latLng(puntosMedicion[i][0], puntosMedicion[i][1]);
      total += a.distanceTo(b);
    }
    return total;
  }, [puntosMedicion]);

  useEffect(() => {
    const group = medicionLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (puntosMedicion.length === 0) return;

    if (puntosMedicion.length >= 2) {
      L.polyline(puntosMedicion, {
        color: '#EA580C',
        weight: 3,
        dashArray: '6 6',
      }).addTo(group);
    }

    puntosMedicion.forEach((pt, idx) => {
      L.circleMarker(pt, {
        radius: idx === 0 || idx === puntosMedicion.length - 1 ? 5.5 : 4,
        color: '#FFFFFF',
        weight: 2,
        fillColor: '#EA580C',
        fillOpacity: 1,
      }).addTo(group);
    });
  }, [puntosMedicion]);

  // Marcador temporal de punto clicado/buscado
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map) return;

    if (tempPinRef.current) {
      map.removeLayer(tempPinRef.current);
      tempPinRef.current = null;
    }

    if (puntoActivo) {
      const icon = L.divIcon({
        className: 'dgdrya-custom-pin',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:var(--accent-soft);border:2.5px solid var(--accent);box-shadow:0 0 0 2px var(--surface);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:var(--accent);"></div></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      tempPinRef.current = L.marker([puntoActivo.lat, puntoActivo.lng], { icon }).addTo(map);
    }
  }, [puntoActivo]);

  // Renderizado de pines y Heatmap (sin reconstruir toda la capa al seleccionar un solo pin)
  useEffect(() => {
    const map = leafletMapRef.current;
    const markersGroup = markersLayerRef.current;
    const heatLayer = heatLayerRef.current;
    if (!map || !markersGroup || !heatLayer) return;

    markersGroup.clearLayers();
    markersByIdRef.current.clear();

    if (mostrarPines) {
      const animar = !reduce && pinesAnimadosRef.current !== registrosGeorreferenciados;
      pinesAnimadosRef.current = registrosGeorreferenciados;

      registrosGeorreferenciados.forEach((reg, idx) => {
        const isSel = pinSeleccionadoPopup?.id === reg.id;
        const iconHtml = buildDelitoMarkerHtml({
          delitoNombre: reg.delito_nombre,
          tipificacionNombre: reg.tipificacion_nombre,
          modusNombre: reg.modus_operandi_nombre,
          colorPin: reg.color_pin,
          claseRegistro: reg.clase_registro,
          estadoHecho: reg.estado_hecho,
          seleccionado: isSel,
        });

        const esHecho = reg.clase_registro === 'HECHO_DENUNCIADO';
        const divIcon = L.divIcon({
          className: `dgdrya-custom-pin${isSel ? ' is-selected-pin' : ''}`,
          html: animar ? `<div class="pin-in" style="--i:${idx}">${iconHtml}</div>` : iconHtml,
          iconSize: esHecho ? [34, 34] : [34, 40],
          iconAnchor: esHecho ? [17, 17] : [17, 38],
        });

        const marker = L.marker([reg.latitud!, reg.longitud!], {
          icon: divIcon,
          title: `${reg.delito_nombre || reg.tipificacion_nombre || 'Hecho'}${reg.modus_operandi_nombre ? ` · ${reg.modus_operandi_nombre}` : ''}${reg.localidad_paraje ? ` — ${reg.localidad_paraje}` : ''}`,
        });
        marker.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          if (modoMedirRef.current) {
            setPuntosMedicion((prev) => [...prev, [reg.latitud!, reg.longitud!]]);
            return;
          }
          setPuntoActivo(null);
          setPinSeleccionadoPopup(reg);
          map.panTo([reg.latitud!, reg.longitud!], { animate: !reduce, duration: 0.35 });
        });

        markersGroup.addLayer(marker);
        markersByIdRef.current.set(reg.id, { marker, reg });
      });
    }

    prevSelectedPinIdRef.current = pinSeleccionadoPopup?.id ?? null;

    const heatPts = registrosGeorreferenciados.map((r) => ({
      lat: r.latitud!,
      lng: r.longitud!,
      weight: r.clase_registro === 'HECHO_DENUNCIADO' && r.estado_hecho === 'ACTIVO' ? 1.0 : 0.78,
    }));
    heatLayer.setPoints(heatPts);

    if (heatmapActivo) {
      if (!map.hasLayer(heatLayer)) heatLayer.addTo(map);
    } else if (map.hasLayer(heatLayer)) {
      map.removeLayer(heatLayer);
    }
  }, [registrosGeorreferenciados, mostrarPines, heatmapActivo, reduce]);

  // Actualizar únicamente el pin seleccionado/deseleccionado (fluidez inmediata en móvil)
  useEffect(() => {
    const newId = pinSeleccionadoPopup?.id ?? null;
    const oldId = prevSelectedPinIdRef.current;
    if (newId === oldId) return;

    const updateOne = (id: number | null, sel: boolean) => {
      if (id === null) return;
      const entry = markersByIdRef.current.get(id);
      if (!entry) return;
      const { marker, reg } = entry;
      const iconHtml = buildDelitoMarkerHtml({
        delitoNombre: reg.delito_nombre,
        tipificacionNombre: reg.tipificacion_nombre,
        modusNombre: reg.modus_operandi_nombre,
        colorPin: reg.color_pin,
        claseRegistro: reg.clase_registro,
        estadoHecho: reg.estado_hecho,
        seleccionado: sel,
      });
      const esHecho = reg.clase_registro === 'HECHO_DENUNCIADO';
      marker.setIcon(
        L.divIcon({
          className: `dgdrya-custom-pin${sel ? ' is-selected-pin' : ''}`,
          html: sel && !reduce ? `<div class="pin-pop-active">${iconHtml}</div>` : iconHtml,
          iconSize: esHecho ? [34, 34] : [34, 40],
          iconAnchor: esHecho ? [17, 17] : [17, 38],
        })
      );
    };

    updateOne(oldId, false);
    updateOne(newId, true);
    prevSelectedPinIdRef.current = newId;
  }, [pinSeleccionadoPopup?.id, reduce]);

  // Redimensionar mapa cuando se abre/cierra o amplía la Tabla de Atributos
  useEffect(() => {
    const timer = setTimeout(() => {
      leafletMapRef.current?.invalidateSize();
    }, 220);
    return () => clearTimeout(timer);
  }, [tablaAtributosAbierta, tablaExpandida]);

  // Foco externo (ej. luego de guardar un hecho nuevo o desde el Libro)
  useEffect(() => {
    if (!focoMapa || !esCoordValidaArgentina(focoMapa.lat, focoMapa.lng)) return;
    if (reduce) {
      leafletMapRef.current?.setView([focoMapa.lat, focoMapa.lng], 14, { animate: false });
    } else {
      leafletMapRef.current?.flyTo([focoMapa.lat, focoMapa.lng], 14, { duration: 0.65 });
    }
    if (focoMapa.id) {
      const target = registros.find((r) => r.id === focoMapa.id);
      if (target) setPinSeleccionadoPopup(target);
    }
    onLimpiarFocoMapa();
  }, [focoMapa, registros, reduce]);

  // Buscador de direcciones Nominatim
  const ejecutarBusquedaDireccion = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = busquedaDir.trim();
    if (!q) return;

    setBuscandoDir(true);
    setSugerenciasDir([]);
    try {
      const resultados = await buscarNominatimTucuman(q);
      if (resultados.length === 0) {
        onAviso('No se encontraron ubicaciones en Tucumán para esa búsqueda.', 'error');
      } else if (resultados.length === 1) {
        seleccionarResultadoNominatim(resultados[0]);
      } else {
        setSugerenciasDir(resultados);
      }
    } catch {
      onAviso('No se pudo consultar el servicio de búsqueda de direcciones.', 'error');
    } finally {
      setBuscandoDir(false);
    }
  };

  const seleccionarResultadoNominatim = (item: ResultadoNominatim) => {
    const lat = Number(Number(item.lat).toFixed(6));
    const lng = Number(Number(item.lon).toFixed(6));
    setSugerenciasDir([]);
    if (!esCoordValidaArgentina(lat, lng)) {
      onAviso('La ubicación encontrada está fuera de Argentina.', 'error');
      return;
    }
    const dirCorta = item.display_name.split(',').slice(0, 3).join(',').trim();
    const jur = detectarJurisdiccionExacta(lat, lng, catalogos.jurisdicciones, jurisdiccionesGeo);
    setBusquedaDir(dirCorta);
    leafletMapRef.current?.setView([lat, lng], 14, { animate: true });
    setPinSeleccionadoPopup(null);
    setFlyout(null);
    setPuntoActivo({
      lat,
      lng,
      direccion: dirCorta,
      origen: 'BUSQUEDA',
      jurisdiccionId: jur.id,
      jurisdiccionNombre: jur.nombre,
      unidadRegional: jur.unidadRegional,
    });
  };

  const estaComisariaSeleccionadaBorrador = (nombre: string): boolean => {
    if (borradorFiltros.ningunaComisaria) return false;
    if (borradorFiltros.comisariasNombres.length === 0) return true;
    return borradorFiltros.comisariasNombres.includes(nombre);
  };

  const seleccionarTodasComisariasBorrador = () => {
    setBorradorFiltros((prev) => ({
      ...prev,
      comisariasNombres: [],
      ningunaComisaria: false,
    }));
  };

  const seleccionarNingunaComisariaBorrador = () => {
    setBorradorFiltros((prev) => ({
      ...prev,
      comisariasNombres: [],
      ningunaComisaria: true,
    }));
  };

  const toggleGrupoRegionalBorrador = (codigoRegional: string) => {
    const todosNombres = comisariasDeRegionalBorrador.map((c) => c.nombre);
    const nombresGrupo = comisariasDeRegionalBorrador
      .filter((c) => c.unidadRegional === codigoRegional)
      .map((c) => c.nombre);
    if (nombresGrupo.length === 0) return;

    setBorradorFiltros((prev) => {
      const actuales = prev.ningunaComisaria
        ? new Set<string>()
        : prev.comisariasNombres.length === 0
          ? new Set(todosNombres)
          : new Set(prev.comisariasNombres);

      const todasDelGrupoActivas = nombresGrupo.every((n) => actuales.has(n));
      if (todasDelGrupoActivas) {
        for (const n of nombresGrupo) actuales.delete(n);
      } else {
        for (const n of nombresGrupo) actuales.add(n);
      }

      const siguiente = Array.from(actuales);
      if (siguiente.length === 0) {
        return { ...prev, comisariasNombres: [], ningunaComisaria: true };
      }
      if (todosNombres.length > 0 && siguiente.length >= todosNombres.length) {
        return { ...prev, comisariasNombres: [], ningunaComisaria: false };
      }
      return { ...prev, comisariasNombres: siguiente, ningunaComisaria: false };
    });
  };

  const toggleComisariaBorrador = (nombre: string) => {
    const todosNombres = comisariasDeRegionalBorrador.map((c) => c.nombre);
    setBorradorFiltros((prev) => {
      if (prev.ningunaComisaria) {
        return {
          ...prev,
          ningunaComisaria: false,
          comisariasNombres: [nombre],
        };
      }

      if (prev.comisariasNombres.length === 0) {
        const resto = todosNombres.filter((x) => x !== nombre);
        if (resto.length === 0) {
          return { ...prev, comisariasNombres: [], ningunaComisaria: true };
        }
        return { ...prev, comisariasNombres: resto, ningunaComisaria: false };
      }

      const existe = prev.comisariasNombres.includes(nombre);
      const siguiente = existe
        ? prev.comisariasNombres.filter((x) => x !== nombre)
        : [...prev.comisariasNombres, nombre];

      if (siguiente.length === 0) {
        return { ...prev, comisariasNombres: [], ningunaComisaria: true };
      }
      if (todosNombres.length > 0 && siguiente.length >= todosNombres.length) {
        return { ...prev, comisariasNombres: [], ningunaComisaria: false };
      }
      return { ...prev, comisariasNombres: siguiente, ningunaComisaria: false };
    });
  };

  const toggleEstadoFiltro = (estado: EstadoHecho) => {
    setEstadosSeleccionados((prev) =>
      prev.includes(estado) ? prev.filter((e) => e !== estado) : [...prev, estado]
    );
  };

  // Cuadro de Referencia calculado en tiempo real
  const cuadroReferencia = useMemo(() => {
    type FilaRef = {
      clave: string;
      etiqueta: string;
      delitoNombre: string;
      tipificacionNombre: string | null;
      modusNombre: string | null;
      colorPin: string | null;
      cantidad: number;
    };
    type GrupoRef = {
      grupo: string;
      filas: FilaRef[];
      subtotal: number;
    };

    const gruposMap = new Map<string, Map<string, FilaRef>>();
    let esclarecidosSi = 0;
    let esclarecidosParcial = 0;

    for (const r of registrosGeorreferenciados) {
      const grupoNombre = r.delito_nombre || r.tipificacion_nombre || 'Sin tipificación';
      const modusNombre = r.modus_operandi_nombre || null;
      const etiquetaFila = modusNombre || grupoNombre;
      const claveFila = `${grupoNombre}::${etiquetaFila}`;

      if (!gruposMap.has(grupoNombre)) gruposMap.set(grupoNombre, new Map());
      const filasMap = gruposMap.get(grupoNombre)!;

      const prev = filasMap.get(claveFila);
      if (prev) {
        prev.cantidad += 1;
      } else {
        filasMap.set(claveFila, {
          clave: claveFila,
          etiqueta: etiquetaFila,
          delitoNombre: grupoNombre,
          tipificacionNombre: r.tipificacion_nombre || null,
          modusNombre,
          colorPin: r.color_pin || null,
          cantidad: 1,
        });
      }

      if (r.estado_hecho === 'ESCLARECIDO' || r.resuelto) {
        esclarecidosSi += 1;
      } else if (r.estado_hecho === 'EN_INVESTIGACION') {
        esclarecidosParcial += 1;
      }
    }

    const grupos: GrupoRef[] = Array.from(gruposMap.entries())
      .map(([grupo, filasMap]) => {
        const filas = Array.from(filasMap.values()).sort((a, b) => b.cantidad - a.cantidad);
        const subtotal = filas.reduce((acc, f) => acc + f.cantidad, 0);
        return { grupo, filas, subtotal };
      })
      .sort((a, b) => b.subtotal - a.subtotal);

    return {
      grupos,
      total: registrosGeorreferenciados.length,
      esclarecidosSi,
      esclarecidosParcial,
      esclarecidosTotal: esclarecidosSi + esclarecidosParcial,
    };
  }, [registrosGeorreferenciados]);

  const cambiarEstadoPin = async (registro: ProcedimientoResumen, nuevoEstado: EstadoHecho) => {
    try {
      const act = await api.cambiarEstadoProcedimiento(registro.id, nuevoEstado);
      setPinSeleccionadoPopup(act);
      onDatosActualizados();
      onAviso(`Estado actualizado: ${ESTADO_BADGE_STYLES[nuevoEstado].label}`);
    } catch (err: any) {
      onAviso(err?.message || 'No se pudo cambiar el estado.', 'error');
    }
  };

  const eliminarHechoTabla = async (id: number) => {
    setBorrandoId(id);
    try {
      await api.eliminarProcedimiento(id);
      setConfirmBorrarId(null);
      if (pinSeleccionadoPopup?.id === id) setPinSeleccionadoPopup(null);
      onDatosActualizados();
      onAviso(`Hecho #${id} eliminado correctamente`);
    } catch (err: any) {
      onAviso(err?.message || 'No se pudo eliminar el hecho.', 'error');
    } finally {
      setBorrandoId(null);
    }
  };

  const registrosTablaAtributos = useMemo(() => {
    const q = filtroAtributos.trim().toLowerCase();
    if (!q) return registros;
    return registros.filter((r) =>
      [
        String(r.id),
        r.nro_expediente_acta,
        r.delito_nombre,
        r.tipificacion_nombre,
        r.modus_operandi_nombre,
        r.jurisdiccion_nombre,
        etiquetaRegional(r.unidad_regional),
        r.dependencia_nombre,
        r.direccion_hecho,
        r.localidad_paraje,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [registros, filtroAtributos]);

  const descripcionAlcance = useMemo(() => {
    const partes: string[] = [];
    if (filtrosActivos.regional) {
      partes.push(etiquetaRegional(filtrosActivos.regional));
    }
    if (filtrosActivos.comisariasNombres.length === 1) {
      partes.push(filtrosActivos.comisariasNombres[0]);
    } else if (filtrosActivos.comisariasNombres.length > 1) {
      partes.push(`${filtrosActivos.comisariasNombres.length} comisarías`);
    }
    if (filtrosActivos.fechaDesde || filtrosActivos.fechaHasta) {
      partes.push(`${filtrosActivos.fechaDesde || 'inicio'} a ${filtrosActivos.fechaHasta || 'hoy'}`);
    }
    return partes.length > 0 ? partes.join(' · ') : 'Provincia de Tucumán (Vista general)';
  }, [filtrosActivos]);

  const pin = pinSeleccionadoPopup;
  const transicion = { duration: 0.18, ease: easeOut };

  return (
    <div className="gis-shell">
      <div className="gis-main">
        {/* LIENZO PRINCIPAL DEL MAPA GENERAL (DESPEJADO Y MODERNO) */}
        <div className={`map-canvas${cargando ? ' is-loading-pins' : ''}`} aria-busy={cargando}>
          <div
            ref={leafletContainerRef}
            className="leaflet-map"
            style={{ cursor: modoMedir ? 'crosshair' : undefined }}
          />

          {/* DOCK FLOTANTE MODERNO Y ANIMADO */}
          <motion.div
            className="map-dock"
            role="toolbar"
            aria-label="Herramientas del mapa operativo"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: easeOut }}
          >
            <button
              type="button"
              className={`map-dock-btn${flyout === 'BUSCAR_DIR' ? ' active' : ''}`}
              onClick={() => setFlyout((prev) => (prev === 'BUSCAR_DIR' ? null : 'BUSCAR_DIR'))}
            >
              <Search size={15} aria-hidden="true" />
              <span>Buscar</span>
            </button>

            <button
              type="button"
              className={`map-dock-btn${flyout === 'FILTROS' ? ' active' : ''}`}
              onClick={() => {
                setBorradorFiltros(filtrosActivos);
                setFlyout((prev) => {
                  const next = prev === 'FILTROS' ? null : 'FILTROS';
                  if (!next) setComisariasDesplegado(false);
                  return next;
                });
              }}
            >
              <Filter size={15} aria-hidden="true" />
              <span>Filtros</span>
              {cantidadFiltrosActivos > 0 && (
                <span className="map-dock-pill">{cantidadFiltrosActivos}</span>
              )}
            </button>

            <select
              aria-label="Filtrar por Regional"
              title="Filtro rápido por Unidad Regional"
              value={filtrosActivos.regional}
              onChange={(e) => cambiarRegionalRapida(e.target.value)}
              style={{
                height: 34,
                minHeight: 34,
                padding: '0 28px 0 10px',
                borderRadius: 9,
                fontSize: '0.79rem',
                fontWeight: 600,
                border: filtrosActivos.regional
                  ? '1.5px solid var(--accent)'
                  : '1px solid var(--line-strong)',
                background: filtrosActivos.regional ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: 'var(--text-1)',
                width: 'auto',
                cursor: 'pointer',
              }}
            >
              <option value="">Todas las Regionales</option>
              {UNIDADES_REGIONALES.map((ur) => (
                <option key={ur.id} value={ur.id}>
                  {ur.label}
                </option>
              ))}
            </select>

            {cantidadFiltrosActivos > 0 && (
              <button
                type="button"
                className="map-dock-btn"
                onClick={limpiarTodosLosFiltros}
                title="Limpiar filtros activos y volver a toda la provincia"
              >
                <X size={14} aria-hidden="true" />
                <span>Limpiar</span>
              </button>
            )}

            <button
              type="button"
              className={`map-dock-btn${flyout === 'CAPAS' ? ' active' : ''}`}
              onClick={() => setFlyout((prev) => (prev === 'CAPAS' ? null : 'CAPAS'))}
            >
              <Layers size={15} aria-hidden="true" />
              <span>Capas</span>
            </button>

            <button
              type="button"
              className={`map-dock-btn${flyout === 'REFERENCIA' ? ' active' : ''}`}
              onClick={() => setFlyout((prev) => (prev === 'REFERENCIA' ? null : 'REFERENCIA'))}
            >
              <Shapes size={15} aria-hidden="true" />
              <span>Referencia</span>
            </button>

            <span className="map-dock-sep" aria-hidden="true" />

            <button
              type="button"
              className="map-dock-btn active"
              onClick={() =>
                onIrAEstadisticas({
                  fechaDesde: filtrosActivos.fechaDesde || undefined,
                  fechaHasta: filtrosActivos.fechaHasta || undefined,
                  dependenciaId: filtrosActivos.dependenciaId || undefined,
                  unidadRegional: filtrosActivos.regional || undefined,
                  jurisdiccionIds: jurisdiccionIdsActivos || undefined,
                  delitoId: filtrosActivos.delitoId || undefined,
                  claseRegistro: filtrosActivos.claseRegistro || undefined,
                  etiquetaZona: descripcionAlcance,
                })
              }
              title="Ir al Centro estadístico con los filtros actuales del mapa"
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>Analizar todo</span>
            </button>

            <button
              type="button"
              className="map-dock-btn primary"
              onClick={() => {
                if (puntoActivo) {
                  onIrACargaConPunto({
                    lat: puntoActivo.lat,
                    lng: puntoActivo.lng,
                    direccion:
                      puntoActivo.direccion !== 'Consultando ubicación…' ? puntoActivo.direccion : '',
                    jurisdiccionId: puntoActivo.jurisdiccionId ?? null,
                  });
                } else {
                  onIrACargaConPunto(undefined);
                }
              }}
            >
              <PlusCircle size={15} aria-hidden="true" />
              <span>Agregar hecho</span>
            </button>
          </motion.div>

          {/* FLYOUT 1: BUSCADOR DE DIRECCIÓN / PARAJE */}
          <AnimatePresence>
            {flyout === 'BUSCAR_DIR' && (
              <motion.div
                key="flyout-buscar"
                className="map-flyout-modern"
                initial={{ opacity: 0, transform: 'translateY(-6px)' }}
                animate={{ opacity: 1, transform: 'translateY(0px)' }}
                exit={{ opacity: 0, transform: 'translateY(-6px)' }}
                transition={transicion}
              >
                <div className="gis-flyout-head">
                  <strong>Buscar calle, ruta o localidad</strong>
                  <button
                    type="button"
                    className="btn ghost icon sm"
                    onClick={() => setFlyout(null)}
                    aria-label="Cerrar buscador"
                  >
                    <X size={16} />
                  </button>
                </div>
                <form onSubmit={ejecutarBusquedaDireccion} className="gis-flyout-body">
                  <div className="field-with-plus">
                    <input
                      type="search"
                      placeholder="Ej.: Ruta 304, Lules, Trancas, Famaillá…"
                      value={busquedaDir}
                      onChange={(e) => setBusquedaDir(e.target.value)}
                      autoFocus
                    />
                    <button type="submit" className="btn primary sm" disabled={buscandoDir}>
                      {buscandoDir ? '…' : 'Ir'}
                    </button>
                  </div>

                  {sugerenciasDir.length > 0 && (
                    <div style={{ display: 'grid', gap: 4 }}>
                      {sugerenciasDir.map((item, idx) => (
                        <button
                          key={`${item.lat}-${item.lon}-${idx}`}
                          type="button"
                          className="combo-option"
                          style={{ textAlign: 'left', border: '1px solid var(--line)', borderRadius: 6 }}
                          onClick={() => seleccionarResultadoNominatim(item)}
                        >
                          <span style={{ fontSize: '0.8rem', lineHeight: 1.3 }}>{item.display_name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </form>
              </motion.div>
            )}
          </AnimatePresence>

          {/* FLYOUT 2: FILTROS TÁCTICOS MODERNOS + POPOVER LATERAL DE COMISARÍAS CON SWITCHES */}
          <AnimatePresence>
            {flyout === 'FILTROS' && (
              <>
                <motion.form
                  key="flyout-filtros"
                  className="map-flyout-modern"
                  onSubmit={aplicarBusquedaFiltros}
                  initial={{ opacity: 0, transform: 'translateY(-6px)' }}
                  animate={{ opacity: 1, transform: 'translateY(0px)' }}
                  exit={{ opacity: 0, transform: 'translateY(-6px)' }}
                  transition={transicion}
                >
                  <div className="gis-flyout-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Filter size={15} aria-hidden="true" style={{ color: 'var(--accent-text)' }} />
                      <strong>Filtros del Mapa</strong>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {(borradorFiltros.fechaDesde ||
                        borradorFiltros.fechaHasta ||
                        borradorFiltros.regional ||
                        borradorFiltros.comisariasNombres.length > 0 ||
                        borradorFiltros.ningunaComisaria ||
                        borradorFiltros.delitoId ||
                        borradorFiltros.elementoSustraido ||
                        borradorFiltros.lugarHechoId ||
                        borradorFiltros.dependenciaId ||
                        borradorFiltros.claseRegistro) && (
                        <button
                          type="button"
                          className="btn ghost sm"
                          style={{ height: 28, minHeight: 28, padding: '0 8px', fontSize: '0.73rem' }}
                          onClick={() => {
                            setBorradorFiltros(FILTROS_VACIOS);
                            setBusquedaComisaria('');
                          }}
                        >
                          Resetear
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn ghost icon sm"
                        onClick={() => {
                          setComisariasDesplegado(false);
                          setFlyout(null);
                        }}
                        aria-label="Cerrar filtros"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="flt-sectioned-body">
                    {/* 1. PERÍODO (DESDE / HASTA) */}
                    <div className="flt-block">
                      <div className="flt-block-head">
                        <span className="flt-kicker">Período</span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <label style={{ minWidth: 0 }}>
                          <span className="flt-sub-kicker">Desde</span>
                          <input
                            type="date"
                            value={borradorFiltros.fechaDesde}
                            onChange={(e) =>
                              setBorradorFiltros((p) => ({ ...p, fechaDesde: e.target.value }))
                            }
                          />
                        </label>
                        <label style={{ minWidth: 0 }}>
                          <span className="flt-sub-kicker">Hasta</span>
                          <input
                            type="date"
                            value={borradorFiltros.fechaHasta}
                            onChange={(e) =>
                              setBorradorFiltros((p) => ({ ...p, fechaHasta: e.target.value }))
                            }
                          />
                        </label>
                      </div>
                    </div>

                    {/* 2. REGIONAL */}
                    <div className="flt-block">
                      <div className="flt-block-head">
                        <span className="flt-kicker">Regional</span>
                        <span className="flt-count-tag">
                          {comisariasDeRegionalBorrador.length} crías.
                        </span>
                      </div>
                      <select
                        aria-label="Seleccionar Regional"
                        value={borradorFiltros.regional}
                        onChange={(e) => {
                          setBorradorFiltros((p) => ({
                            ...p,
                            regional: e.target.value,
                            comisariasNombres: [],
                            ningunaComisaria: false,
                          }));
                          setBusquedaComisaria('');
                        }}
                      >
                        <option value="">Todas las Regionales</option>
                        {UNIDADES_REGIONALES.map((ur) => (
                          <option key={ur.id} value={ur.id}>
                            {ur.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 3. COMISARÍA (ABRE PANEL LATERAL CON SWITCHES + TODAS / NINGUNA) */}
                    <div className="flt-block">
                      <div className="flt-block-head">
                        <span className="flt-kicker">Comisaría</span>
                        {borradorFiltros.comisariasNombres.length > 0 && (
                          <span className="flt-count-tag">
                            {borradorFiltros.comisariasNombres.length} de {comisariasDeRegionalBorrador.length}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        aria-expanded={comisariasDesplegado}
                        className={`flt-comisaria-trigger${comisariasDesplegado ? ' is-open' : ''}${
                          borradorFiltros.comisariasNombres.length > 0 ? ' has-selection' : ''
                        }`}
                        onClick={() => setComisariasDesplegado((v) => !v)}
                      >
                        <span className="flt-comisaria-trigger-text">
                          <span
                            className={`flt-status-dot${
                              borradorFiltros.ningunaComisaria
                                ? ' none'
                                : borradorFiltros.comisariasNombres.length === 0
                                  ? ' muted'
                                  : ''
                            }`}
                            aria-hidden="true"
                          />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {borradorFiltros.ningunaComisaria
                              ? 'Ninguna seleccionada'
                              : borradorFiltros.comisariasNombres.length === 0
                                ? `Todas (${comisariasDeRegionalBorrador.length})`
                                : borradorFiltros.comisariasNombres.length === 1
                                  ? `1 seleccionada · ${formatearNombreComisaria(borradorFiltros.comisariasNombres[0])}`
                                  : `${borradorFiltros.comisariasNombres.length} seleccionadas`}
                          </span>
                        </span>
                        <ChevronDown
                          size={16}
                          className={`flt-chevron${comisariasDesplegado ? ' open' : ''}`}
                          aria-hidden="true"
                        />
                      </button>

                      {/* Versión integrada para pantallas móviles (< 760px) */}
                      {comisariasDesplegado && (
                        <div className="flt-comisaria-inline">
                          <div className="flt-popover-top">
                            <div className="flt-mass-actions">
                              <button
                                type="button"
                                className="flt-mass-btn all"
                                onClick={seleccionarTodasComisariasBorrador}
                              >
                                <Check size={14} strokeWidth={2.6} />
                                <span>Todas</span>
                              </button>
                              <button
                                type="button"
                                className="flt-mass-btn none"
                                onClick={seleccionarNingunaComisariaBorrador}
                              >
                                <X size={14} strokeWidth={2.6} />
                                <span>Ninguna</span>
                              </button>
                            </div>
                            <div className="flt-search-wrap">
                              <Search size={14} aria-hidden="true" />
                              <input
                                type="text"
                                placeholder="Buscar comisaría..."
                                value={busquedaComisaria}
                                onChange={(e) => setBusquedaComisaria(e.target.value)}
                              />
                              {busquedaComisaria && (
                                <button
                                  type="button"
                                  className="flt-search-clear"
                                  onClick={() => setBusquedaComisaria('')}
                                  aria-label="Limpiar búsqueda"
                                >
                                  <X size={13} />
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="flt-switch-list">
                            {gruposComisariasDisponibles.length === 0 ? (
                              <div style={{ padding: 14, textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-3)' }}>
                                Sin coincidencias para “{busquedaComisaria}”
                              </div>
                            ) : (
                              gruposComisariasDisponibles.map((grupo) => {
                                const activasGrupo = grupo.items.filter((it) =>
                                  estaComisariaSeleccionadaBorrador(it.nombre)
                                ).length;
                                const todasActivas = activasGrupo === grupo.items.length;
                                return (
                                  <div key={grupo.codigo} className="flt-regional-group">
                                    <div className="flt-regional-head">
                                      <span className="flt-regional-title">
                                        <span
                                          className="flt-regional-dot"
                                          style={{ background: grupo.color }}
                                          aria-hidden="true"
                                        />
                                        <span>{grupo.etiqueta}</span>
                                      </span>
                                      <button
                                        type="button"
                                        className={`flt-regional-toggle${todasActivas ? ' all-on' : ''}`}
                                        onClick={() => toggleGrupoRegionalBorrador(grupo.codigo)}
                                        title={
                                          todasActivas
                                            ? `Desmarcar todas las de ${grupo.etiqueta}`
                                            : `Marcar todas las de ${grupo.etiqueta}`
                                        }
                                      >
                                        {activasGrupo}/{grupo.items.length}
                                      </button>
                                    </div>

                                    {grupo.items.map((item) => {
                                      const activa = estaComisariaSeleccionadaBorrador(item.nombre);
                                      return (
                                        <button
                                          key={item.nombre}
                                          type="button"
                                          role="switch"
                                          aria-checked={activa}
                                          className={`flt-switch-row${activa ? ' on' : ''}`}
                                          onClick={() => toggleComisariaBorrador(item.nombre)}
                                        >
                                          <span className="flt-toggle" aria-hidden="true">
                                            <span className="flt-toggle-knob" />
                                          </span>
                                          <span className="flt-switch-name" title={item.nombre}>
                                            {item.etiqueta}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 4. DELITO */}
                    <label className="flt-block">
                      <span className="flt-kicker">Delito</span>
                      <select
                        value={borradorFiltros.delitoId}
                        onChange={(e) =>
                          setBorradorFiltros((p) => ({ ...p, delitoId: e.target.value }))
                        }
                      >
                        <option value="">Todos</option>
                        {catalogos.delitos.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.nombre}
                          </option>
                        ))}
                      </select>
                    </label>

                    {/* 5. ELEMENTO SUSTRAÍDO */}
                    <label className="flt-block">
                      <span className="flt-kicker">Elemento sustraído</span>
                      <select
                        value={borradorFiltros.elementoSustraido}
                        onChange={(e) =>
                          setBorradorFiltros((p) => ({ ...p, elementoSustraido: e.target.value }))
                        }
                      >
                        <option value="">Todos</option>
                        {catalogos.elementosSustraidos.map((el) => (
                          <option key={el.id} value={el.nombre}>
                            {el.nombre}
                          </option>
                        ))}
                      </select>
                    </label>

                    {/* 6. ÁMBITO DE OCURRENCIA */}
                    <label className="flt-block">
                      <span className="flt-kicker">Ámbito de ocurrencia</span>
                      <select
                        value={borradorFiltros.lugarHechoId}
                        onChange={(e) =>
                          setBorradorFiltros((p) => ({ ...p, lugarHechoId: e.target.value }))
                        }
                      >
                        <option value="">Todos</option>
                        {catalogos.lugaresHecho.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.nombre}
                          </option>
                        ))}
                      </select>
                    </label>

                    {/* 7. DEPENDENCIA DGDRyA Y CLASE */}
                    <div className="flt-block">
                      <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 0.9fr', gap: 8 }}>
                        <label style={{ minWidth: 0 }}>
                          <span className="flt-sub-kicker">Dependencia DGDRyA</span>
                          <select
                            value={borradorFiltros.dependenciaId}
                            onChange={(e) =>
                              setBorradorFiltros((p) => ({ ...p, dependenciaId: e.target.value }))
                            }
                          >
                            <option value="">Todas</option>
                            {catalogos.dependencias.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.nombre}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label style={{ minWidth: 0 }}>
                          <span className="flt-sub-kicker">Clase</span>
                          <select
                            value={borradorFiltros.claseRegistro}
                            onChange={(e) =>
                              setBorradorFiltros((p) => ({ ...p, claseRegistro: e.target.value }))
                            }
                          >
                            <option value="">Todos</option>
                            <option value="HECHO_DENUNCIADO">Hechos</option>
                            <option value="PROCEDIMIENTO">Procedimientos</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="gis-flyout-foot">
                    <button type="submit" className="btn primary" style={{ height: 40, fontWeight: 700 }}>
                      <Search size={16} aria-hidden="true" />
                      Buscar
                    </button>
                  </div>
                </motion.form>

                {/* POPOVER FLOTANTE LATERAL DE COMISARÍAS (ESCRITORIO) */}
                <AnimatePresence>
                  {comisariasDesplegado && (
                    <motion.div
                      key="flyout-comisarias-side"
                      className="flt-comisaria-popover"
                      role="dialog"
                      aria-label="Seleccionar comisarías"
                      initial={{ opacity: 0, transform: 'translateX(-8px) scale(0.98)' }}
                      animate={{ opacity: 1, transform: 'translateX(0px) scale(1)' }}
                      exit={{ opacity: 0, transform: 'translateX(-6px) scale(0.98)' }}
                      transition={transicion}
                    >
                      <div className="flt-popover-top">
                        <div className="flt-mass-actions">
                          <button
                            type="button"
                            className="flt-mass-btn all"
                            onClick={seleccionarTodasComisariasBorrador}
                            title="Seleccionar todas las comisarías de la Regional actual"
                          >
                            <Check size={14} strokeWidth={2.7} />
                            <span>Todas</span>
                          </button>
                          <button
                            type="button"
                            className="flt-mass-btn none"
                            onClick={seleccionarNingunaComisariaBorrador}
                            title="Desmarcar todas para elegir comisarías puntuales"
                          >
                            <X size={14} strokeWidth={2.7} />
                            <span>Ninguna</span>
                          </button>
                        </div>

                        <div className="flt-search-wrap">
                          <Search size={14} aria-hidden="true" />
                          <input
                            type="text"
                            placeholder="Buscar comisaría..."
                            value={busquedaComisaria}
                            onChange={(e) => setBusquedaComisaria(e.target.value)}
                            autoFocus
                          />
                          {busquedaComisaria && (
                            <button
                              type="button"
                              className="flt-search-clear"
                              onClick={() => setBusquedaComisaria('')}
                              aria-label="Limpiar búsqueda de comisaría"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flt-switch-list">
                        {gruposComisariasDisponibles.length === 0 ? (
                          <div
                            style={{
                              padding: '18px 12px',
                              textAlign: 'center',
                              fontSize: '0.8rem',
                              color: 'var(--text-3)',
                            }}
                          >
                            No se encontraron comisarías para “{busquedaComisaria}”.
                          </div>
                        ) : (
                          gruposComisariasDisponibles.map((grupo) => {
                            const activasGrupo = grupo.items.filter((it) =>
                              estaComisariaSeleccionadaBorrador(it.nombre)
                            ).length;
                            const todasActivas = activasGrupo === grupo.items.length;
                            return (
                              <div key={grupo.codigo} className="flt-regional-group">
                                <div className="flt-regional-head">
                                  <span className="flt-regional-title">
                                    <span
                                      className="flt-regional-dot"
                                      style={{ background: grupo.color }}
                                      aria-hidden="true"
                                    />
                                    <span>{grupo.etiqueta}</span>
                                  </span>
                                  <button
                                    type="button"
                                    className={`flt-regional-toggle${todasActivas ? ' all-on' : ''}`}
                                    onClick={() => toggleGrupoRegionalBorrador(grupo.codigo)}
                                    title={
                                      todasActivas
                                        ? `Desmarcar todas las de ${grupo.etiqueta}`
                                        : `Marcar todas las de ${grupo.etiqueta}`
                                    }
                                  >
                                    {activasGrupo}/{grupo.items.length}
                                  </button>
                                </div>

                                {grupo.items.map((item) => {
                                  const activa = estaComisariaSeleccionadaBorrador(item.nombre);
                                  return (
                                    <button
                                      key={item.nombre}
                                      type="button"
                                      role="switch"
                                      aria-checked={activa}
                                      className={`flt-switch-row${activa ? ' on' : ''}`}
                                      onClick={() => toggleComisariaBorrador(item.nombre)}
                                    >
                                      <span className="flt-toggle" aria-hidden="true">
                                        <span className="flt-toggle-knob" />
                                      </span>
                                      <span className="flt-switch-name" title={item.nombre}>
                                        {item.etiqueta}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            );
                          })
                        )}
                      </div>

                      <div className="flt-popover-foot">
                        <span>
                          {borradorFiltros.regional
                            ? etiquetaRegional(borradorFiltros.regional)
                            : 'Provincia completa'}
                        </span>
                        <strong>
                          {borradorFiltros.ningunaComisaria
                            ? 0
                            : borradorFiltros.comisariasNombres.length === 0
                              ? comisariasDeRegionalBorrador.length
                              : borradorFiltros.comisariasNombres.length}{' '}
                          / {comisariasDeRegionalBorrador.length} activas
                        </strong>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}
          </AnimatePresence>

          {/* FLYOUT 3: CAPAS Y ESTADOS */}
          <AnimatePresence>
            {flyout === 'CAPAS' && (
              <motion.div
                key="flyout-capas"
                className="map-flyout-modern"
                initial={{ opacity: 0, transform: 'translateY(-6px)' }}
                animate={{ opacity: 1, transform: 'translateY(0px)' }}
                exit={{ opacity: 0, transform: 'translateY(-6px)' }}
                transition={transicion}
              >
                <div className="gis-flyout-head">
                  <strong>Capas y visualización</strong>
                  <button
                    type="button"
                    className="btn ghost icon sm"
                    onClick={() => setFlyout(null)}
                    aria-label="Cerrar capas"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="gis-flyout-body">
                  <span className="gis-field-kicker">Capas operativas</span>
                  <label className="filter-chip">
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={mostrarJurisdicciones}
                      onChange={() => setMostrarJurisdicciones((v) => !v)}
                    />
                    <span className="check-box" aria-hidden="true">
                      <Check size={12} strokeWidth={3} />
                    </span>
                    Límites jurisdiccionales (130 comisarías)
                  </label>

                  <label className="filter-chip">
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={mostrarPines}
                      onChange={() => setMostrarPines((v) => !v)}
                    />
                    <span className="check-box" aria-hidden="true">
                      <Check size={12} strokeWidth={3} />
                    </span>
                    Pines de hechos y procedimientos
                  </label>

                  <label className="filter-chip">
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={heatmapActivo}
                      onChange={() => setHeatmapActivo((v) => !v)}
                    />
                    <span className="check-box" aria-hidden="true">
                      <Check size={12} strokeWidth={3} />
                    </span>
                    <Flame size={14} aria-hidden="true" />
                    Mapa de calor (concentración)
                  </label>

                  <span className="gis-field-kicker" style={{ marginTop: 6 }}>
                    Estados visibles
                  </span>
                  <div className="chip-grid">
                    {ESTADOS_FILTRO.map((est) => (
                      <label key={est.code} className="filter-chip">
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={estadosSeleccionados.includes(est.code)}
                          onChange={() => toggleEstadoFiltro(est.code)}
                        />
                        <span className="check-box" aria-hidden="true">
                          <Check size={12} strokeWidth={3} />
                        </span>
                        {est.label}
                      </label>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* FLYOUT 4: CUADRO DE REFERENCIA DE ÍCONOS Y ESCLARECIDOS */}
          <AnimatePresence>
            {flyout === 'REFERENCIA' && (
              <motion.div
                key="flyout-referencia"
                className="map-flyout-modern"
                initial={{ opacity: 0, transform: 'translateY(-6px)' }}
                animate={{ opacity: 1, transform: 'translateY(0px)' }}
                exit={{ opacity: 0, transform: 'translateY(-6px)' }}
                transition={transicion}
              >
                <div className="gis-flyout-head">
                  <strong>Cuadro de referencia ({cuadroReferencia.total})</strong>
                  <button
                    type="button"
                    className="btn ghost icon sm"
                    onClick={() => setFlyout(null)}
                    aria-label="Cerrar referencia"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="gis-flyout-body">
                  {cuadroReferencia.grupos.length === 0 ? (
                    <p className="field-hint" style={{ margin: 0 }}>
                      Sin registros visibles con los filtros actuales.
                    </p>
                  ) : (
                    <div className="ref-box">
                      {cuadroReferencia.grupos.map((g) => (
                        <div key={g.grupo} className="ref-group">
                          <div className="ref-group-title">{g.grupo}</div>
                          {g.filas.map((f) => (
                            <div key={f.clave} className="ref-row">
                              <span className="ref-row-label" title={f.etiqueta}>
                                <DelitoIconSvg
                                  delitoNombre={f.delitoNombre}
                                  tipificacionNombre={f.tipificacionNombre}
                                  modusNombre={f.modusNombre}
                                  colorPin={f.colorPin}
                                  size={19}
                                />
                                <span>{f.etiqueta}</span>
                              </span>
                              <b>{f.cantidad}</b>
                            </div>
                          ))}
                          <div className="ref-subtotal">
                            <span>SUBTOTAL</span>
                            <span>{g.subtotal}</span>
                          </div>
                        </div>
                      ))}

                      <div className="ref-total-bar">
                        <span>TOTAL GENERAL</span>
                        <span>{cuadroReferencia.total}</span>
                      </div>

                      <div className="ref-esclarecidos">
                        <div className="ref-group-title">ESCLARECIDOS</div>
                        <div className="ref-row">
                          <span className="ref-row-label">
                            <span className="ref-dot" style={{ background: '#16A34A' }} aria-hidden="true" />
                            <span>SI</span>
                          </span>
                          <b>{cuadroReferencia.esclarecidosSi}</b>
                        </div>
                        <div className="ref-row">
                          <span className="ref-row-label">
                            <span className="ref-dot" style={{ background: '#F97316' }} aria-hidden="true" />
                            <span>PARCIALMENTE / En investigación</span>
                          </span>
                          <b>{cuadroReferencia.esclarecidosParcial}</b>
                        </div>
                        <div className="ref-subtotal">
                          <span>TOTAL</span>
                          <span>{cuadroReferencia.esclarecidosTotal}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* WIDGET COMPACTO Y MODERNO SUPERIOR DERECHO */}
          <motion.div
            className="map-topright-modern"
            aria-label="Mapa base, medición y escala"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.05, ease: easeOut }}
          >
            <select
              aria-label="Mapa base"
              value={capaMapa}
              onChange={(e) => setCapaMapa(e.target.value as CapaMapa)}
            >
              {(['Google Maps', 'Mapas alternativos'] as const).map((grupo) => (
                <optgroup key={grupo} label={grupo}>
                  {CAPAS_MAPA.filter((c) => c.grupo === grupo).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <button
              type="button"
              className={`map-dock-btn${modoMedir ? ' active' : ''}`}
              style={{ height: 34, padding: '0 10px' }}
              onClick={() => {
                setModoMedir((v) => !v);
                setPuntosMedicion([]);
              }}
              title="Medir distancia entre puntos en el mapa"
            >
              <Ruler size={15} aria-hidden="true" />
              <span>
                {modoMedir
                  ? puntosMedicion.length < 2
                    ? 'Medir…'
                    : formatearDistancia(distanciaTotalMetros)
                  : 'Regla'}
              </span>
            </button>

            <button
              type="button"
              className="btn ghost icon sm"
              onClick={() =>
                reduce
                  ? leafletMapRef.current?.setView(TUCUMAN_CENTER, TUCUMAN_ZOOM, { animate: false })
                  : leafletMapRef.current?.flyTo(TUCUMAN_CENTER, TUCUMAN_ZOOM, { duration: 0.6 })
              }
              title="Centrar toda la provincia de Tucumán"
              aria-label="Centrar Tucumán"
            >
              <Crosshair size={16} aria-hidden="true" />
            </button>

            <span className="map-scale-pill" title="Escala cartográfica aproximada">
              1 : {escalaDenominador.toLocaleString('es-AR')}
            </span>
          </motion.div>

          {/* ROSA DE LOS VIENTOS CARTOGRÁFICA */}
          <div className="gis-compass" aria-hidden="true">
            <svg width="46" height="46" viewBox="0 0 48 48">
              <text x="24" y="9" textAnchor="middle" fontSize="8" fontWeight="800" fill="#1E293B">N</text>
              <text x="24" y="46" textAnchor="middle" fontSize="7" fontWeight="700" fill="#475569">S</text>
              <text x="44" y="26.5" textAnchor="middle" fontSize="7" fontWeight="700" fill="#475569">E</text>
              <text x="4" y="26.5" textAnchor="middle" fontSize="7" fontWeight="700" fill="#475569">O</text>
              <polygon points="24,11 27,24 24,22 21,24" fill="#0F172A" />
              <polygon points="24,37 27,24 24,26 21,24" fill="#94A3B8" />
              <polygon points="37,24 24,21 26,24 24,27" fill="#64748B" />
              <polygon points="11,24 24,21 22,24 24,27" fill="#64748B" />
              <circle cx="24" cy="24" r="2" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1" />
            </svg>
          </div>

          {/* TARJETA LIMPIA DE PUNTO SELECCIONADO (REDIRIGE AL MÓDULO DE CARGA) */}
          <AnimatePresence>
            {puntoActivo && !pin && !modoMedir && (
              <motion.section
                key={`${puntoActivo.lat}-${puntoActivo.lng}`}
                className="map-point-card"
                aria-label="Punto seleccionado en el mapa"
                initial={{ opacity: 0, transform: 'translate(-50%, 10px)' }}
                animate={{ opacity: 1, transform: 'translate(-50%, 0px)' }}
                exit={{ opacity: 0, transform: 'translate(-50%, 10px)' }}
                transition={transicion}
              >
                <div className="map-point-head">
                  <span className="map-point-icon" aria-hidden="true">
                    <MapPin size={18} />
                  </span>
                  <div className="map-point-copy">
                    <span className="map-point-kicker">Ubicación seleccionada</span>
                    <h3 className="map-point-title" title={puntoActivo.direccion}>
                      {puntoActivo.direccion}
                    </h3>
                  </div>
                  <button
                    type="button"
                    className="btn ghost icon sm"
                    onClick={() => setPuntoActivo(null)}
                    aria-label="Cerrar ubicación seleccionada"
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                </div>

                <div className="map-point-meta">
                  <span className="map-point-chip" title="Coordenadas Latitud / Longitud">
                    {puntoActivo.lat.toFixed(5)}, {puntoActivo.lng.toFixed(5)}
                  </span>
                  {puntoActivo.jurisdiccionNombre && (
                    <span className="map-point-chip jur">
                      <ShieldCheck size={12} aria-hidden="true" />
                      {puntoActivo.jurisdiccionNombre}
                      {puntoActivo.unidadRegional
                        ? ` · ${etiquetaRegional(puntoActivo.unidadRegional)}`
                        : ''}
                    </span>
                  )}
                </div>

                <div className="map-point-actions">
                  <a
                    href={streetViewUrl(puntoActivo.lat, puntoActivo.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn sm"
                    title="Abrir este punto en Google Street View"
                  >
                    <Compass size={15} aria-hidden="true" />
                    <span>Abrir en Street View</span>
                    <ExternalLink size={13} aria-hidden="true" />
                  </a>

                  <button
                    type="button"
                    className="btn primary sm"
                    onClick={() => {
                      onIrACargaConPunto({
                        lat: puntoActivo.lat,
                        lng: puntoActivo.lng,
                        direccion:
                          puntoActivo.direccion !== 'Consultando ubicación…'
                            ? puntoActivo.direccion
                            : '',
                        jurisdiccionId: puntoActivo.jurisdiccionId ?? null,
                      });
                    }}
                  >
                    <PlusCircle size={15} aria-hidden="true" />
                    <span>Ir a cargar hecho</span>
                  </button>
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          {/* TARJETA DE PIN SELECCIONADO */}
          <AnimatePresence>
            {pin && (
              <motion.section
                key={pin.id}
                className="pin-card"
                aria-label="Registro seleccionado"
                initial={reduce ? { opacity: 0 } : { opacity: 0, transform: 'translateY(8px) scale(0.97)' }}
                animate={reduce ? { opacity: 1 } : { opacity: 1, transform: 'translateY(0px) scale(1)' }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, transform: 'translateY(4px) scale(0.98)' }}
                transition={transicion}
              >
                <div className="pin-card-head">
                  <span className={`kind${pin.clase_registro === 'PROCEDIMIENTO' ? '' : ' hecho'}`}>
                    <DelitoIconSvg
                      delitoNombre={pin.delito_nombre}
                      tipificacionNombre={pin.tipificacion_nombre}
                      modusNombre={pin.modus_operandi_nombre}
                      colorPin={pin.color_pin}
                      claseRegistro={pin.clase_registro}
                      size={20}
                    />
                    {pin.clase_registro === 'PROCEDIMIENTO' ? 'Procedimiento' : 'Hecho denunciado'}
                  </span>
                  <button
                    type="button"
                    className="btn ghost icon sm"
                    onClick={() => setPinSeleccionadoPopup(null)}
                    aria-label="Cerrar registro"
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>

                <div className="pin-card-body">
                  <div className="pin-card-title">
                    <h3>{pin.delito_nombre || pin.tipificacion_nombre || 'Sin tipificación'}</h3>
                    <span className={ESTADO_BADGE_STYLES[pin.estado_hecho].classes}>
                      {ESTADO_BADGE_STYLES[pin.estado_hecho].label}
                    </span>
                  </div>

                  <dl>
                    <dt>Fecha</dt>
                    <dd>{formatFechaHoraAR(pin.fecha_hora)}</dd>
                    {pin.modus_operandi_nombre && (
                      <>
                        <dt>Modus</dt>
                        <dd>{pin.modus_operandi_nombre}</dd>
                      </>
                    )}
                    {pin.jurisdiccion_nombre && (
                      <>
                        <dt>Jurisdicción</dt>
                        <dd>
                          {pin.jurisdiccion_nombre}
                          {pin.unidad_regional ? ` (${etiquetaRegional(pin.unidad_regional)})` : ''}
                        </dd>
                      </>
                    )}
                    <dt>Dependencia</dt>
                    <dd>{pin.dependencia_nombre || '—'}</dd>
                    <dt>Lugar</dt>
                    <dd>{pin.direccion_hecho || pin.localidad_paraje || '—'}</dd>
                    <dt>Coordenadas</dt>
                    <dd>
                      {pin.latitud}, {pin.longitud}
                    </dd>
                  </dl>

                  {pin.observaciones && <p className="pin-card-note">{pin.observaciones}</p>}

                  <div className="pin-card-foot" style={{ flexWrap: 'wrap' }}>
                    {esAdmin && (
                      <select
                        aria-label="Estado del registro"
                        value={pin.estado_hecho}
                        onChange={(e) => cambiarEstadoPin(pin, e.target.value as EstadoHecho)}
                      >
                        {ESTADOS_FILTRO.map((est) => (
                          <option key={est.code} value={est.code}>
                            {est.label}
                          </option>
                        ))}
                      </select>
                    )}

                    {pin.latitud !== null && pin.longitud !== null && (
                      <a
                        href={streetViewUrl(pin.latitud, pin.longitud)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn sm"
                        title="Abrir ubicación del hecho en Google Street View"
                      >
                        <Compass size={15} aria-hidden="true" />
                        Street View
                      </a>
                    )}

                    <button type="button" className="btn primary sm" onClick={() => onAbrirDetalle(pin.id)}>
                      <Eye size={16} aria-hidden="true" />
                      Ver ficha
                    </button>
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          {!pin && !puntoActivo && (
            <div className="map-hud">
              {cargando
                ? 'Actualizando mapa…'
                : cursorCoords
                  ? `${cursorCoords.lat}, ${cursorCoords.lng} · ${registrosGeorreferenciados.length} hechos en vista`
                  : `Mapa General Tucumán · ${registrosGeorreferenciados.length} hechos en vista`}
            </div>
          )}
        </div>
      </div>

      {/* BARRA DESPLEGABLE INFERIOR SIEMPRE ACCESIBLE EN LA PÁGINA: TABLA DE ATRIBUTOS */}
      <div className="attr-collapsible-wrap">
        <div
          className="attr-pull-bar"
          role="button"
          tabIndex={0}
          aria-expanded={tablaAtributosAbierta}
          onClick={() => setTablaAtributosAbierta((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setTablaAtributosAbierta((v) => !v);
            }
          }}
        >
          <div className="attr-pull-left">
            <Table2 size={16} aria-hidden="true" style={{ color: 'var(--accent)' }} />
            <span>Tabla de atributos</span>
            <span className="tag accent">{registros.length} hechos</span>
          </div>

          <span className="attr-pull-handle" aria-hidden="true" />

          <div className="attr-pull-right">
            {tablaAtributosAbierta && (
              <div
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="input-icon" style={{ width: 'min(240px, 42vw)' }}>
                  <Search size={13} aria-hidden="true" />
                  <input
                    type="search"
                    placeholder="Filtrar en tabla…"
                    value={filtroAtributos}
                    onChange={(e) => setFiltroAtributos(e.target.value)}
                    style={{ height: 28, minHeight: 28, fontSize: '0.76rem' }}
                  />
                </div>
                <button
                  type="button"
                  className="btn ghost icon sm"
                  onClick={() => setTablaExpandida((v) => !v)}
                  title={tablaExpandida ? 'Tamaño compacto' : 'Ampliar alto de tabla'}
                  aria-label={tablaExpandida ? 'Tamaño compacto' : 'Ampliar alto de tabla'}
                >
                  {tablaExpandida ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>
              </div>
            )}
            <span>{tablaAtributosAbierta ? 'Ocultar' : 'Desplegar'}</span>
            {tablaAtributosAbierta ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {tablaAtributosAbierta && (
            <motion.div
              key="tabla-atributos-body"
              style={{
                height: tablaExpandida ? '52vh' : 275,
                borderTop: '1px solid var(--line)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
              initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, height: tablaExpandida ? 420 : 275 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={transicion}
            >
              <div className="attr-drawer-body">
                {registrosTablaAtributos.length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-2)', fontSize: '0.84rem' }}>
                    No hay hechos para mostrar con los filtros aplicados.
                  </div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>ID / Sumario</th>
                        <th>Fecha</th>
                        <th>Tipificación / Delito</th>
                        <th>Modus operandi</th>
                        <th>Jurisdicción / Regional</th>
                        <th>Dependencia</th>
                        <th>Dirección / Paraje</th>
                        <th>Estado</th>
                        <th className="num">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {registrosTablaAtributos.map((r) => {
                        const est = ESTADO_BADGE_STYLES[r.estado_hecho];
                        const confirmando = confirmBorrarId === r.id;
                        const borrando = borrandoId === r.id;
                        return (
                          <tr key={r.id}>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <strong className="cell-strong">#{r.id}</strong>
                              {r.nro_expediente_acta && (
                                <span className="cell-secondary">{r.nro_expediente_acta}</span>
                              )}
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              {formatFechaHoraAR(r.fecha_hora)}
                            </td>
                            <td>
                              <div className="attr-delito-cell">
                                <DelitoIconSvg
                                  delitoNombre={r.delito_nombre}
                                  tipificacionNombre={r.tipificacion_nombre}
                                  modusNombre={r.modus_operandi_nombre}
                                  colorPin={r.color_pin}
                                  claseRegistro={r.clase_registro}
                                  size={22}
                                />
                                <div>
                                  <span className="cell-strong">
                                    {r.delito_nombre || r.tipificacion_nombre || 'Sin tipificación'}
                                  </span>
                                  <span className="cell-secondary">
                                    {r.clase_registro === 'PROCEDIMIENTO' ? 'Procedimiento' : 'Hecho denunciado'}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td>{r.modus_operandi_nombre || '—'}</td>
                            <td>
                              <span className="cell-strong">{r.jurisdiccion_nombre || '—'}</span>
                              {r.unidad_regional && (
                                <span className="cell-secondary">{etiquetaRegional(r.unidad_regional)}</span>
                              )}
                            </td>
                            <td>
                              <span>{r.dependencia_nombre || '—'}</span>
                              {esAdmin && r.usuario_carga && (
                                <span className="cell-secondary" title="Operador que cargó el registro">
                                  Cargó: {r.usuario_carga}
                                </span>
                              )}
                            </td>
                            <td>{r.direccion_hecho || r.localidad_paraje || '—'}</td>
                            <td>
                              <span className={est.classes}>{est.label}</span>
                            </td>
                            <td className="num" style={{ whiteSpace: 'nowrap' }}>
                              {confirmando ? (
                                <span className="attr-confirm-inline">
                                  <button
                                    type="button"
                                    className="btn sm danger solid"
                                    disabled={borrando}
                                    onClick={() => eliminarHechoTabla(r.id)}
                                  >
                                    {borrando ? 'Borrando…' : 'Confirmar'}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn sm ghost"
                                    disabled={borrando}
                                    onClick={() => setConfirmBorrarId(null)}
                                  >
                                    No
                                  </button>
                                </span>
                              ) : (
                                <div className="row-actions">
                                  {r.tiene_pdf && (
                                    <a
                                      href={`/api/procedimientos/${r.id}/pdf`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn ghost icon sm"
                                      title={r.pdf_nombre || 'Abrir PDF'}
                                      aria-label="Abrir PDF"
                                    >
                                      <FileText size={15} aria-hidden="true" />
                                    </a>
                                  )}
                                  {esCoordValidaArgentina(r.latitud, r.longitud) && (
                                    <button
                                      type="button"
                                      className="btn ghost icon sm"
                                      onClick={() => {
                                        setPuntoActivo(null);
                                        setPinSeleccionadoPopup(r);
                                        leafletMapRef.current?.setView([r.latitud!, r.longitud!], 14, { animate: true });
                                      }}
                                      title="Ubicar en el mapa"
                                      aria-label="Ubicar en el mapa"
                                    >
                                      <MapPin size={15} aria-hidden="true" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="btn ghost icon sm"
                                    onClick={() => onAbrirDetalle(r.id)}
                                    title="Ver ficha completa"
                                    aria-label="Ver ficha completa"
                                  >
                                    <Eye size={15} aria-hidden="true" />
                                  </button>
                                  {esAdmin && (
                                    <button
                                      type="button"
                                      className="btn ghost icon sm danger"
                                      onClick={() => setConfirmBorrarId(r.id)}
                                      title="Borrar hecho"
                                      aria-label={`Borrar hecho #${r.id}`}
                                    >
                                      <Trash2 size={15} aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
