import React, { useState } from 'react';
import {
  X,
  Edit3,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  Users,
  Truck,
  Package,
  Home,
  PawPrint,
  Trash2,
} from 'lucide-react';
import { EstadoHecho, ProcedimientoDetalle } from '../types/domain';
import { ESTADO_BADGE_STYLES, formatFechaHoraAR, formatNumberAR } from '../utils/formatters';
import { Modal, Morph } from './Motion';

interface Props {
  detalle: ProcedimientoDetalle;
  onClose: () => void;
  onEditar: (detalle: ProcedimientoDetalle) => void;
  onCambiarEstado: (id: number, nuevoEstado: EstadoHecho) => void | Promise<void>;
  onEliminar?: (id: number) => void | Promise<void>;
  onVerEnMapa?: (lat: number, lng: number, id: number) => void;
}

const suma = (items: Array<{ cantidad: number }>) => items.reduce((acc, i) => acc + i.cantidad, 0);

export const ModalDetalleProcedimiento: React.FC<Props> = ({
  detalle,
  onClose,
  onEditar,
  onCambiarEstado,
  onEliminar,
  onVerEnMapa,
}) => {
  const badge = ESTADO_BADGE_STYLES[detalle.estado_hecho];
  const [confirmando, setConfirmando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const esProcedimiento = detalle.clase_registro === 'PROCEDIMIENTO';

  const cambiarEstado = async (nuevo: EstadoHecho) => {
    setError(null);
    try {
      await onCambiarEstado(detalle.id, nuevo);
    } catch (err: any) {
      setError(err?.message || 'No se pudo cambiar el estado.');
    }
  };

  const eliminar = async () => {
    if (!onEliminar) return;
    setEliminando(true);
    setError(null);
    try {
      await onEliminar(detalle.id);
    } catch (err: any) {
      setError(err?.message || 'No se pudo eliminar el registro.');
      setEliminando(false);
      setConfirmando(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy="detalle-titulo" maxWidth={920}>
      <div className="modal-head">
        <div style={{ minWidth: 0 }}>
          <div className="tag-row" style={{ marginBottom: 8 }}>
            <span className={`tag ${esProcedimiento ? 'accent' : 'danger'}`}>
              {esProcedimiento ? <ShieldCheck size={14} aria-hidden="true" /> : <AlertTriangle size={14} aria-hidden="true" />}
              {esProcedimiento ? 'Procedimiento' : 'Hecho denunciado'}
            </span>
            <span className="tag">{detalle.tipo_procedimiento === 'INFRACCION' ? 'Infracción' : 'Causa'}</span>
            {detalle.es_evasion_tributaria && <span className="tag info">Ley 26.735</span>}
          </div>
          <h2 id="detalle-titulo">{detalle.tipificacion_nombre || 'Sin tipificación asignada'}</h2>
          <p>
            {detalle.nro_expediente_acta || `Registro N° ${detalle.id}`} · {formatFechaHoraAR(detalle.fecha_hora)} ·{' '}
            {detalle.dependencia_nombre || 'Dependencia sin especificar'}
          </p>
        </div>
        <button type="button" className="btn ghost icon" onClick={onClose} aria-label="Cerrar ficha">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="modal-body">
        {error && (
          <div className="error-box" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <dl className="detail-grid">
          <div>
            <dt>Localidad o paraje</dt>
            <dd>{detalle.localidad_paraje || '—'}</dd>
          </div>
          <div>
            <dt>Georreferencia</dt>
            <dd>
              {detalle.latitud !== null && detalle.longitud !== null ? (
                <>
                  {detalle.latitud}, {detalle.longitud}
                  {onVerEnMapa && (
                    <button
                      type="button"
                      className="text-link"
                      style={{ display: 'flex' }}
                      onClick={() => {
                        onVerEnMapa(detalle.latitud!, detalle.longitud!, detalle.id);
                        onClose();
                      }}
                    >
                      <MapPin size={14} aria-hidden="true" />
                      Ver en el mapa
                    </button>
                  )}
                </>
              ) : (
                'Sin coordenadas'
              )}
            </dd>
          </div>
          <div>
            <dt>Estado</dt>
            <dd className="detail-estado">
              <span className={badge.classes}>{badge.label}</span>
              <select
                aria-label="Cambiar estado"
                value={detalle.estado_hecho}
                onChange={(e) => cambiarEstado(e.target.value as EstadoHecho)}
              >
                <option value="ACTIVO">Activo</option>
                <option value="EN_INVESTIGACION">En investigación</option>
                <option value="ESCLARECIDO">Esclarecido</option>
                <option value="ARCHIVADO">Archivado</option>
              </select>
            </dd>
          </div>
          {detalle.ley_aplicada && (
            <div>
              <dt>Normativa aplicada</dt>
              <dd>{detalle.ley_aplicada}</dd>
            </div>
          )}
          <div>
            <dt>Cargado por</dt>
            <dd>{detalle.usuario_carga || '—'}</dd>
          </div>
          {detalle.observaciones && (
            <div style={{ gridColumn: '1 / -1' }}>
              <dt>Observaciones</dt>
              <dd style={{ whiteSpace: 'pre-line' }}>{detalle.observaciones}</dd>
            </div>
          )}
        </dl>

        <section className="detail-section">
          <h3>
            <Package size={18} aria-hidden="true" />
            Secuestros <span className="detail-count">{detalle.secuestros.length}</span>
          </h3>
          {detalle.secuestros.length === 0 ? (
            <p className="detail-empty">Sin elementos secuestrados.</p>
          ) : (
            <div className="table-wrap bordered">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Rubro y subcategoría</th>
                    <th>Origen</th>
                    <th className="num">Cantidad</th>
                    <th>Unidad</th>
                    <th className="num">Valuación estimada</th>
                    <th>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {detalle.secuestros.map((s, idx) => (
                    <tr key={s.id || idx}>
                      <td>
                        <span className="cell-strong">{s.subcategoria}</span>
                        <span className="cell-secondary">{s.rubro}</span>
                      </td>
                      <td>{s.origen}</td>
                      <td className="num">
                        <strong>{formatNumberAR(s.cantidad)}</strong>
                      </td>
                      <td>{s.unidad_codigo}</td>
                      <td className="num">
                        {s.valor_estimado_ars ? `$ ${formatNumberAR(s.valor_estimado_ars, 'ENTERO')}` : '—'}
                      </td>
                      <td>{s.descripcion_detalle || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="detail-columns">
          <section className="detail-section">
            <h3>
              <Home size={18} aria-hidden="true" />
              Allanamientos <span className="detail-count">{detalle.allanamientos.length}</span>
            </h3>
            {detalle.allanamientos.length === 0 ? (
              <p className="detail-empty">Sin allanamientos.</p>
            ) : (
              <ul className="detail-list">
                {detalle.allanamientos.map((a, i) => (
                  <li key={a.id || i}>
                    <span className={`status ${a.resultado === 'POSITIVO' ? 'ok' : 'muted'}`}>
                      {a.resultado === 'POSITIVO' ? 'Positivo' : 'Negativo'}
                    </span>
                    <strong>{a.domicilio_zona || 'Sin domicilio'}</strong>
                    {a.juzgado_interviniente && <span>Juzgado: {a.juzgado_interviniente}</span>}
                    {a.observaciones && <span>{a.observaciones}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="detail-section">
            <h3>
              <Users size={18} aria-hidden="true" />
              Personas <span className="detail-count">{suma(detalle.personas)}</span>
            </h3>
            {detalle.personas.length === 0 ? (
              <p className="detail-empty">Sin personas registradas.</p>
            ) : (
              <ul className="detail-list">
                {detalle.personas.map((p, i) => (
                  <li key={p.id || i}>
                    <strong>
                      {p.cantidad} · {p.situacion}
                    </strong>
                    {(p.apellido_nombre || p.dni) && (
                      <span>
                        {p.apellido_nombre}
                        {p.apellido_nombre && p.dni ? ' · ' : ''}
                        {p.dni && `DNI ${p.dni}`}
                      </span>
                    )}
                    {p.observaciones && <span>{p.observaciones}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="detail-section">
            <h3>
              <Truck size={18} aria-hidden="true" />
              Vehículos <span className="detail-count">{suma(detalle.vehiculos)}</span>
            </h3>
            {detalle.vehiculos.length === 0 ? (
              <p className="detail-empty">Sin vehículos secuestrados ni depositados.</p>
            ) : (
              <ul className="detail-list">
                {detalle.vehiculos.map((v, i) => (
                  <li key={v.id || i}>
                    <strong>
                      {v.cantidad} × {v.tipo_vehiculo}
                    </strong>
                    <span>{v.motivo}</span>
                    {(v.marca_modelo || v.dominio_patente) && (
                      <span>
                        {v.marca_modelo}
                        {v.marca_modelo && v.dominio_patente ? ' · ' : ''}
                        {v.dominio_patente && `Dominio ${v.dominio_patente}`}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="detail-section">
            <h3>
              <PawPrint size={18} aria-hidden="true" />
              Animales <span className="detail-count">{suma(detalle.animales)}</span>
            </h3>
            {detalle.animales.length === 0 ? (
              <p className="detail-empty">Sin animales registrados.</p>
            ) : (
              <ul className="detail-list">
                {detalle.animales.map((an, i) => (
                  <li key={an.id || i}>
                    <strong>
                      {an.cantidad} × {an.especie}
                    </strong>
                    <span>
                      {an.accion}
                      {an.origen ? ` · ${an.origen}` : ''}
                    </span>
                    {an.detalle_especie && <span>{an.detalle_especie}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <div className="modal-foot">
        {confirmando ? (
          <div className="confirm-strip fade-in" role="alert" style={{ flex: 1 }}>
            <span>¿Eliminar este registro y todos sus anexos? No se puede deshacer.</span>
            <button type="button" className="btn sm" onClick={() => setConfirmando(false)} disabled={eliminando} autoFocus>
              Cancelar
            </button>
            <button type="button" className="btn sm danger solid" onClick={eliminar} disabled={eliminando}>
              <Morph id={eliminando ? 'eliminando' : 'eliminar'} className="button-label">
                {eliminando ? 'Eliminando…' : 'Eliminar definitivamente'}
              </Morph>
            </button>
          </div>
        ) : (
          <>
            {onEliminar && (
              <button type="button" className="btn ghost danger spacer" onClick={() => setConfirmando(true)}>
                <Trash2 size={16} aria-hidden="true" />
                Eliminar
              </button>
            )}
            <button type="button" className="btn" onClick={onClose}>
              Cerrar
            </button>
            <button type="button" className="btn primary" onClick={() => onEditar(detalle)}>
              <Edit3 size={16} aria-hidden="true" />
              Editar registro
            </button>
          </>
        )}
      </div>
    </Modal>
  );
};
