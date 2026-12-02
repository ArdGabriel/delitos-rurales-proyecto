import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Filter,
  Flame,
  Layers,
  Crosshair,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  Eye,
  PanelLeftClose,
  PanelLeftOpen,
  MousePointerClick,
  Satellite,
  Route,
  Check,
  X,
} from 'lucide-react';
import {
  CatalogosPayload,
  ClaseRegistro,
  EstadoHecho,
  ProcedimientoDetalle,
  ProcedimientoResumen,
  TipoProcedimiento,
} from '../types/domain';
import { api } from '../services/api';
import {
  buildMarkerHtml,
  ESTADO_BADGE_STYLES,
  formatFechaHoraAR,
  getSvgPathForIcon,
} from '../utils/formatters';
import { LeafletCanvasHeatmap } from '../utils/heatmapLayer';
import { ModalCargaRapidaMapa } from './ModalCargaRapidaMapa';
import { CountUp, easeOut } from './Motion';

const TUCUMAN_CENTER: [number, number] = [-26.885, -65.22];
const TUCUMAN_ZOOM = 8;

declare global {
  interface Window {
    google?: any;
  }
}

interface Props {
  googleMapsApiKey: string;
  catalogos: CatalogosPayload;
  focoMapa: { lat: number; lng: number; id?: number } | null;
  onLimpiarFocoMapa: () => void;
  onAbrirDetalle: (id: number) => void;
  onIrFormularioConBorrador: (borrador: {
    clase_registro: ClaseRegistro;
    fecha_hora: string;
    nro_expediente_acta: string;
    dependencia_id: number | '';
    tipo_procedimiento: TipoProcedimiento;
    tipificacion_id: number | '';
    es_evasion_tributaria: boolean;
    ley_aplicada: string;
    localidad_paraje: string;
    latitud: number;
    longitud: number;
    estado_hecho: EstadoHecho;
    observaciones: string;
    usuario_carga: string;
  }) => void;
  refreshTrigger: number;
  onDatosActualizados: () => void;
  onAviso: (texto: string, tipo?: 'ok' | 'error') => void;
}

const ESTADOS_FILTRO: Array<{ code: EstadoHecho; label: string }> = [
  { code: 'ACTIVO', label: 'Activo' },
  { code: 'EN_INVESTIGACION', label: 'En investigación' },
  { code: 'ESCLARECIDO', label: 'Esclarecido' },
  { code: 'ARCHIVADO', label: 'Archivado' },
];

