import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, MapPin, Plus, Sparkles } from 'lucide-react';
import {
  CatalogosPayload,
  etiquetaRegional,
  FranjaHoraria,
  TipoAltaHecho,
  TipoProcedimiento,
  UNIDADES_REGIONALES_TUCUMAN,
} from '../../types/domain';
import { BuscadorSelect } from '../BuscadorSelect';
import {
  calcularFranjaHoraria,
  calcularMesYDia,
  ETIQUETAS_FRANJA,
  limpiarYFormatearResena,
  OPCIONES_ARMAS_UTILIZADAS,
  OPCIONES_RESUELTO_POR,
  OPCIONES_VEHICULOS_UTILIZADOS,
} from '../../utils/wizardHelpers';
import { detectarJurisdiccionExacta } from '../../utils/jurisdiccionesGeo';
import { DelitoIconSvg } from '../../utils/delitoIcons';
import { api } from '../../services/api';

export interface EstadoPaso1 {
  tipo_alta: TipoAltaHecho;
  tipo_procedimiento: TipoProcedimiento;
  es_evasion_tributaria: boolean;
  nro_expediente_acta: string;
  jurisdiccion_id: number | '';
  dependencia_id: number | '';
  fecha_delito: string;
  hora_delito: string;
  franja_horaria: FranjaHoraria | '';
  direccion_hecho: string;
  latitud: string;
  longitud: string;
  lugar_hecho_id: number | '';
  detalle_lugar_id: number | '';
  resuelto: 'SI' | 'NO';
  resuelto_por: string[];
}

export interface EstadoPaso2 {
  delito_id: number | '';
  modus_operandi_id: number | '';
  observaciones: string;
  vehiculos_utilizados: string[];
  desc_vehiculos_utilizados: string;
  armas_utilizadas: string[];
  detalle_arma: string;
}

interface PropsPaso1 {
  catalogos: CatalogosPayload;
  esAdmin?: boolean;
  datos: EstadoPaso1;
  onAbrirMapa?: () => void;
  onChange: (parcial: Partial<EstadoPaso1>) => void;
  onRecargarCatalogos: () => Promise<void>;
}

