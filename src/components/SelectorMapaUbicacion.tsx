import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, Crosshair, Satellite, Trash2 } from 'lucide-react';

const TUCUMAN_DEFAULT: [number, number] = [-26.885, -65.22];

interface Props {
  latitud: string;
  longitud: string;
  onChange: (lat: string, lng: string) => void;
}

export const SelectorMapaUbicacion: React.FC<Props> = ({ latitud, longitud, onChange }) => {
  const [vistaSat, setVistaSat] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const satLayerRef = useRef<L.TileLayer | null>(null);
  const labelsLayerRef = useRef<L.TileLayer | null>(null);
  const osmLayerRef = useRef<L.TileLayer | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = latitud !== '' && !Number.isNaN(Number(latitud)) ? Number(latitud) : TUCUMAN_DEFAULT[0];
    const initialLng = longitud !== '' && !Number.isNaN(Number(longitud)) ? Number(longitud) : TUCUMAN_DEFAULT[1];
    const initialZoom = latitud !== '' && longitud !== '' ? 12 : 8;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom: initialZoom,
    });

    const sat = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19 }
    );
    const labels = L.tileLayer(
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19 }
    );
    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, className: 'map-tiles-streets' });

    sat.addTo(map);
    labels.addTo(map);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      onChange(ev.latlng.lat.toFixed(6), ev.latlng.lng.toFixed(6));
    });

    mapRef.current = map;
    satLayerRef.current = sat;
    labelsLayerRef.current = labels;
    osmLayerRef.current = osm;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const sat = satLayerRef.current!;
    const labels = labelsLayerRef.current!;
    const osm = osmLayerRef.current!;

    if (vistaSat) {
      if (map.hasLayer(osm)) map.removeLayer(osm);
      if (!map.hasLayer(sat)) sat.addTo(map);
      if (!map.hasLayer(labels)) labels.addTo(map);
    } else {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (map.hasLayer(labels)) map.removeLayer(labels);
      if (!map.hasLayer(osm)) osm.addTo(map);
    }
  }, [vistaSat]);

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
      return;
    }

    const pinIcon = L.divIcon({
      className: 'dgdrya-custom-pin',
      html: `<div style="width:30px;height:38px;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.5));"><svg viewBox="0 0 36 44" width="30" height="38"><path d="M18 2C9.7 2 3 8.7 3 17c0 10.6 15 25 15 25s15-14.4 15-25C33 8.7 26.3 2 18 2z" fill="var(--accent)" stroke="#ffffff" stroke-width="3"/><circle cx="18" cy="17" r="5" fill="#ffffff"/></svg></div>`,
      iconSize: [30, 38],
      iconAnchor: [15, 36],
    });

    if (!markerRef.current) {
      const m = L.marker([latNum, lngNum], { icon: pinIcon, draggable: true }).addTo(map);
      m.on('dragend', () => {
        const pos = m.getLatLng();
        onChange(pos.lat.toFixed(6), pos.lng.toFixed(6));
      });
      markerRef.current = m;
    } else {
      markerRef.current.setLatLng([latNum, lngNum]);
    }
  }, [latitud, longitud]);

  return (
    <div className="picker-map">
      <div className="picker-map-bar">
        <span>Hacé clic en el mapa o arrastrá el marcador para fijar la ubicación.</span>
        <div className="picker-map-actions">
          <div className="segmented" role="group" aria-label="Vista del mapa">
            <button type="button" aria-pressed={vistaSat} onClick={() => setVistaSat(true)}>
              <Satellite size={14} aria-hidden="true" />
              Satelital
            </button>
            <button type="button" aria-pressed={!vistaSat} onClick={() => setVistaSat(false)}>
              <Layers size={14} aria-hidden="true" />
              Calles
            </button>
          </div>
          <button type="button" className="btn sm" onClick={() => mapRef.current?.setView(TUCUMAN_DEFAULT, 8)}>
            <Crosshair size={16} aria-hidden="true" />
            Tucumán
          </button>
          {(latitud || longitud) && (
            <button type="button" className="btn sm ghost danger" onClick={() => onChange('', '')}>
              <Trash2 size={16} aria-hidden="true" />
              Quitar pin
            </button>
          )}
        </div>
      </div>
      <div ref={containerRef} className="picker-map-canvas" />
    </div>
  );
};
