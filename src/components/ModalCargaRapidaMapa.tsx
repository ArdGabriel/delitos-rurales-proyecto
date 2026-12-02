import React, { useState } from 'react';
import { X, MapPin, ShieldCheck, AlertTriangle, AlertCircle, ArrowRight, Save } from 'lucide-react';
import {
  CatalogosPayload,
  ClaseRegistro,
  EstadoHecho,
  ProcedimientoDetalle,
  TipoProcedimiento,
} from '../types/domain';
import { api } from '../services/api';
import { getNowLocalInputValue } from '../utils/formatters';
import { Modal, Morph } from './Motion';

interface Props {
  latitud: number;
  longitud: number;
  catalogos: CatalogosPayload;
  onClose: () => void;
  onSaved: (nuevo: ProcedimientoDetalle) => void;
  onIrFormularioCompleto: (borrador: {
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
}

export const ModalCargaRapidaMapa: React.FC<Props> = ({
  latitud,
  longitud,
  catalogos,
  onClose,
  onSaved,
  onIrFormularioCompleto,
}) => {
  const depActivas = catalogos.dependencias.filter((d) => d.activa);
  const tipActivas = catalogos.tipificaciones.filter((t) => t.activo);

  const [claseRegistro, setClaseRegistro] = useState<ClaseRegistro>('HECHO_DENUNCIADO');
  const [fechaHora, setFechaHora] = useState<string>(getNowLocalInputValue());
  const [nroExpediente, setNroExpediente] = useState<string>('');
  const [dependenciaId, setDependenciaId] = useState<number | ''>(depActivas[0]?.id || '');
  const [tipoProcedimiento, setTipoProcedimiento] = useState<TipoProcedimiento>('CAUSA');
  const [tipificacionId, setTipificacionId] = useState<number | ''>(tipActivas[0]?.id || '');
  const [localidadParaje, setLocalidadParaje] = useState<string>('');
  const [estadoHecho, setEstadoHecho] = useState<EstadoHecho>('ACTIVO');
  const [esLey26735, setEsLey26735] = useState<boolean>(false);
  const [leyAplicada, setLeyAplicada] = useState<string>('');
  const [observaciones, setObservaciones] = useState<string>('');
  const [usuarioCarga, setUsuarioCarga] = useState<string>('Operador Guardia DGDRyA');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const latFixed = Number(latitud.toFixed(6));
  const lngFixed = Number(longitud.toFixed(6));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGuardando(true);
    try {
      const creado = await api.crearProcedimiento({
        clase_registro: claseRegistro,
        fecha_hora: fechaHora,
        nro_expediente_acta: nroExpediente || null,
        dependencia_id: dependenciaId || null,
        tipo_procedimiento: tipoProcedimiento,
        tipificacion_id: tipificacionId || null,
        es_evasion_tributaria: esLey26735,
        ley_aplicada: leyAplicada || (esLey26735 ? 'Ley 26.735 - Régimen Penal Tributario' : null),
        localidad_paraje: localidadParaje || null,
        latitud: latFixed,
        longitud: lngFixed,
        estado_hecho: estadoHecho,
        observaciones: observaciones || null,
        usuario_carga: usuarioCarga || 'Operador DGDRyA',
      });
      onSaved(creado);
    } catch (err: any) {
      setError(err.message || 'Error al registrar el punto en el mapa.');
    } finally {
      setGuardando(false);
    }
  };

  const irFormularioCompleto = () =>
    onIrFormularioCompleto({
      clase_registro: claseRegistro,
      fecha_hora: fechaHora,
      nro_expediente_acta: nroExpediente,
      dependencia_id: dependenciaId,
      tipo_procedimiento: tipoProcedimiento,
      tipificacion_id: tipificacionId,
      es_evasion_tributaria: esLey26735,
      ley_aplicada: leyAplicada,
      localidad_paraje: localidadParaje,
      latitud: latFixed,
      longitud: lngFixed,
      estado_hecho: estadoHecho,
      observaciones,
      usuario_carga: usuarioCarga,
    });

  return (
    <Modal onClose={onClose} labelledBy="carga-rapida-titulo" maxWidth={720}>
      <div className="modal-head">
        <div>
          <h2 id="carga-rapida-titulo">Cargar en este punto</h2>
          <p>
            <MapPin size={14} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
            {latFixed}, {lngFixed}
          </p>
        </div>
        <button type="button" className="btn ghost icon" onClick={onClose} aria-label="Cerrar">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="modal-body">
          {error && (
            <div className="error-box" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="option-grid" role="group" aria-label="Clase de registro">
            <button
              type="button"
              className="option-card danger-kind"
              aria-pressed={claseRegistro === 'HECHO_DENUNCIADO'}
              onClick={() => {
                setClaseRegistro('HECHO_DENUNCIADO');
                setEstadoHecho('ACTIVO');
              }}
              data-autofocus
            >
              <span className="option-icon">
                <AlertTriangle size={18} aria-hidden="true" />
              </span>
              <span>
                <strong>Hecho denunciado</strong>
                <small>Alerta en el mapa delictivo. No suma a la planilla de secuestros.</small>
              </span>
            </button>
            <button
              type="button"
              className="option-card"
              aria-pressed={claseRegistro === 'PROCEDIMIENTO'}
              onClick={() => {
                setClaseRegistro('PROCEDIMIENTO');
                setEstadoHecho('ESCLARECIDO');
              }}
            >
              <span className="option-icon">
                <ShieldCheck size={18} aria-hidden="true" />
              </span>
              <span>
                <strong>Procedimiento realizado</strong>
                <small>Operativo policial efectivo. Suma a las estadísticas.</small>
              </span>
            </button>
          </div>

          <div className="form-grid">
            <label className="field">
              <span className="field-label">
                Fecha y hora<span className="req">*</span>
              </span>
              <input type="datetime-local" required value={fechaHora} onChange={(e) => setFechaHora(e.target.value)} />
            </label>
            <label className="field">
              <span className="field-label">N° de expediente, acta o denuncia</span>
              <input
                type="text"
                placeholder="DEN-2015/26"
                value={nroExpediente}
                onChange={(e) => setNroExpediente(e.target.value)}
              />
            </label>
            <label className="field span-all">
              <span className="field-label">
                Tipificación<span className="req">*</span>
              </span>
              <select
                required
                value={tipificacionId}
                onChange={(e) => setTipificacionId(e.target.value ? Number(e.target.value) : '')}
              >
                {tipActivas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="field span-all">
              <span className="field-label">
                Dependencia interviniente<span className="req">*</span>
              </span>
              <select
                required
                value={dependenciaId}
                onChange={(e) => setDependenciaId(e.target.value ? Number(e.target.value) : '')}
              >
                {depActivas.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">
                Encuadre<span className="req">*</span>
              </span>
              <select value={tipoProcedimiento} onChange={(e) => setTipoProcedimiento(e.target.value as TipoProcedimiento)}>
                <option value="CAUSA">Causa</option>
                <option value="INFRACCION">Infracción</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">
                Estado<span className="req">*</span>
              </span>
              <select value={estadoHecho} onChange={(e) => setEstadoHecho(e.target.value as EstadoHecho)}>
                <option value="ACTIVO">Activo</option>
                <option value="EN_INVESTIGACION">En investigación</option>
                <option value="ESCLARECIDO">Esclarecido</option>
                <option value="ARCHIVADO">Archivado</option>
              </select>
            </label>
            <label className="field span-all">
              <span className="field-label">
                Localidad, paraje, ruta y km<span className="req">*</span>
              </span>
              <input
                type="text"
                required
                placeholder="Paraje Las Piedritas, RP 304 km 38, Burruyacú"
                value={localidadParaje}
                onChange={(e) => setLocalidadParaje(e.target.value)}
              />
            </label>
            <div className="inline-band span-all">
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={esLey26735}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setEsLey26735(checked);
                    if (checked && !leyAplicada) {
                      setLeyAplicada('Ley 26.735 - Régimen Penal Tributario');
                    }
                  }}
                />
                Ley 26.735 (evasión tributaria o carga irregular)
              </label>
              <input
                type="text"
                aria-label="Ley o artículo aplicado"
                placeholder="Ley o artículo aplicado (opcional)"
                value={leyAplicada}
                onChange={(e) => setLeyAplicada(e.target.value)}
              />
            </div>
            <label className="field span-all">
              <span className="field-label">Síntesis u observaciones</span>
              <textarea
                rows={2}
                placeholder="Breve reseña del hecho o del procedimiento"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="modal-foot">
          <button type="button" className="text-link spacer" onClick={irFormularioCompleto}>
            Cargar con secuestros, personas y vehículos
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn primary" disabled={guardando}>
            <Morph id={guardando ? 'guardando' : 'guardar'} className="button-label">
              {guardando ? (
                'Guardando…'
              ) : (
                <>
                  <Save size={16} aria-hidden="true" />
                  Guardar en el mapa
                </>
              )}
            </Morph>
          </button>
        </div>
      </form>
    </Modal>
  );
};
