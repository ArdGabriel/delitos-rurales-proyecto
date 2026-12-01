import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Filter,
  Flame,
  Layers,
  Crosshair,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  Eye,
  ChevronLeft,
  ChevronRight,
  PlusCircle,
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
}

export const MapaOperativo: React.FC<Props> = ({
  googleMapsApiKey,
  catalogos,
  focoMapa,
  onLimpiarFocoMapa,
  onAbrirDetalle,
  onIrFormularioConBorrador,
  refreshTrigger,
  onDatosActualizados,
}) => {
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
  const [panelAbierto, setPanelAbierto] = useState<boolean>(true);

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

    const tileCalles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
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
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:rgba(37,99,235,0.25);border:2.5px solid #1d4ed8;display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#1d4ed8;"></div></div>`,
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

    for (const reg of registrosGeorreferenciados) {
      const iconHtml = buildMarkerHtml({
        claseRegistro: reg.clase_registro,
        colorPin: reg.color_pin || '#D32F2F',
        icono: reg.icono || 'alert',
        estadoHecho: reg.estado_hecho,
        seleccionado: pinSeleccionadoPopup?.id === reg.id,
      });

      const divIcon = L.divIcon({
        className: 'dgdrya-custom-pin',
        html: iconHtml,
        iconSize: [36, 44],
        iconAnchor: [18, 41],
      });

      const marker = L.marker([reg.latitud!, reg.longitud!], { icon: divIcon });
      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        setPinSeleccionadoPopup(reg);
        map.panTo([reg.latitud!, reg.longitud!], { animate: true });
      });

      markersGroup.addLayer(marker);
    }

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

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-slate-200">
      {/* Panel lateral de filtros y leyenda */}
      <aside
        className={`bg-white border-r border-slate-300 flex flex-col shrink-0 transition-all duration-200 z-20 ${
          panelAbierto ? 'w-80' : 'w-0 overflow-hidden border-r-0'
        }`}
      >
        <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-blue-700" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Filtros y Capas del Mapa
            </h2>
          </div>
          <button
            type="button"
            onClick={limpiarFiltros}
            className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-blue-700 font-medium"
            title="Restablecer filtros"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Limpiar
          </button>
        </div>

        <div className="p-3.5 overflow-y-auto space-y-4 flex-1 text-xs">
          {/* Resumen rápido visible */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-blue-50 border border-blue-200 rounded p-2.5">
              <div className="text-[11px] text-blue-800 font-medium">Procedimientos</div>
              <div className="text-lg font-bold text-blue-950 tabular-nums">{cantProcedimientosMapa}</div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded p-2.5">
              <div className="text-[11px] text-red-800 font-medium">Hechos Denunciados</div>
              <div className="text-lg font-bold text-red-950 tabular-nums">{cantHechosMapa}</div>
            </div>
          </div>

          {/* Rango de fechas */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Rango de Fechas</label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="block text-[10px] text-slate-500 mb-0.5">Desde</span>
                <input
                  type="date"
                  value={fechaDesde}
                  onChange={(e) => setFechaDesde(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <span className="block text-[10px] text-slate-500 mb-0.5">Hasta</span>
                <input
                  type="date"
                  value={fechaHasta}
                  onChange={(e) => setFechaHasta(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2 py-1 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Clase de registro */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Clase de Registro</label>
            <select
              value={claseFiltro}
              onChange={(e) => setClaseFiltro(e.target.value)}
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">Todos (Procedimientos y Hechos)</option>
              <option value="PROCEDIMIENTO">Solo Procedimientos Realizados</option>
              <option value="HECHO_DENUNCIADO">Solo Hechos Denunciados</option>
            </select>
          </div>

          {/* Dependencia */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Dependencia Policial</label>
            <select
              value={dependenciaId}
              onChange={(e) => setDependenciaId(e.target.value)}
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">Todas las Dependencias DGDRyA</option>
              {catalogos.dependencias.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Tipificación */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tipificación del Hecho</label>
            <select
              value={tipificacionId}
              onChange={(e) => setTipificacionId(e.target.value)}
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">Todas las Tipificaciones</option>
              {catalogos.tipificaciones.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Estado del Hecho */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1.5">Estado Operativo</label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { code: 'ACTIVO', label: 'Activo' },
                  { code: 'EN_INVESTIGACION', label: 'En Investig.' },
                  { code: 'ESCLARECIDO', label: 'Esclarecido' },
                  { code: 'ARCHIVADO', label: 'Archivado' },
                ] as Array<{ code: EstadoHecho; label: string }>
              ).map((est) => {
                const checked = estadosSeleccionados.includes(est.code);
                return (
                  <label
                    key={est.code}
                    className={`flex items-center gap-1.5 px-2 py-1.5 rounded border cursor-pointer select-none transition-colors ${
                      checked
                        ? 'bg-slate-800 text-white border-slate-800 font-medium'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEstadoFiltro(est.code)}
                      className="sr-only"
                    />
                    <span
                      className={`w-2 h-2 rounded-full ${
                        est.code === 'ACTIVO'
                          ? 'bg-red-500'
                          : est.code === 'EN_INVESTIGACION'
                            ? 'bg-amber-400'
                            : est.code === 'ESCLARECIDO'
                              ? 'bg-emerald-400'
                              : 'bg-slate-400'
                      }`}
                    />
                    <span>{est.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Leyenda Visual de Marcadores */}
          <div className="pt-3 border-t border-slate-200">
            <h3 className="font-bold uppercase tracking-wider text-slate-700 mb-2">
              Simbología Operativa
            </h3>
            <div className="space-y-2 mb-3 bg-slate-50 p-2.5 rounded border border-slate-200">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-700 text-white font-bold text-[10px] border-2 border-white shadow">
                  P
                </span>
                <div>
                  <div className="font-semibold text-slate-900">Pin Sólido (Insignia P)</div>
                  <div className="text-[11px] text-slate-500">Procedimiento Policial Realizado</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white text-red-600 font-black text-[11px] border-2 border-dashed border-red-600 shadow-sm">
                  !
                </span>
                <div>
                  <div className="font-semibold text-slate-900">Pin Borde Punteado (!)</div>
                  <div className="text-[11px] text-slate-500">Hecho Denunciado / Alerta Rural</div>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              {catalogos.tipificaciones
                .filter((t) => t.activo)
                .map((t) => {
                  const count = conteoPorTipificacion.get(t.id) || 0;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setTipificacionId((prev) => (prev === String(t.id) ? '' : String(t.id)))
                      }
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-left transition-colors ${
                        tipificacionId === String(t.id)
                          ? 'bg-blue-50 ring-1 ring-blue-500'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 border border-white shadow-sm"
                          style={{ backgroundColor: t.color_pin }}
                        />
                        <span className="truncate text-slate-700">{t.nombre}</span>
                      </div>
                      <span className="text-[11px] font-mono font-semibold text-slate-500 tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      </aside>

      {/* Área principal del Mapa */}
      <div className="relative flex-1 h-full">
        {/* Botón colapsar/expandir filtros */}
        <button
          type="button"
          onClick={() => setPanelAbierto((v) => !v)}
          className="absolute top-3 left-3 z-[500] bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 shadow-md rounded-md px-2.5 py-2 flex items-center gap-1.5 text-xs font-semibold"
          title={panelAbierto ? 'Ocultar panel de filtros' : 'Mostrar filtros'}
        >
          {panelAbierto ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          <span>{panelAbierto ? 'Ocultar Filtros' : 'Filtros'}</span>
        </button>

        {/* Barra flotante superior derecha: Selector Calles/Satelital + Heatmap + Modo Clic */}
        <div className="absolute top-3 right-3 z-[500] flex flex-wrap items-center justify-end gap-2 max-w-[calc(100%-150px)]">
          {/* Modo clic en mapa */}
          <button
            type="button"
            onClick={() => setModoClicCarga((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold shadow-md border transition-colors ${
              modoClicCarga
                ? 'bg-blue-700 text-white border-blue-800'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
            title="Al hacer clic en cualquier punto rural del mapa se abre el formulario rápido con latitud y longitud autocompletadas"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Clic en Mapa: {modoClicCarga ? 'Carga Activa' : 'Solo Navegar'}</span>
          </button>

          {/* Botón Mapa de Calor */}
          <button
            type="button"
            onClick={() => setHeatmapActivo((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold shadow-md border transition-colors ${
              heatmapActivo
                ? 'bg-orange-600 text-white border-orange-700'
                : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>Mapa de Calor</span>
          </button>

          {/* Selector estilo Google Maps: Mapa / Satélite */}
          <div className="inline-flex rounded-md shadow-md border border-slate-300 overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setVistaMapa('CALLES')}
              className={`px-3 py-2 text-xs font-semibold flex items-center gap-1.5 ${
                vistaMapa === 'CALLES'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Mapa / Calles
            </button>
            <button
              type="button"
              onClick={() => setVistaMapa('SATELITAL')}
              className={`px-3 py-2 text-xs font-semibold border-l border-slate-300 ${
                vistaMapa === 'SATELITAL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Satelital
            </button>
          </div>

          {vistaMapa === 'SATELITAL' && (
            <label className="bg-slate-900/85 text-white text-xs px-2.5 py-2 rounded-md shadow-md flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={mostrarEtiquetasSat}
                onChange={(e) => setMostrarEtiquetasSat(e.target.checked)}
                className="rounded border-slate-500 text-blue-500 focus:ring-0"
              />
              Rutas y Parajes
            </label>
          )}

          <button
            type="button"
            onClick={centrarTucuman}
            className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 shadow-md rounded-md px-2.5 py-2 text-xs font-semibold inline-flex items-center gap-1"
            title="Centrar vista en la Provincia de Tucumán"
          >
            <Crosshair className="w-4 h-4 text-blue-700" />
            Tucumán
          </button>
        </div>

        {/* Aviso sutil de ayuda operativa en parte superior central */}
        {modoClicCarga && !pinSeleccionadoPopup && (
          <div className="pointer-events-none absolute top-14 sm:top-3 left-1/2 -translate-x-1/2 z-[450] hidden xl:flex items-center gap-2 bg-slate-900/85 text-slate-100 text-xs px-3.5 py-1.5 rounded-full shadow">
            <span>Haga clic en cualquier punto rural del mapa para registrar un Hecho o Procedimiento</span>
          </div>
        )}

        {/* Tarjeta flotante de detalle rápido al seleccionar un Pin */}
        {pinSeleccionadoPopup && (
          <div className="absolute bottom-8 left-4 z-[600] w-80 sm:w-96 bg-white rounded-lg shadow-2xl border border-slate-300 overflow-hidden">
            <div
              className="px-4 py-2.5 text-white flex items-center justify-between"
              style={{
                backgroundColor:
                  pinSeleccionadoPopup.clase_registro === 'PROCEDIMIENTO' ? '#0f172a' : '#7f1d1d',
              }}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                {pinSeleccionadoPopup.clase_registro === 'PROCEDIMIENTO' ? (
                  <>
                    <ShieldCheck className="w-4 h-4 text-blue-400" />
                    Procedimiento Realizado
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-red-300" />
                    Hecho Denunciado
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPinSeleccionadoPopup(null)}
                className="text-xs text-slate-300 hover:text-white font-bold px-1"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-bold text-sm text-slate-900 leading-snug">
                  {pinSeleccionadoPopup.tipificacion_nombre || 'Sin tipificación'}
                </h4>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded border font-semibold text-[11px] ${
                    ESTADO_BADGE_STYLES[pinSeleccionadoPopup.estado_hecho].classes
                  }`}
                >
                  {ESTADO_BADGE_STYLES[pinSeleccionadoPopup.estado_hecho].label}
                </span>
              </div>

              <div className="text-slate-600 space-y-0.5">
                <div>
                  <span className="font-semibold text-slate-800">Fecha:</span>{' '}
                  {formatFechaHoraAR(pinSeleccionadoPopup.fecha_hora)}
                </div>
                {pinSeleccionadoPopup.nro_expediente_acta && (
                  <div>
                    <span className="font-semibold text-slate-800">Expte/Acta:</span>{' '}
                    <span className="font-mono">{pinSeleccionadoPopup.nro_expediente_acta}</span>
                  </div>
                )}
                <div>
                  <span className="font-semibold text-slate-800">Dependencia:</span>{' '}
                  {pinSeleccionadoPopup.dependencia_nombre || '—'}
                </div>
                <div>
                  <span className="font-semibold text-slate-800">Lugar:</span>{' '}
                  {pinSeleccionadoPopup.localidad_paraje || '—'}
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  Coords: {pinSeleccionadoPopup.latitud}, {pinSeleccionadoPopup.longitud}
                </div>
              </div>

              {pinSeleccionadoPopup.observaciones && (
                <p className="text-slate-700 bg-slate-50 p-2 rounded border border-slate-200 line-clamp-2">
                  {pinSeleccionadoPopup.observaciones}
                </p>
              )}

              {/* Indicadores de anexos */}
              {pinSeleccionadoPopup.clase_registro === 'PROCEDIMIENTO' && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                    Secuestros: {pinSeleccionadoPopup.total_secuestros || 0}
                  </span>
                  <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                    Personas: {pinSeleccionadoPopup.total_personas || 0}
                  </span>
                  <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                    Vehículos: {pinSeleccionadoPopup.total_vehiculos || 0}
                  </span>
                  <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                    Animales: {pinSeleccionadoPopup.total_animales || 0}
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                <select
                  value={pinSeleccionadoPopup.estado_hecho}
                  onChange={async (e) => {
                    const nuevoEstado = e.target.value as EstadoHecho;
                    const act = await api.cambiarEstadoProcedimiento(pinSeleccionadoPopup.id, nuevoEstado);
                    setPinSeleccionadoPopup(act);
                    onDatosActualizados();
                  }}
                  className="border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                >
                  <option value="ACTIVO">Estado: Activo</option>
                  <option value="EN_INVESTIGACION">Estado: En Investigación</option>
                  <option value="ESCLARECIDO">Estado: Esclarecido</option>
                  <option value="ARCHIVADO">Estado: Archivado</option>
                </select>

                <button
                  type="button"
                  onClick={() => onAbrirDetalle(pinSeleccionadoPopup.id)}
                  className="inline-flex items-center gap-1.5 bg-blue-700 hover:bg-blue-800 text-white font-semibold px-3 py-1.5 rounded"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Ver Ficha Completa
                </button>
              </div>
            </div>
          </div>
        )}

        {/* HUD inferior con coordenadas del cursor */}
        <div className="pointer-events-none absolute bottom-2 right-14 z-[450] bg-slate-900/85 text-slate-100 text-[11px] font-mono px-2.5 py-1 rounded shadow tabular-nums">
          {cargando
            ? 'Actualizando mapa...'
            : cursorCoords
              ? `Lat ${cursorCoords.lat} | Lng ${cursorCoords.lng} (${registrosGeorreferenciados.length} pines)`
              : `Tucumán • ${registrosGeorreferenciados.length} pines visibles`}
        </div>

        {/* Lienzo del Mapa */}
        <div
          ref={mapContainerRef}
          className={`w-full h-full ${modoClicCarga ? 'cursor-crosshair' : 'cursor-grab'}`}
        />
      </div>

      {/* Modal de Carga Rápida al hacer clic en un punto del mapa */}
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
