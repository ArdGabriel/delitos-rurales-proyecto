import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Check,
  Crosshair,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { etiquetaRegional, Jurisdiccion } from '../types/domain';
import {
  cargarJurisdiccionesGeoJson,
  detectarJurisdiccionExacta,
} from '../utils/jurisdiccionesGeo';
import { Modal } from './Motion';

const TUCUMAN_DEFAULT: [number, number] = [-26.8241, -65.2226];
const TUCUMAN_VIEWBOX = '-66.18,-26.06,-64.48,-28.02';

type CapaPicker = 'HIBRIDO' | 'SATELITE' | 'CALLES' | 'OSM';

interface ResultadoNominatim {
  display_name: string;
  lat: string;
  lon: string;
}

async function reverseGeocodificar(lat: number, lng: number): Promise<string> {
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
  latitud: string;
  longitud: string;
  jurisdicciones?: Jurisdiccion[];
  altura?: number;
  onChange: (lat: string, lng: string, extra?: { jurisdiccionId?: number | null; jurisdiccionNombre?: string | null; direccion?: string }) => void;
}

export const SelectorMapaUbicacion: React.FC<Props> = ({
  latitud,
  longitud,
  jurisdicciones = [],
  altura = 380,
  onChange,
}) => {
  const [capa, setCapa] = useState<CapaPicker>('CALLES');
  const [busqueda, setBusqueda] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [resultados, setResultados] = useState<ResultadoNominatim[]>([]);
  const [direccionDetectada, setDireccionDetectada] = useState<string>('');
  const [jurDetectada, setJurDetectada] = useState<string>('');
  const [obteniendoGps, setObteniendoGps] = useState(false);
  const [errorGps, setErrorGps] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const layersRef = useRef<Record<CapaPicker, L.TileLayer> | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const jurisdiccionesRef = useRef(jurisdicciones);
  jurisdiccionesRef.current = jurisdicciones;

  const emitirPunto = async (lat: number, lng: number, dirManual?: string) => {
    const latStr = lat.toFixed(6);
    const lngStr = lng.toFixed(6);
    const det = detectarJurisdiccionExacta(lat, lng, jurisdiccionesRef.current);
    setJurDetectada(
      det.nombre
        ? `${det.nombre}${det.unidadRegional ? ` · ${etiquetaRegional(det.unidadRegional)}` : ''}`
        : ''
    );
    onChangeRef.current(latStr, lngStr, {
      jurisdiccionId: det.id,
      jurisdiccionNombre: det.nombre,
      direccion: dirManual,
    });

    if (dirManual) {
      setDireccionDetectada(dirManual);
    } else {
      setDireccionDetectada('Consultando referencia…');
      const dir = await reverseGeocodificar(lat, lng);
      setDireccionDetectada(dir);
      if (dir) {
        onChangeRef.current(latStr, lngStr, {
          jurisdiccionId: det.id,
          jurisdiccionNombre: det.nombre,
          direccion: dir,
        });
      }
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const hasInit = latitud !== '' && longitud !== '' && !Number.isNaN(Number(latitud)) && !Number.isNaN(Number(longitud));
    const initialLat = hasInit ? Number(latitud) : TUCUMAN_DEFAULT[0];
    const initialLng = hasInit ? Number(longitud) : TUCUMAN_DEFAULT[1];
    const initialZoom = hasInit ? 14 : 9;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom: initialZoom,
    });

    const capas: Record<CapaPicker, L.TileLayer> = {
      HIBRIDO: L.tileLayer('https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
        maxZoom: 20,
      }),
      SATELITE: L.tileLayer('https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
        subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
        maxZoom: 20,
      }),
      CALLES: L.tileLayer('https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
        subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
        maxZoom: 20,
      }),
      OSM: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        className: 'map-tiles-streets',
      }),
    };

    capas.CALLES.addTo(map);

    // Polígonos suaves de referencia de Comisarías
    cargarJurisdiccionesGeoJson()
      .then((geo) => {
        if (!mapRef.current || !geo) return;
        L.geoJSON(geo as any, {
          interactive: false,
          style: {
            color: '#f59e0b',
            weight: 1.3,
            opacity: 0.65,
            fillOpacity: 0.04,
            dashArray: '4 4',
          },
        }).addTo(map);
      })
      .catch(() => {});

    map.on('click', (ev: L.LeafletMouseEvent) => {
      emitirPunto(ev.latlng.lat, ev.latlng.lng);
    });

    mapRef.current = map;
    layersRef.current = capas;

    // Recalcular dimensiones cuando termina de abrir el modal o contenedor animado
    const t1 = window.setTimeout(() => map.invalidateSize(), 80);
    const t2 = window.setTimeout(() => map.invalidateSize(), 260);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const capas = layersRef.current;
    if (!map || !capas) return;

    (Object.keys(capas) as CapaPicker[]).forEach((k) => {
      if (k === capa) {
        if (!map.hasLayer(capas[k])) capas[k].addTo(map);
      } else if (map.hasLayer(capas[k])) {
        map.removeLayer(capas[k]);
      }
    });
  }, [capa]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const latNum = Number(latitud);
    const lngNum = Number(longitud);
    const valid = latitud !== '' && longitud !== '' && !Number.isNaN(latNum) && !Number.isNaN(lngNum);

    if (!valid) {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      setJurDetectada('');
      setDireccionDetectada('');
      return;
    }

    const det = detectarJurisdiccionExacta(latNum, lngNum, jurisdicciones);
    if (det.nombre) {
      setJurDetectada(
        `${det.nombre}${det.unidadRegional ? ` · ${etiquetaRegional(det.unidadRegional)}` : ''}`
      );
    }

    const pinIcon = L.divIcon({
      className: 'dgdrya-custom-pin',
      html: `<div style="width:34px;height:42px;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.45));"><svg viewBox="0 0 36 44" width="34" height="42"><path d="M18 2C9.7 2 3 8.7 3 17c0 10.6 15 25 15 25s15-14.4 15-25C33 8.7 26.3 2 18 2z" fill="#086b2d" stroke="#ffffff" stroke-width="3"/><circle cx="18" cy="17" r="5.2" fill="#ffffff"/></svg></div>`,
      iconSize: [34, 42],
      iconAnchor: [17, 40],
    });

    if (!markerRef.current) {
      const m = L.marker([latNum, lngNum], { icon: pinIcon, draggable: true }).addTo(map);
      m.on('dragend', () => {
        const pos = m.getLatLng();
        emitirPunto(pos.lat, pos.lng);
      });
      markerRef.current = m;
    } else {
      markerRef.current.setLatLng([latNum, lngNum]);
    }
  }, [latitud, longitud, jurisdicciones]);

  const buscarLugar = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = busqueda.trim();
    if (!q) return;
    setBuscando(true);
    setResultados([]);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
        `${q}, Tucumán, Argentina`
      )}&viewbox=${TUCUMAN_VIEWBOX}&bounded=1&limit=5`;
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'Accept-Language': 'es-AR,es' },
      });
      const data = (await res.json()) as ResultadoNominatim[];
      setResultados(Array.isArray(data) ? data : []);
    } catch {
      setResultados([]);
    } finally {
      setBuscando(false);
    }
  };

  const irAResultado = (r: ResultadoNominatim) => {
    const lat = Number(r.lat);
    const lng = Number(r.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    setResultados([]);
    const dirCorta = r.display_name.split(',').slice(0, 3).join(',').trim();
    mapRef.current?.setView([lat, lng], 15, { animate: true });
    emitirPunto(lat, lng, dirCorta);
  };

  const usarMiGps = () => {
    if (!('geolocation' in navigator)) {
      setErrorGps('Este dispositivo o navegador no soporta geolocalización GPS.');
      return;
    }
    setObteniendoGps(true);
    setErrorGps(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setObteniendoGps(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        mapRef.current?.setView([lat, lng], 16, { animate: true });
        emitirPunto(lat, lng);
      },
      (err) => {
        setObteniendoGps(false);
        setErrorGps(
          err.code === 1
            ? 'Permiso de ubicación denegado en el navegador.'
            : 'No se pudo obtener la señal GPS actual.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  return (
    <div className="picker-map" style={{ display: 'grid', gap: 0 }}>
      {/* Barra superior limpia: Buscador + Capas + Centrar */}
      <div
        className="picker-map-bar"
        style={{ gap: 10, padding: '10px 12px', background: 'var(--surface-2)' }}
      >
        <form
          onSubmit={buscarLugar}
          style={{ display: 'flex', gap: 6, flex: '1 1 280px', minWidth: 0, position: 'relative' }}
        >
          <div className="input-icon" style={{ flex: 1, minWidth: 0 }}>
            <Search size={15} aria-hidden="true" />
            <input
              type="text"
              placeholder="Buscar localidad, ruta o paraje en Tucumán…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              style={{ minHeight: 34, fontSize: '0.82rem' }}
            />
          </div>
          <button type="submit" className="btn sm" disabled={buscando}>
            {buscando ? <Loader2 size={14} className="login-spin" /> : 'Ir'}
          </button>

          {resultados.length > 0 && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 4px)',
                left: 0,
                right: 0,
                zIndex: 1100,
                background: 'var(--surface)',
                border: '1px solid var(--line-strong)',
                borderRadius: 10,
                boxShadow: 'var(--shadow-pop)',
                overflow: 'hidden',
              }}
            >
              {resultados.map((r, i) => (
                <button
                  key={`${r.lat}-${r.lon}-${i}`}
                  type="button"
                  onClick={() => irAResultado(r)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    width: '100%',
                    padding: '8px 12px',
                    border: 0,
                    borderBottom: i < resultados.length - 1 ? '1px solid var(--line)' : 0,
                    background: 'transparent',
                    textAlign: 'left',
                    fontSize: '0.8rem',
                    color: 'var(--text)',
                  }}
                >
                  <MapPin size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.display_name}
                  </span>
                </button>
              ))}
            </div>
          )}
        </form>

        <div className="picker-map-actions">
          <div className="segmented" role="group" aria-label="Vista del mapa">
            <button type="button" aria-pressed={capa === 'HIBRIDO'} onClick={() => setCapa('HIBRIDO')}>
              Híbrido
            </button>
            <button type="button" aria-pressed={capa === 'SATELITE'} onClick={() => setCapa('SATELITE')}>
              Satélite
            </button>
            <button type="button" aria-pressed={capa === 'CALLES'} onClick={() => setCapa('CALLES')}>
              Calles
            </button>
            <button type="button" aria-pressed={capa === 'OSM'} onClick={() => setCapa('OSM')}>
              OSM
            </button>
          </div>
          <button
            type="button"
            className="btn sm"
            onClick={usarMiGps}
            disabled={obteniendoGps}
            title="Usar ubicación GPS actual del dispositivo"
          >
            {obteniendoGps ? (
              <Loader2 size={15} className="login-spin" aria-hidden="true" />
            ) : (
              <LocateFixed size={15} aria-hidden="true" />
            )}
            Mi GPS
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={() => mapRef.current?.setView(TUCUMAN_DEFAULT, 9, { animate: true })}
            title="Centrar vista en Tucumán"
          >
            <Crosshair size={15} aria-hidden="true" />
            Tucumán
          </button>
          {(latitud || longitud) && (
            <button
              type="button"
              className="btn sm ghost danger"
              onClick={() => onChange('', '')}
              title="Quitar punto seleccionado"
            >
              <Trash2 size={15} aria-hidden="true" />
              Quitar
            </button>
          )}
        </div>
      </div>

      {/* Lienzo del mapa */}
      <div
        ref={containerRef}
        className="picker-map-canvas"
        style={{ height: altura, minHeight: altura }}
      />

      {/* Pie informativo en tiempo real */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '9px 14px',
          background: 'var(--surface)',
          borderTop: '1px solid var(--line)',
          fontSize: '0.8rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <MapPin size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          {latitud && longitud ? (
            <>
              <strong>
                {Number(latitud).toFixed(5)}, {Number(longitud).toFixed(5)}
              </strong>
              {jurDetectada && <span className="tag accent">{jurDetectada}</span>}
              {direccionDetectada && (
                <span style={{ color: 'var(--text-2)' }}>· {direccionDetectada}</span>
              )}
            </>
          ) : (
            <span style={{ color: 'var(--text-2)' }}>
              Hacé clic en el mapa, buscá un paraje o tocá &ldquo;Mi GPS&rdquo; para fijar la ubicación.
            </span>
          )}
          {errorGps && (
            <span style={{ color: 'var(--danger)', fontWeight: 600 }}>{errorGps}</span>
          )}
        </div>
      </div>
    </div>
  );
};

interface ModalSelectorMapaProps {
  latitudInicial: string;
  longitudInicial: string;
  jurisdicciones: Jurisdiccion[];
  onConfirmar: (datos: {
    latitud: string;
    longitud: string;
    jurisdiccionId?: number | null;
    direccion?: string;
  }) => void;
  onCerrar: () => void;
}

export const ModalSelectorMapa: React.FC<ModalSelectorMapaProps> = ({
  latitudInicial,
  longitudInicial,
  jurisdicciones,
  onConfirmar,
  onCerrar,
}) => {
  const [lat, setLat] = useState(latitudInicial);
  const [lng, setLng] = useState(longitudInicial);
  const [jurId, setJurId] = useState<number | null | undefined>(undefined);
  const [dir, setDir] = useState<string | undefined>(undefined);

  return (
    <Modal onClose={onCerrar} labelledBy="modal-mapa-titulo" maxWidth={960}>
      <div className="modal-head">
        <div>
          <h2 id="modal-mapa-titulo">Ubicación geográfica del hecho</h2>
          <p>Buscá una localidad o hacé clic sobre el mapa para marcar el punto exacto (podés arrastrar el pin).</p>
        </div>
        <button type="button" className="btn ghost icon" onClick={onCerrar} aria-label="Cerrar mapa">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="modal-body" style={{ padding: '14px 18px' }}>
        <SelectorMapaUbicacion
          latitud={lat}
          longitud={lng}
          jurisdicciones={jurisdicciones}
          altura={430}
          onChange={(nLat, nLng, extra) => {
            setLat(nLat);
            setLng(nLng);
            if (extra?.jurisdiccionId !== undefined) setJurId(extra.jurisdiccionId);
            if (extra?.direccion) setDir(extra.direccion);
          }}
        />
      </div>

      <div className="modal-foot">
        <span className="spacer" style={{ fontSize: '0.8rem', color: 'var(--text-2)' }}>
          {lat && lng
            ? 'Podés arrastrar el pin verde para ajustar con precisión.'
            : 'Seleccioná un punto en el mapa antes de confirmar.'}
        </span>
        <button type="button" className="btn" onClick={onCerrar}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            onConfirmar({
              latitud: lat,
              longitud: lng,
              jurisdiccionId: jurId,
              direccion: dir,
            });
          }}
        >
          <Check size={16} aria-hidden="true" />
          {lat && lng ? 'Confirmar ubicación' : 'Guardar sin coordenadas'}
        </button>
      </div>
    </Modal>
  );
};