export const MapaOperativo: React.FC<Props> = ({
  googleMapsApiKey,
  catalogos,
  focoMapa,
  onLimpiarFocoMapa,
  onAbrirDetalle,
  onIrFormularioConBorrador,
  refreshTrigger,
  onDatosActualizados,
  onAviso,
}) => {
  const reduce = useReducedMotion();
  // Filtros del mapa
  const [fechaDesde, setFechaDesde] = useState<string>('');
  const [fechaHasta, setFechaHasta] = useState<string>('');
  const [dependenciaId, setDependenciaId] = useState<string>('');
  const [tipificacionId, setTipificacionId] = useState<string>('');
  const [claseFiltro, setClaseFiltro] = useState<string>('');
  const [estadosSeleccionados, setEstadosSeleccionados] = useState<EstadoHecho[]>([
    'ACTIVO',
    'EN_INVESTIGACION',
    'ESCLARECIDO',
  ]);

  // Estado visual del mapa
  const [vistaMapa, setVistaMapa] = useState<'SATELITAL' | 'CALLES'>('SATELITAL');
  const [mostrarEtiquetasSat, setMostrarEtiquetasSat] = useState<boolean>(true);
  const [heatmapActivo, setHeatmapActivo] = useState<boolean>(false);
  const [modoClicCarga, setModoClicCarga] = useState<boolean>(true);
  // En escritorio los filtros arrancan abiertos; en tablet y teléfono el mapa queda despejado.
  const [panelAbierto, setPanelAbierto] = useState<boolean>(() => window.matchMedia('(min-width: 981px)').matches);

  const [registros, setRegistros] = useState<ProcedimientoResumen[]>([]);
  const [cargando, setCargando] = useState<boolean>(false);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [puntoCargaRapida, setPuntoCargaRapida] = useState<{ lat: number; lng: number } | null>(null);
  const [pinSeleccionadoPopup, setPinSeleccionadoPopup] = useState<ProcedimientoResumen | null>(null);

  // Soporte Google Maps si GOOGLE_MAPS_API_KEY está configurada
  const [usarGoogleMaps, setUsarGoogleMaps] = useState<boolean>(false);
  const [googleListo, setGoogleListo] = useState<boolean>(false);

  // Referencias Leaflet
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const baseTileCalleRef = useRef<L.TileLayer | null>(null);
  const baseTileSatRef = useRef<L.TileLayer | null>(null);
  const labelsOverlayRutasRef = useRef<L.TileLayer | null>(null);
  const labelsOverlayLugaresRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const heatLayerRef = useRef<LeafletCanvasHeatmap | null>(null);
  const tempPinRef = useRef<L.Marker | null>(null);
  const pinesAnimadosRef = useRef<ProcedimientoResumen[] | null>(null);
  const modoClicRef = useRef<boolean>(modoClicCarga);
  modoClicRef.current = modoClicCarga;

  // Referencias Google Maps
  const gmapRef = useRef<any>(null);
  const gMarkersRef = useRef<any[]>([]);
  const gHeatRef = useRef<any>(null);

  // Cargar SDK Google Maps solo si hay API Key
  useEffect(() => {
    if (!googleMapsApiKey) {
      setUsarGoogleMaps(false);
      return;
    }
    if (window.google?.maps) {
      setUsarGoogleMaps(true);
      setGoogleListo(true);
      return;
    }

    const existingScript = document.getElementById('dgdrya-gmaps-sdk');
    if (existingScript) return;

    const script = document.createElement('script');
    script.id = 'dgdrya-gmaps-sdk';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(googleMapsApiKey)}&libraries=visualization`;
    script.async = true;
    script.onload = () => {
      if (window.google?.maps) {
        setUsarGoogleMaps(true);
        setGoogleListo(true);
      }
    };
    script.onerror = () => {
      console.warn('No se pudo cargar Google Maps API; usando Leaflet + Esri Satelital automáticamente.');
      setUsarGoogleMaps(false);
    };
    document.head.appendChild(script);
  }, [googleMapsApiKey]);

  // Consultar registros filtrados
  const cargarRegistrosMapa = async () => {
    setCargando(true);
    try {
      const data = await api.listarProcedimientos({
        fecha_desde: fechaDesde || undefined,
        fecha_hasta: fechaHasta || undefined,
        dependencia_id: dependenciaId || undefined,
        tipificacion_id: tipificacionId || undefined,
        clase_registro: claseFiltro || undefined,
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
    fechaDesde,
    fechaHasta,
    dependenciaId,
    tipificacionId,
    claseFiltro,
    estadosSeleccionados.join(','),
    refreshTrigger,
  ]);

  const registrosGeorreferenciados = useMemo(
    () => registros.filter((r) => r.latitud !== null && r.longitud !== null),
    [registros]
  );

  // Inicialización de Leaflet (cuando no se usa Google Maps)
  useEffect(() => {
    if (usarGoogleMaps || !mapContainerRef.current) return;
    if (leafletMapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: TUCUMAN_CENTER,
      zoom: TUCUMAN_ZOOM,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);

    // Solo la capa de calles lleva --map-filter (se oscurece en los temas oscuros); la satelital no se invierte.
    const tileCalles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
      className: 'map-tiles-streets',
    });

    const tileSat = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: ' Satélite &copy; Esri World Imagery',
      }
    );

    const overlayRutas = L.tileLayer(
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        opacity: 0.85,
      }
    );

    const overlayLugares = L.tileLayer(
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        opacity: 0.95,
      }
    );

    // Por defecto arranca en vista Satelital Híbrida (ideal para zonas rurales de Tucumán)
    tileSat.addTo(map);
    overlayRutas.addTo(map);
    overlayLugares.addTo(map);

    const markersGroup = L.layerGroup().addTo(map);
    const heatLayer = new LeafletCanvasHeatmap([], 36);

    map.on('mousemove', (ev: L.LeafletMouseEvent) => {
      setCursorCoords({
        lat: Number(ev.latlng.lat.toFixed(5)),
        lng: Number(ev.latlng.lng.toFixed(5)),
      });
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      setPinSeleccionadoPopup(null);
      if (!modoClicRef.current) return;
      setPuntoCargaRapida({
        lat: Number(ev.latlng.lat.toFixed(6)),
        lng: Number(ev.latlng.lng.toFixed(6)),
      });
    });

    leafletMapRef.current = map;
    baseTileCalleRef.current = tileCalles;
    baseTileSatRef.current = tileSat;
    labelsOverlayRutasRef.current = overlayRutas;
    labelsOverlayLugaresRef.current = overlayLugares;
    markersLayerRef.current = markersGroup;
    heatLayerRef.current = heatLayer;

    return () => {
      map.remove();
      leafletMapRef.current = null;
    };
  }, [usarGoogleMaps]);

  // Cambio entre Vista Satelital y Vista Calles en Leaflet
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || usarGoogleMaps) return;

    const calles = baseTileCalleRef.current!;
    const sat = baseTileSatRef.current!;
    const rutas = labelsOverlayRutasRef.current!;
    const lugares = labelsOverlayLugaresRef.current!;

    if (vistaMapa === 'SATELITAL') {
      if (map.hasLayer(calles)) map.removeLayer(calles);
      if (!map.hasLayer(sat)) sat.addTo(map);
      if (mostrarEtiquetasSat) {
        if (!map.hasLayer(rutas)) rutas.addTo(map);
        if (!map.hasLayer(lugares)) lugares.addTo(map);
      } else {
        if (map.hasLayer(rutas)) map.removeLayer(rutas);
        if (map.hasLayer(lugares)) map.removeLayer(lugares);
      }
    } else {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (map.hasLayer(rutas)) map.removeLayer(rutas);
      if (map.hasLayer(lugares)) map.removeLayer(lugares);
      if (!map.hasLayer(calles)) calles.addTo(map);
    }
  }, [vistaMapa, mostrarEtiquetasSat, usarGoogleMaps]);

  // Marcador temporal cuando está abierto el modal de carga rápida
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || usarGoogleMaps) return;

    if (tempPinRef.current) {
      map.removeLayer(tempPinRef.current);
      tempPinRef.current = null;
    }

    if (puntoCargaRapida) {
      const icon = L.divIcon({
        className: 'dgdrya-custom-pin',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:var(--accent-soft);border:2.5px solid var(--accent);box-shadow:0 0 0 2px var(--surface);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:var(--accent);"></div></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      tempPinRef.current = L.marker([puntoCargaRapida.lat, puntoCargaRapida.lng], { icon }).addTo(map);
    }
  }, [puntoCargaRapida, usarGoogleMaps]);

  // Renderizado de pines y Heatmap en Leaflet
  useEffect(() => {
    const map = leafletMapRef.current;
    const markersGroup = markersLayerRef.current;
    const heatLayer = heatLayerRef.current;
    if (!map || !markersGroup || !heatLayer || usarGoogleMaps) return;

    markersGroup.clearLayers();

    // Los pines entran escalonados solo cuando llega una lista nueva, no al seleccionar uno.
    const animar = !reduce && pinesAnimadosRef.current !== registrosGeorreferenciados;
    pinesAnimadosRef.current = registrosGeorreferenciados;

    registrosGeorreferenciados.forEach((reg, idx) => {
      const iconHtml = buildMarkerHtml({
        claseRegistro: reg.clase_registro,
        colorPin: reg.color_pin || '#D32F2F',
        icono: reg.icono || 'alert',
        estadoHecho: reg.estado_hecho,
        seleccionado: pinSeleccionadoPopup?.id === reg.id,
      });

      const divIcon = L.divIcon({
        className: 'dgdrya-custom-pin',
        // Leaflet ubica el ícono con transform: la entrada se anima en un envoltorio interno.
        html: animar ? `<div class="pin-in" style="--i:${idx}">${iconHtml}</div>` : iconHtml,
        iconSize: [36, 44],
        iconAnchor: [18, 41],
      });

      const marker = L.marker([reg.latitud!, reg.longitud!], {
        icon: divIcon,
        title: `${reg.clase_registro === 'PROCEDIMIENTO' ? 'Procedimiento' : 'Hecho denunciado'}: ${reg.tipificacion_nombre || 'sin tipificación'}${reg.localidad_paraje ? `, ${reg.localidad_paraje}` : ''}`,
      });
      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        setPinSeleccionadoPopup(reg);
        map.panTo([reg.latitud!, reg.longitud!], { animate: true });
      });

      markersGroup.addLayer(marker);
    });

    // Actualizar capa de calor
    const heatPts = registrosGeorreferenciados.map((r) => ({
      lat: r.latitud!,
      lng: r.longitud!,
      weight: r.clase_registro === 'HECHO_DENUNCIADO' && r.estado_hecho === 'ACTIVO' ? 1.0 : 0.78,
    }));
    heatLayer.setPoints(heatPts);

    if (heatmapActivo) {
      if (!map.hasLayer(heatLayer)) {
        heatLayer.addTo(map);
      }
    } else if (map.hasLayer(heatLayer)) {
      map.removeLayer(heatLayer);
    }
  }, [registrosGeorreferenciados, heatmapActivo, pinSeleccionadoPopup, usarGoogleMaps]);

  // Inicialización y sincronización Google Maps (si hay API Key configurada)
  useEffect(() => {
    if (!usarGoogleMaps || !googleListo || !mapContainerRef.current || !window.google?.maps) return;

    if (!gmapRef.current) {
      gmapRef.current = new window.google.maps.Map(mapContainerRef.current, {
        center: { lat: TUCUMAN_CENTER[0], lng: TUCUMAN_CENTER[1] },
        zoom: TUCUMAN_ZOOM,
        mapTypeId: vistaMapa === 'SATELITAL' ? (mostrarEtiquetasSat ? 'hybrid' : 'satellite') : 'roadmap',
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
      });

      gmapRef.current.addListener('mousemove', (e: any) => {
        if (e.latLng) {
          setCursorCoords({
            lat: Number(e.latLng.lat().toFixed(5)),
            lng: Number(e.latLng.lng().toFixed(5)),
          });
        }
      });

      gmapRef.current.addListener('click', (e: any) => {
        setPinSeleccionadoPopup(null);
        if (!modoClicRef.current || !e.latLng) return;
        setPuntoCargaRapida({
          lat: Number(e.latLng.lat().toFixed(6)),
          lng: Number(e.latLng.lng().toFixed(6)),
        });
      });
    }

    gmapRef.current.setMapTypeId(
      vistaMapa === 'SATELITAL' ? (mostrarEtiquetasSat ? 'hybrid' : 'satellite') : 'roadmap'
    );

    // Limpiar marcadores previos
    gMarkersRef.current.forEach((m) => m.setMap(null));
    gMarkersRef.current = [];

    for (const reg of registrosGeorreferenciados) {
      const color = reg.color_pin || '#D32F2F';
      const svgIcon =
        reg.clase_registro === 'PROCEDIMIENTO'
          ? `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="44" viewBox="0 0 36 44"><path d="M18 2C9.7 2 3 8.7 3 17c0 10.6 15 25 15 25s15-14.4 15-25C33 8.7 26.3 2 18 2z" fill="${color}" stroke="#ffffff" stroke-width="2.5"/><g transform="translate(8.4,7.2) scale(0.8)">${getSvgPathForIcon(reg.icono || 'check', '#ffffff')}</g></svg>`
          : `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="42" viewBox="0 0 36 42"><circle cx="18" cy="17" r="14" fill="#ffffff" stroke="${color}" stroke-width="3.2" stroke-dasharray="4 2"/><g transform="translate(9.5,8.5) scale(0.7)">${getSvgPathForIcon(reg.icono || 'alert', color)}</g></svg>`;

      const marker = new window.google.maps.Marker({
        position: { lat: reg.latitud!, lng: reg.longitud! },
        map: gmapRef.current,
        title: `${reg.tipificacion_nombre || ''} - ${reg.localidad_paraje || ''}`,
        icon: {
          url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svgIcon)}`,
          scaledSize: new window.google.maps.Size(36, 44),
          anchor: new window.google.maps.Point(18, 41),
        },
      });

      marker.addListener('click', () => {
        setPinSeleccionadoPopup(reg);
        gmapRef.current.panTo({ lat: reg.latitud!, lng: reg.longitud! });
      });

      gMarkersRef.current.push(marker);
    }

    if (window.google.maps.visualization) {
      if (gHeatRef.current) {
        gHeatRef.current.setMap(null);
      }
      if (heatmapActivo) {
        gHeatRef.current = new window.google.maps.visualization.HeatmapLayer({
          data: registrosGeorreferenciados.map(
            (r) => new window.google.maps.LatLng(r.latitud!, r.longitud!)
          ),
          radius: 36,
        });
        gHeatRef.current.setMap(gmapRef.current);
      }
    }
  }, [
    usarGoogleMaps,
    googleListo,
    vistaMapa,
    mostrarEtiquetasSat,
    registrosGeorreferenciados,
    heatmapActivo,
  ]);

  // Redimensionar mapa cuando se colapsa/abre el panel lateral
  useEffect(() => {
    const timer = setTimeout(() => {
      leafletMapRef.current?.invalidateSize();
    }, 220);
    return () => clearTimeout(timer);
  }, [panelAbierto]);

  // Foco externo ("Ir al pin" desde listado o detalle)
  useEffect(() => {
    if (!focoMapa) return;
    if (leafletMapRef.current && !usarGoogleMaps) {
      leafletMapRef.current.setView([focoMapa.lat, focoMapa.lng], 13, { animate: true });
    } else if (gmapRef.current && usarGoogleMaps) {
      gmapRef.current.setCenter({ lat: focoMapa.lat, lng: focoMapa.lng });
      gmapRef.current.setZoom(13);
    }
    if (focoMapa.id) {
      const target = registros.find((r) => r.id === focoMapa.id);
      if (target) setPinSeleccionadoPopup(target);
    }
    onLimpiarFocoMapa();
  }, [focoMapa, registros, usarGoogleMaps]);

  const centrarTucuman = () => {
    if (leafletMapRef.current && !usarGoogleMaps) {
      leafletMapRef.current.setView(TUCUMAN_CENTER, TUCUMAN_ZOOM, { animate: true });
    } else if (gmapRef.current && usarGoogleMaps) {
      gmapRef.current.setCenter({ lat: TUCUMAN_CENTER[0], lng: TUCUMAN_CENTER[1] });
      gmapRef.current.setZoom(TUCUMAN_ZOOM);
    }
  };

  const toggleEstadoFiltro = (estado: EstadoHecho) => {
    setEstadosSeleccionados((prev) =>
      prev.includes(estado) ? prev.filter((e) => e !== estado) : [...prev, estado]
    );
  };

  const limpiarFiltros = () => {
    setFechaDesde('');
    setFechaHasta('');
    setDependenciaId('');
    setTipificacionId('');
    setClaseFiltro('');
    setEstadosSeleccionados(['ACTIVO', 'EN_INVESTIGACION', 'ESCLARECIDO']);
  };

  const conteoPorTipificacion = useMemo(() => {
    const m = new Map<number, number>();
    for (const r of registrosGeorreferenciados) {
      if (r.tipificacion_id) {
        m.set(r.tipificacion_id, (m.get(r.tipificacion_id) || 0) + 1);
      }
    }
    return m;
  }, [registrosGeorreferenciados]);

  const cantProcedimientosMapa = useMemo(
    () => registrosGeorreferenciados.filter((r) => r.clase_registro === 'PROCEDIMIENTO').length,
    [registrosGeorreferenciados]
  );
  const cantHechosMapa = useMemo(
    () => registrosGeorreferenciados.filter((r) => r.clase_registro === 'HECHO_DENUNCIADO').length,
    [registrosGeorreferenciados]
  );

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

  const pin = pinSeleccionadoPopup;
  const transicion = { duration: 0.2, ease: easeOut };

  return (
    <div className="map-shell">
      <AnimatePresence initial={false}>
        {panelAbierto && (
          <motion.aside
            key="filtros"
            id="mapa-filtros"
            className="map-side"
            aria-label="Filtros y capas del mapa"
            initial={reduce ? { opacity: 0 } : { opacity: 0, transform: 'translateX(-12px)' }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, transform: 'translateX(0px)' }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, transform: 'translateX(-12px)' }}
            transition={transicion}
          >
            <div className="map-side-head">
              <h2>
                <Filter size={18} aria-hidden="true" />
                Filtros y capas
              </h2>
              <div className="map-side-actions">
                <button type="button" className="btn ghost sm" onClick={limpiarFiltros}>
                  <RotateCcw size={16} aria-hidden="true" />
                  Limpiar
                </button>
                <button
                  type="button"
                  className="btn ghost icon sm"
                  onClick={() => setPanelAbierto(false)}
                  aria-label="Cerrar filtros"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="map-side-body">
              <div className="kpi-band" style={{ '--kpi-cols': 2 } as React.CSSProperties}>
                <div className="kpi">
                  <span className="kpi-label">
                    <ShieldCheck size={16} aria-hidden="true" />
                    Procedimientos
                  </span>
                  <span className="kpi-value">
                    <CountUp value={cantProcedimientosMapa} />
                  </span>
                </div>
                <div className="kpi">
                  <span className="kpi-label">
                    <AlertTriangle size={16} aria-hidden="true" />
                    Hechos denunciados
                  </span>
                  <span className="kpi-value">
                    <CountUp value={cantHechosMapa} />
                  </span>
                </div>
              </div>

              <div className="form-grid">
                <label className="field">
                  <span className="field-label">Desde</span>
                  <input type="date" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Hasta</span>
                  <input type="date" value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} />
                </label>
                <label className="field span-all">
                  <span className="field-label">Clase de registro</span>
                  <select value={claseFiltro} onChange={(e) => setClaseFiltro(e.target.value)}>
                    <option value="">Procedimientos y hechos</option>
                    <option value="PROCEDIMIENTO">Solo procedimientos</option>
                    <option value="HECHO_DENUNCIADO">Solo hechos denunciados</option>
                  </select>
                </label>
                <label className="field span-all">
                  <span className="field-label">Dependencia</span>
                  <select value={dependenciaId} onChange={(e) => setDependenciaId(e.target.value)}>
                    <option value="">Todas las dependencias</option>
                    {catalogos.dependencias.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nombre}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field span-all">
                  <span className="field-label">Tipificación</span>
                  <select value={tipificacionId} onChange={(e) => setTipificacionId(e.target.value)}>
                    <option value="">Todas las tipificaciones</option>
                    {catalogos.tipificaciones.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <fieldset className="map-fieldset">
                <legend className="section-label">Estado</legend>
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
              </fieldset>

              <div className="map-fieldset">
                <h3 className="section-label">Simbología</h3>
                <div className="legend-kinds">
                  <div>
                    <span className="mark p" aria-hidden="true">
                      P
                    </span>
                    <div>
                      Pin lleno con P
                      <small>Procedimiento realizado</small>
                    </div>
                  </div>
                  <div>
                    <span className="mark h" aria-hidden="true">
                      !
                    </span>
                    <div>
                      Pin de borde punteado con !
                      <small>Hecho denunciado. Late si está activo</small>
                    </div>
                  </div>
                </div>
              </div>

              <div className="map-fieldset">
                <h3 className="section-label">Tipificaciones en el mapa</h3>
                <div className="legend-list">
                  {catalogos.tipificaciones
                    .filter((t) => t.activo)
                    .map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className="legend-item"
                        aria-pressed={tipificacionId === String(t.id)}
                        onClick={() => setTipificacionId((prev) => (prev === String(t.id) ? '' : String(t.id)))}
                      >
                        <span className="dot" style={{ background: t.color_pin }} aria-hidden="true" />
                        <span className="name">{t.nombre}</span>
                        <b>{conteoPorTipificacion.get(t.id) || 0}</b>
                      </button>
                    ))}
                </div>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <div className={`map-canvas${cargando ? ' is-loading-pins' : ''}`} aria-busy={cargando}>
        <div
          ref={mapContainerRef}
          className="leaflet-map"
          style={{ cursor: modoClicCarga ? 'crosshair' : undefined }}
        />

        <div className="map-float top-left">
          <button
            type="button"
            className="btn sm"
            onClick={() => setPanelAbierto((v) => !v)}
            aria-expanded={panelAbierto}
            aria-controls="mapa-filtros"
          >
            {panelAbierto ? <PanelLeftClose size={16} aria-hidden="true" /> : <PanelLeftOpen size={16} aria-hidden="true" />}
            <span className="float-text">{panelAbierto ? 'Ocultar filtros' : 'Filtros'}</span>
          </button>
        </div>

        <div className="map-float top-right">
          <button
            type="button"
            className="btn sm"
            aria-pressed={modoClicCarga}
            onClick={() => setModoClicCarga((v) => !v)}
            title="Con la carga por clic activa, un clic en el mapa abre la carga rápida con las coordenadas de ese punto"
          >
            <MousePointerClick size={16} aria-hidden="true" />
            <span className="float-text">Carga por clic</span>
          </button>
          <button
            type="button"
            className="btn sm"
            aria-pressed={heatmapActivo}
            onClick={() => setHeatmapActivo((v) => !v)}
            title="Mapa de calor"
          >
            <Flame size={16} aria-hidden="true" />
            <span className="float-text">Mapa de calor</span>
          </button>
          <div className="segmented" role="group" aria-label="Vista del mapa">
            <button type="button" aria-pressed={vistaMapa === 'CALLES'} onClick={() => setVistaMapa('CALLES')} title="Calles">
              <Layers size={16} aria-hidden="true" />
              <span className="float-text">Calles</span>
            </button>
            <button
              type="button"
              aria-pressed={vistaMapa === 'SATELITAL'}
              onClick={() => setVistaMapa('SATELITAL')}
              title="Satelital"
            >
              <Satellite size={16} aria-hidden="true" />
              <span className="float-text">Satelital</span>
            </button>
          </div>
          {vistaMapa === 'SATELITAL' && (
            <button
              type="button"
              className="btn sm"
              aria-pressed={mostrarEtiquetasSat}
              onClick={() => setMostrarEtiquetasSat((v) => !v)}
              title="Rutas y parajes"
            >
              <Route size={16} aria-hidden="true" />
              <span className="float-text">Rutas y parajes</span>
            </button>
          )}
          <button type="button" className="btn sm" onClick={centrarTucuman} title="Centrar en Tucumán">
            <Crosshair size={16} aria-hidden="true" />
            <span className="float-text">Tucumán</span>
          </button>
        </div>

        <AnimatePresence>
          {modoClicCarga && !pin && (
            <motion.div
              key="hint"
              className="map-hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={transicion}
            >
              <MousePointerClick size={16} aria-hidden="true" />
              Hacé clic en un punto del mapa para cargar un hecho o procedimiento
            </motion.div>
          )}
        </AnimatePresence>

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
                  {pin.clase_registro === 'PROCEDIMIENTO' ? (
                    <>
                      <ShieldCheck size={18} aria-hidden="true" />
                      Procedimiento
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={18} aria-hidden="true" />
                      Hecho denunciado
                    </>
                  )}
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
                  <h3>{pin.tipificacion_nombre || 'Sin tipificación'}</h3>
                  <span className={ESTADO_BADGE_STYLES[pin.estado_hecho].classes}>
                    {ESTADO_BADGE_STYLES[pin.estado_hecho].label}
                  </span>
                </div>

                <dl>
                  <dt>Fecha</dt>
                  <dd>{formatFechaHoraAR(pin.fecha_hora)}</dd>
                  {pin.nro_expediente_acta && (
                    <>
                      <dt>Expte./acta</dt>
                      <dd>{pin.nro_expediente_acta}</dd>
                    </>
                  )}
                  <dt>Dependencia</dt>
                  <dd>{pin.dependencia_nombre || '—'}</dd>
                  <dt>Lugar</dt>
                  <dd>{pin.localidad_paraje || '—'}</dd>
                  <dt>Coordenadas</dt>
                  <dd>
                    {pin.latitud}, {pin.longitud}
                  </dd>
                </dl>

                {pin.observaciones && <p className="pin-card-note">{pin.observaciones}</p>}

                {pin.clase_registro === 'PROCEDIMIENTO' && (
                  <div className="tag-row">
                    <span className="tag">Secuestros {pin.total_secuestros || 0}</span>
                    <span className="tag">Personas {pin.total_personas || 0}</span>
                    <span className="tag">Vehículos {pin.total_vehiculos || 0}</span>
                    <span className="tag">Animales {pin.total_animales || 0}</span>
                  </div>
                )}

                <div className="pin-card-foot">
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
                  <button type="button" className="btn primary sm" onClick={() => onAbrirDetalle(pin.id)}>
                    <Eye size={16} aria-hidden="true" />
                    Ver ficha
                  </button>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {!pin && (
          <div className="map-hud">
            {cargando
              ? 'Actualizando mapa…'
              : cursorCoords
                ? `${cursorCoords.lat}, ${cursorCoords.lng} · ${registrosGeorreferenciados.length} pines`
                : `Tucumán · ${registrosGeorreferenciados.length} pines en el mapa`}
          </div>
        )}
      </div>

      {puntoCargaRapida && (
        <ModalCargaRapidaMapa
          latitud={puntoCargaRapida.lat}
          longitud={puntoCargaRapida.lng}
          catalogos={catalogos}
          onClose={() => setPuntoCargaRapida(null)}
          onSaved={(creado) => {
            setPuntoCargaRapida(null);
            onDatosActualizados();
            setPinSeleccionadoPopup(creado);
            onAviso('Registro cargado en el mapa');
          }}
          onIrFormularioCompleto={(borrador) => {
            setPuntoCargaRapida(null);
            onIrFormularioConBorrador(borrador);
          }}
        />
      )}
    </div>
  );
};