export const Paso1Hecho: React.FC<PropsPaso1> = ({
  catalogos,
  esAdmin = false,
  datos,
  onAbrirMapa,
  onChange,
  onRecargarCatalogos,
}) => {
  const [agregandoDetalle, setAgregandoDetalle] = useState(false);
  const [nuevoDetalle, setNuevoDetalle] = useState('');
  const [regionalFiltro, setRegionalFiltro] = useState<string>('');
  const direccionInputRef = useRef<HTMLInputElement | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const { mes, dia } = useMemo(() => calcularMesYDia(datos.fecha_delito), [datos.fecha_delito]);

  // Autocompletado Google Places en "Dirección del hecho" cuando el SDK está cargado
  useEffect(() => {
    const g = (window as any).google;
    if (!g?.maps?.places?.Autocomplete || !direccionInputRef.current) return;

    const autocomplete = new g.maps.places.Autocomplete(direccionInputRef.current, {
      componentRestrictions: { country: 'ar' },
      bounds: new g.maps.LatLngBounds(
        { lat: -28.05, lng: -66.2 },
        { lat: -26.05, lng: -64.4 }
      ),
      strictBounds: false,
      fields: ['formatted_address', 'geometry', 'name'],
    });

    const listener = autocomplete.addListener('place_changed', () => {
      const place = autocomplete.getPlace();
      if (!place) return;
      const addr = String(place.formatted_address || place.name || '').replace(/,\s*Argentina$/i, '');
      const loc = place.geometry?.location;
      if (loc) {
        const lat = Number(loc.lat().toFixed(6));
        const lng = Number(loc.lng().toFixed(6));
        const jurId = detectarJurisdiccionExacta(lat, lng, catalogos.jurisdicciones).id;
        onChangeRef.current({
          direccion_hecho: addr,
          latitud: lat.toFixed(6),
          longitud: lng.toFixed(6),
          ...(jurId ? { jurisdiccion_id: jurId } : {}),
        });
      } else if (addr) {
        onChangeRef.current({ direccion_hecho: addr });
      }
    });

    return () => {
      if (g?.maps?.event && listener) g.maps.event.removeListener(listener);
    };
  }, [catalogos.jurisdicciones]);

  // Sincronizar Regional automáticamente cuando se elige o detecta una Comisaría
  useEffect(() => {
    if (!datos.jurisdiccion_id) return;
    const jur = catalogos.jurisdicciones.find((j) => j.id === datos.jurisdiccion_id);
    if (jur?.unidad_regional) {
      setRegionalFiltro(jur.unidad_regional);
    }
  }, [datos.jurisdiccion_id, catalogos.jurisdicciones]);

  const itemsJurisdicciones = useMemo(
    () =>
      catalogos.jurisdicciones
        .filter((j) => !regionalFiltro || j.unidad_regional === regionalFiltro)
        .map((j) => ({
          id: j.id,
          etiqueta: j.nombre,
          subtitulo: etiquetaRegional(j.unidad_regional) || null,
        })),
    [catalogos.jurisdicciones, regionalFiltro]
  );

  const itemsDependencias = useMemo(
    () =>
      catalogos.dependencias
        .filter((d) => d.activa || d.id === datos.dependencia_id)
        .map((d) => ({ id: d.id, etiqueta: d.nombre, subtitulo: d.zona })),
    [catalogos.dependencias, datos.dependencia_id]
  );

  const toggleResueltoPor = (op: string) => {
    const existe = datos.resuelto_por.includes(op);
    onChange({
      resuelto_por: existe
        ? datos.resuelto_por.filter((x) => x !== op)
        : [...datos.resuelto_por, op],
    });
  };

  const guardarNuevoDetalle = async () => {
    const limpio = nuevoDetalle.trim();
    if (!limpio) return;
    try {
      const creado = await api.crearDetalleLugar(limpio);
      await onRecargarCatalogos();
      onChange({ detalle_lugar_id: creado.id });
      setNuevoDetalle('');
      setAgregandoDetalle(false);
    } catch (err: any) {
      alert(err.message || 'No se pudo agregar la opción.');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="form-grid cols-3">
        <label className="field">
          <span className="field-label">Tipo de alta</span>
          <select
            value={datos.tipo_alta}
            onChange={(e) => onChange({ tipo_alta: e.target.value as TipoAltaHecho })}
          >
            <option value="HECHO_GENERAL">Hecho general</option>
            <option value="DENUNCIA">Denuncia</option>
            <option value="PROCEDIMIENTO">Procedimiento</option>
            <option value="OPERATIVO">Operativo / Control</option>
          </select>
        </label>

        <label className="field">
          <span className="field-label">N° imagen-sumario o fecha memorándum</span>
          <input
            type="text"
            placeholder="Ej.: SUM-815/26 o Memo 02/12/2026"
            value={datos.nro_expediente_acta}
            onChange={(e) => onChange({ nro_expediente_acta: e.target.value })}
          />
        </label>

        <label className="field">
          <span className="field-label">Encuadre legal</span>
          <select
            value={datos.tipo_procedimiento}
            onChange={(e) => onChange({ tipo_procedimiento: e.target.value as TipoProcedimiento })}
          >
            <option value="CAUSA">Causa judicial / penal</option>
            <option value="INFRACCION">Infracción (ley especial)</option>
          </select>
        </label>
      </div>

      <div className="form-grid cols-3">
        <label className="field">
          <span className="field-label">Unidad Regional</span>
          <select
            value={regionalFiltro}
            onChange={(e) => {
              const ur = e.target.value;
              setRegionalFiltro(ur);
              if (ur && datos.jurisdiccion_id) {
                const actual = catalogos.jurisdicciones.find((j) => j.id === datos.jurisdiccion_id);
                if (actual && actual.unidad_regional !== ur) {
                  onChange({ jurisdiccion_id: '' });
                }
              }
            }}
          >
            <option value="">Todas las Regionales (130 comisarías)</option>
            {UNIDADES_REGIONALES_TUCUMAN.map((u) => (
              <option key={u.codigo} value={u.codigo}>
                {u.etiqueta}
              </option>
            ))}
          </select>
        </label>

        <div className="field">
          <span className="field-label">
            Jurisdicción (Comisaría)<span className="req">*</span>
          </span>
          <BuscadorSelect
            items={itemsJurisdicciones}
            value={datos.jurisdiccion_id}
            onChange={(id) => onChange({ jurisdiccion_id: id })}
            placeholder="Autocompletada por mapa o seleccioná…"
          />
        </div>

        <div className="field">
          <span className="field-label">
            Dependencia interviniente<span className="req">*</span>
          </span>
          <BuscadorSelect
            items={itemsDependencias}
            value={datos.dependencia_id}
            onChange={(id) => onChange({ dependencia_id: id })}
            placeholder="Buscá dependencia policial…"
          />
        </div>
      </div>

      <div className="form-grid cols-3">
        <label className="field">
          <span className="field-label">
            Fecha del delito<span className="req">*</span>
          </span>
          <input
            type="date"
            required
            value={datos.fecha_delito}
            onChange={(e) => onChange({ fecha_delito: e.target.value })}
          />
        </label>

        <label className="field">
          <span className="field-label">Mes ocurrido el delito</span>
          <input type="text" readOnly value={mes} />
        </label>

        <label className="field">
          <span className="field-label">Día ocurrido del hecho</span>
          <input type="text" readOnly value={dia} />
        </label>
      </div>

      <div className="form-grid">
        <label className="field">
          <span className="field-label">Hora del delito</span>
          <input
            type="time"
            value={datos.hora_delito}
            onChange={(e) => {
              const h = e.target.value;
              const franjaAuto = calcularFranjaHoraria(h);
              onChange({
                hora_delito: h,
                franja_horaria: franjaAuto || datos.franja_horaria,
              });
            }}
          />
        </label>

        <label className="field">
          <span className="field-label">Franja horaria (autocompletada según la hora)</span>
          <select
            value={datos.franja_horaria}
            onChange={(e) => onChange({ franja_horaria: e.target.value as FranjaHoraria | '' })}
          >
            <option value="">Sin especificar</option>
            {(Object.keys(ETIQUETAS_FRANJA) as FranjaHoraria[]).map((f) => (
              <option key={f} value={f}>
                {ETIQUETAS_FRANJA[f]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="form-grid">
        <label className="field">
          <span className="field-label">
            Dirección del hecho<span className="req">*</span>
          </span>
          <input
            ref={direccionInputRef}
            type="text"
            required
            placeholder="Ej.: Ruta Prov. 304 Km 48 — Paraje Las Piedritas"
            value={datos.direccion_hecho}
            onChange={(e) => onChange({ direccion_hecho: e.target.value })}
          />
        </label>

        <div className="field" style={{ alignContent: 'end' }}>
          <button
            type="button"
            className="btn"
            onClick={() => onAbrirMapa?.()}
          >
            <MapPin size={16} aria-hidden="true" />
            {datos.latitud && datos.longitud
              ? `Ubicación: ${Number(datos.latitud).toFixed(4)}, ${Number(datos.longitud).toFixed(4)} (Cambiar)`
              : 'Abrir mapa para marcar ubicación'}
          </button>
        </div>
      </div>

      <div className="form-grid">
        <label className="field">
          <span className="field-label">Lugar del hecho</span>
          <select
            value={datos.lugar_hecho_id}
            onChange={(e) =>
              onChange({ lugar_hecho_id: e.target.value ? Number(e.target.value) : '' })
            }
          >
            <option value="">Seleccioná lugar…</option>
            {catalogos.lugaresHecho.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nombre}
              </option>
            ))}
          </select>
        </label>

        <div className="field">
          <span className="field-label">Detalle del lugar</span>
          <div className={esAdmin ? 'field-with-plus' : undefined}>
            <select
              value={datos.detalle_lugar_id}
              onChange={(e) =>
                onChange({ detalle_lugar_id: e.target.value ? Number(e.target.value) : '' })
              }
            >
              <option value="">Seleccioná detalle…</option>
              {catalogos.detallesLugar.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
            {esAdmin && (
              <button
                type="button"
                className="btn icon"
                onClick={() => setAgregandoDetalle((v) => !v)}
                aria-label="Agregar nuevo detalle del lugar"
                title="Agregar opción al catálogo (Admin)"
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          {esAdmin && agregandoDetalle && (
            <div className="field-with-plus" style={{ marginTop: 6 }}>
              <input
                type="text"
                placeholder="Nuevo detalle de lugar…"
                value={nuevoDetalle}
                onChange={(e) => setNuevoDetalle(e.target.value)}
              />
              <button type="button" className="btn primary sm" onClick={guardarNuevoDetalle}>
                Agregar
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="form-subsection">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="section-label">¿El hecho fue resuelto?</span>
            <div className="segmented" role="group" aria-label="¿El hecho fue resuelto?">
              {(['SI', 'NO'] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={datos.resuelto === val}
                  onClick={() => onChange({ resuelto: val })}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          <label className="check-field">
            <input
              type="checkbox"
              checked={datos.es_evasion_tributaria}
              onChange={(e) => onChange({ es_evasion_tributaria: e.target.checked })}
            />
            <span>Ley 26.735 (Evasión tributaria / carga irregular)</span>
          </label>
        </div>

        <div className="field">
          <span className="field-label">Fue resuelto por:</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {OPCIONES_RESUELTO_POR.map((op) => {
              const checked = datos.resuelto_por.includes(op);
              return (
                <label key={op} className="filter-chip">
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={checked}
                    onChange={() => toggleResueltoPor(op)}
                  />
                  <span className="check-box" aria-hidden="true">
                    <Check size={12} strokeWidth={3} />
                  </span>
                  <span>{op}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// PASO 2 — DELITO
// ============================================================================

interface PropsPaso2 {
  catalogos: CatalogosPayload;
  esAdmin?: boolean;
  datos: EstadoPaso2;
  onChange: (parcial: Partial<EstadoPaso2>) => void;
  onRecargarCatalogos: () => Promise<void>;
}

export const Paso2Delito: React.FC<PropsPaso2> = ({
  catalogos,
  esAdmin = false,
  datos,
  onChange,
  onRecargarCatalogos,
}) => {
  const [agregandoDelito, setAgregandoDelito] = useState(false);
  const [nuevoDelitoNombre, setNuevoDelitoNombre] = useState('');
  const [nuevoDelitoTipId, setNuevoDelitoTipId] = useState<number | ''>(
    catalogos.tipificaciones[0]?.id || ''
  );

  const [agregandoModus, setAgregandoModus] = useState(false);
  const [nuevoModusNombre, setNuevoModusNombre] = useState('');
  const [redaccionOk, setRedaccionOk] = useState(false);

  const modusDisponibles = useMemo(
    () =>
      datos.delito_id
        ? catalogos.modusOperandi.filter((m) => m.delito_id === datos.delito_id)
        : [],
    [catalogos.modusOperandi, datos.delito_id]
  );

  const guardarNuevoDelito = async () => {
    const nombre = nuevoDelitoNombre.trim();
    if (!nombre) return;
    try {
      const creado = await api.crearDelito(nombre, nuevoDelitoTipId ? Number(nuevoDelitoTipId) : null);
      await onRecargarCatalogos();
      onChange({ delito_id: creado.id, modus_operandi_id: '' });
      setNuevoDelitoNombre('');
      setAgregandoDelito(false);
    } catch (err: any) {
      alert(err.message || 'No se pudo agregar el delito.');
    }
  };

  const guardarNuevoModus = async () => {
    const nombre = nuevoModusNombre.trim();
    if (!nombre || !datos.delito_id) return;
    try {
      const creado = await api.crearModusOperandi(Number(datos.delito_id), nombre);
      await onRecargarCatalogos();
      onChange({ modus_operandi_id: creado.id });
      setNuevoModusNombre('');
      setAgregandoModus(false);
    } catch (err: any) {
      alert(err.message || 'No se pudo agregar el modus operandi.');
    }
  };

  const toggleLista = (campo: 'vehiculos_utilizados' | 'armas_utilizadas', valor: string) => {
    const actual = datos[campo].filter((x) => !(campo === 'armas_utilizadas' && x.toLowerCase() === 'no consta'));
    if (campo === 'armas_utilizadas') {
      if (actual.includes(valor)) {
        onChange({ armas_utilizadas: actual.filter((x) => x !== valor) });
      } else if (valor === 'Ninguna') {
        onChange({ armas_utilizadas: ['Ninguna'] });
      } else {
        onChange({ armas_utilizadas: [...actual.filter((x) => x !== 'Ninguna'), valor] });
      }
      return;
    }
    onChange({
      [campo]: actual.includes(valor) ? actual.filter((x) => x !== valor) : [...actual, valor],
    });
  };

  const revisarRedaccion = () => {
    onChange({ observaciones: limpiarYFormatearResena(datos.observaciones) });
    setRedaccionOk(true);
    setTimeout(() => setRedaccionOk(false), 2200);
  };

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="form-grid">
        <div className="field">
          <span className="field-label">
            Delito cometido<span className="req">*</span>
          </span>
          <div className={esAdmin ? 'field-with-plus' : undefined}>
            <select
              value={datos.delito_id}
              onChange={(e) => {
                const nuevoId = e.target.value ? Number(e.target.value) : '';
                const primerModus = nuevoId
                  ? catalogos.modusOperandi.find((m) => m.delito_id === nuevoId)
                  : undefined;
                onChange({
                  delito_id: nuevoId,
                  modus_operandi_id: primerModus ? primerModus.id : '',
                });
              }}
            >
              <option value="">Seleccioná delito cometido…</option>
              {catalogos.delitos.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
            {esAdmin && (
              <button
                type="button"
                className="btn icon"
                onClick={() => setAgregandoDelito((v) => !v)}
                aria-label="Agregar nuevo delito"
                title="Agregar nuevo delito al catálogo (Admin)"
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          {esAdmin && agregandoDelito && (
            <div className="entry-row" style={{ marginTop: 6 }}>
              <input
                type="text"
                placeholder="Nombre del nuevo delito…"
                value={nuevoDelitoNombre}
                onChange={(e) => setNuevoDelitoNombre(e.target.value)}
              />
              <div className="field-with-plus">
                <select
                  value={nuevoDelitoTipId}
                  onChange={(e) => setNuevoDelitoTipId(e.target.value ? Number(e.target.value) : '')}
                >
                  {catalogos.tipificaciones.map((t) => (
                    <option key={t.id} value={t.id}>
                      Pin en mapa: {t.nombre}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn primary sm" onClick={guardarNuevoDelito}>
                  Guardar
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="field">
          <span className="field-label">
            Modus operandi<span className="req">*</span>
          </span>
          <div className={esAdmin ? 'field-with-plus' : undefined}>
            <select
              value={datos.modus_operandi_id}
              disabled={!datos.delito_id}
              onChange={(e) =>
                onChange({ modus_operandi_id: e.target.value ? Number(e.target.value) : '' })
              }
            >
              <option value="">
                {datos.delito_id ? 'Seleccioná modus operandi…' : 'Primero seleccioná un delito…'}
              </option>
              {modusDisponibles.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
            {esAdmin && (
              <button
                type="button"
                className="btn icon"
                disabled={!datos.delito_id}
                onClick={() => setAgregandoModus((v) => !v)}
                aria-label="Agregar nuevo modus operandi"
                title="Agregar nuevo modus operandi al catálogo (Admin)"
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            )}
          </div>

          {esAdmin && agregandoModus && datos.delito_id && (
            <div className="field-with-plus" style={{ marginTop: 6 }}>
              <input
                type="text"
                placeholder="Nuevo modus operandi…"
                value={nuevoModusNombre}
                onChange={(e) => setNuevoModusNombre(e.target.value)}
              />
              <button type="button" className="btn primary sm" onClick={guardarNuevoModus}>
                Agregar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Vista previa automática del ícono asignado para el mapa y el Cuadro de Referencia */}
      {datos.delito_id && (() => {
        const delitoSel = catalogos.delitos.find((d) => d.id === datos.delito_id);
        const modusSel = catalogos.modusOperandi.find((m) => m.id === datos.modus_operandi_id);
        const tipSel = delitoSel?.tipificacion_id
          ? catalogos.tipificaciones.find((t) => t.id === delitoSel.tipificacion_id)
          : undefined;
        return (
          <div className="inline-band" style={{ justifyContent: 'space-between', padding: '8px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <DelitoIconSvg
                delitoNombre={delitoSel?.nombre}
                tipificacionNombre={tipSel?.nombre}
                modusNombre={modusSel?.nombre}
                colorPin={tipSel?.color_pin}
                size={22}
              />
              <div>
                <strong style={{ fontSize: '0.84rem', display: 'block' }}>
                  Ícono asignado automáticamente en el mapa
                </strong>
                <span className="field-hint" style={{ margin: 0 }}>
                  {delitoSel?.nombre || 'Delito'}
                  {modusSel ? ` · ${modusSel.nombre}` : ''}
                </span>
              </div>
            </div>
            <span className="tag">Automático</span>
          </div>
        );
      })()}

      <div className="field">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <label className="field-label" htmlFor="wizard-resena">
            Reseña del hecho
          </label>
          <button type="button" className="btn sm" onClick={revisarRedaccion}>
            {redaccionOk ? (
              <>
                <Check size={14} aria-hidden="true" />
                Redacción revisada
              </>
            ) : (
              <>
                <Sparkles size={14} aria-hidden="true" />
                Revisar redacción
              </>
            )}
          </button>
        </div>
        <textarea
          id="wizard-resena"
          rows={5}
          placeholder="Describí en forma cronológica las circunstancias del hecho o procedimiento…"
          value={datos.observaciones}
          onChange={(e) => onChange({ observaciones: e.target.value })}
        />
      </div>

      <div className="form-grid">
        <div className="entry-row">
          <span className="section-label">Vehículos utilizados</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {OPCIONES_VEHICULOS_UTILIZADOS.map((op) => {
              const checked = datos.vehiculos_utilizados.includes(op);
              return (
                <label key={op} className="filter-chip">
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={checked}
                    onChange={() => toggleLista('vehiculos_utilizados', op)}
                  />
                  <span className="check-box" aria-hidden="true">
                    <Check size={12} strokeWidth={3} />
                  </span>
                  <span>{op}</span>
                </label>
              );
            })}
          </div>
          <label className="field">
            <span className="field-label">Descripción vehículos utilizados</span>
            <textarea
              rows={2}
              placeholder="Marca, modelo, color, dominio o señas particulares…"
              value={datos.desc_vehiculos_utilizados}
              onChange={(e) => onChange({ desc_vehiculos_utilizados: e.target.value })}
            />
          </label>
        </div>

        <div className="entry-row">
          <span className="section-label">Arma utilizada</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {OPCIONES_ARMAS_UTILIZADAS.map((op) => {
              const checked = datos.armas_utilizadas.includes(op);
              return (
                <label key={op} className="filter-chip">
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={checked}
                    onChange={() => toggleLista('armas_utilizadas', op)}
                  />
                  <span className="check-box" aria-hidden="true">
                    <Check size={12} strokeWidth={3} />
                  </span>
                  <span>{op}</span>
                </label>
              );
            })}
          </div>
          <label className="field">
            <span className="field-label">Detalle del arma utilizada</span>
            <textarea
              rows={2}
              placeholder="Calibre, tipo de escopeta/rifle, cuchillo carnicero…"
              value={datos.detalle_arma}
              onChange={(e) => onChange({ detalle_arma: e.target.value })}
            />
          </label>
        </div>
      </div>
    </div>
  );
};
