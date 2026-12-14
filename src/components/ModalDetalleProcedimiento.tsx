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
  FileText,
  ExternalLink,
  Compass,
  ShieldAlert,
} from 'lucide-react';
import { EstadoHecho, etiquetaRegional, ProcedimientoDetalle } from '../types/domain';
import { ESTADO_BADGE_STYLES, formatFechaHoraAR, formatNumberAR } from '../utils/formatters';
import { ETIQUETAS_FRANJA } from '../utils/wizardHelpers';
import { Modal, Morph } from './Motion';

interface Props {
  detalle: ProcedimientoDetalle;
  esAdmin: boolean;
  onClose: () => void;
  onEditar: (detalle: ProcedimientoDetalle) => void;
  onCambiarEstado: (id: number, nuevoEstado: EstadoHecho) => void | Promise<void>;
  onEliminar?: (id: number) => void | Promise<void>;
  onVerEnMapa?: (lat: number, lng: number, id: number) => void;
}

const suma = (items: Array<{ cantidad: number }>) => items.reduce((acc, i) => acc + i.cantidad, 0);

export const ModalDetalleProcedimiento: React.FC<Props> = ({
  detalle,
  esAdmin,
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

  const tituloPrincipal =
    detalle.delito_nombre || detalle.tipificacion_nombre || 'Sin tipificación asignada';

  return (
    <Modal onClose={onClose} labelledBy="detalle-titulo" maxWidth={960}>
      <div className="modal-head">
        <div style={{ minWidth: 0 }}>
          <div className="tag-row" style={{ marginBottom: 8 }}>
            <span className={`tag ${esProcedimiento ? 'accent' : 'danger'}`}>
              {esProcedimiento ? <ShieldCheck size={14} aria-hidden="true" /> : <AlertTriangle size={14} aria-hidden="true" />}
              {esProcedimiento ? 'Procedimiento' : 'Hecho denunciado'}
            </span>
            <span className="tag">{detalle.tipo_procedimiento === 'INFRACCION' ? 'Infracción' : 'Causa'}</span>
            {detalle.es_procedimiento_denuncia && <span className="tag">Procedimiento-Denuncia</span>}
            {detalle.es_evasion_tributaria && <span className="tag info">Ley 26.735</span>}
            {detalle.resuelto && <span className="tag accent">Resuelto</span>}
          </div>
          <h2 id="detalle-titulo">{tituloPrincipal}</h2>
          <p>
            {detalle.nro_expediente_acta || `Registro N° ${detalle.id}`} · {formatFechaHoraAR(detalle.fecha_hora)} ·{' '}
            {detalle.dependencia_nombre || 'Dependencia sin especificar'}
            {detalle.modus_operandi_nombre ? ` · Modus: ${detalle.modus_operandi_nombre}` : ''}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {detalle.tiene_pdf && (
            <a
              href={`/api/procedimientos/${detalle.id}/pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn sm"
              title={detalle.pdf_nombre || 'Abrir PDF de denuncia'}
            >
              <FileText size={15} aria-hidden="true" />
              PDF denuncia
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}
          <button type="button" className="btn ghost icon" onClick={onClose} aria-label="Cerrar ficha">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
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
            <dt>Dirección / paraje</dt>
            <dd>{detalle.direccion_hecho || detalle.localidad_paraje || '—'}</dd>
          </div>
          {detalle.jurisdiccion_nombre && (
            <div>
              <dt>Jurisdicción / Regional</dt>
              <dd>
                {detalle.jurisdiccion_nombre}
                {detalle.unidad_regional ? ` · ${etiquetaRegional(detalle.unidad_regional)}` : ''}
              </dd>
            </div>
          )}
          {(detalle.lugar_hecho_nombre || detalle.detalle_lugar_nombre) && (
            <div>
              <dt>Lugar y detalle</dt>
              <dd>
                {[detalle.lugar_hecho_nombre, detalle.detalle_lugar_nombre].filter(Boolean).join(' · ')}
              </dd>
            </div>
          )}
          {detalle.franja_horaria && (
            <div>
              <dt>Franja horaria</dt>
              <dd>{ETIQUETAS_FRANJA[detalle.franja_horaria] || detalle.franja_horaria}</dd>
            </div>
          )}
          <div>
            <dt>Georreferencia</dt>
            <dd>
              {detalle.latitud !== null && detalle.longitud !== null ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  <span>
                    {detalle.latitud}, {detalle.longitud}
                  </span>
                  {onVerEnMapa && (
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => {
                        onVerEnMapa(detalle.latitud!, detalle.longitud!, detalle.id);
                        onClose();
                      }}
                    >
                      <MapPin size={14} aria-hidden="true" />
                      Ver en el mapa
                    </button>
                  )}
                  <a
                    href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${detalle.latitud},${detalle.longitud}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-link"
                  >
                    <Compass size={14} aria-hidden="true" />
                    Street View
                  </a>
                </div>
              ) : (
                'Sin coordenadas'
              )}
            </dd>
          </div>
          <div>
            <dt>Estado</dt>
            <dd className="detail-estado">
              <span className={badge.classes}>{badge.label}</span>
              {esAdmin && (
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
              )}
            </dd>
          </div>
          {detalle.resuelto && detalle.resuelto_por && detalle.resuelto_por.length > 0 && (
            <div>
              <dt>Resuelto por</dt>
              <dd>{detalle.resuelto_por.join(', ')}</dd>
            </div>
          )}
          {detalle.vehiculos_utilizados && detalle.vehiculos_utilizados.length > 0 && (
            <div>
              <dt>Vehículos utilizados</dt>
              <dd>
                {detalle.vehiculos_utilizados.join(', ')}
                {detalle.desc_vehiculos_utilizados ? ` — ${detalle.desc_vehiculos_utilizados}` : ''}
              </dd>
            </div>
          )}
          {detalle.armas_utilizadas && detalle.armas_utilizadas.length > 0 && (
            <div>
              <dt>Arma utilizada</dt>
              <dd>
                {detalle.armas_utilizadas.join(', ')}
                {detalle.detalle_arma ? ` — ${detalle.detalle_arma}` : ''}
              </dd>
            </div>
          )}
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
              <dt>Reseña / Observaciones</dt>
              <dd style={{ whiteSpace: 'pre-line' }}>{detalle.observaciones}</dd>
            </div>
          )}
        </dl>

        {/* ELEMENTOS SUSTRAÍDOS */}
        {(detalle.elementos_sustraidos?.length || 0) > 0 || detalle.detalle_elementos_sustraidos ? (
          <section className="detail-section">
            <h3>
              <ShieldAlert size={18} aria-hidden="true" />
              Elementos sustraídos{' '}
              <span className="detail-count">{detalle.elementos_sustraidos?.length || 0}</span>
            </h3>
            {detalle.elementos_sustraidos && detalle.elementos_sustraidos.length > 0 && (
              <div className="tag-row" style={{ marginBottom: 8 }}>
                {detalle.elementos_sustraidos.map((el, i) => (
                  <span key={`${el}-${i}`} className="tag">
                    {el}
                  </span>
                ))}
              </div>
            )}
            {detalle.detalle_elementos_sustraidos && (
              <p className="detail-empty" style={{ whiteSpace: 'pre-line', color: 'var(--text)' }}>
                {detalle.detalle_elementos_sustraidos}
              </p>
            )}
          </section>
        ) : null}

        {/* VÍCTIMAS, DENUNCIANTES Y CAUSANTES */}
        {((detalle.victimas?.length || 0) > 0 ||
          (detalle.denunciantes?.length || 0) > 0 ||
          (detalle.causantes?.length || 0) > 0) && (
          <div className="detail-columns">
            {detalle.victimas && detalle.victimas.length > 0 && (
              <section className="detail-section">
                <h3>
                  <Users size={18} aria-hidden="true" />
                  Víctimas <span className="detail-count">{detalle.victimas.length}</span>
                </h3>
                <ul className="detail-list">
                  {detalle.victimas.map((v, i) => (
                    <li key={v.id || i}>
                      <strong>{v.apellido_nombre || 'Sin nombre'}</strong>
                      <span>
                        {[v.dni && `DNI ${v.dni}`, v.edad && `${v.edad} años`, v.sexo && v.sexo !== 'NO_CONSTA' && v.sexo]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {v.direccion && <span>{v.direccion}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {detalle.denunciantes && detalle.denunciantes.length > 0 && (
              <section className="detail-section">
                <h3>
                  <Users size={18} aria-hidden="true" />
                  Denunciantes <span className="detail-count">{detalle.denunciantes.length}</span>
                </h3>
                <ul className="detail-list">
                  {detalle.denunciantes.map((d, i) => (
                    <li key={d.id || i}>
                      <strong>{d.apellido_nombre || 'Sin nombre'}</strong>
                      <span>
                        {[d.dni && `DNI ${d.dni}`, d.edad && `${d.edad} años`, d.sexo && d.sexo !== 'NO_CONSTA' && d.sexo]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {d.direccion && <span>{d.direccion}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {detalle.causantes && detalle.causantes.length > 0 && (
              <section className="detail-section">
                <h3>
                  <Users size={18} aria-hidden="true" />
                  Causantes <span className="detail-count">{detalle.causantes.length}</span>
                </h3>
                <ul className="detail-list">
                  {detalle.causantes.map((c, i) => (
                    <li key={c.id || i}>
                      <strong>
                        {c.apellido_nombre || 'Sin identificar'}
                        {c.alias ? ` (“${c.alias}”)` : ''}
                      </strong>
                      <span>
                        {c.situacion_procesal}
                        {c.dni ? ` · DNI ${c.dni}` : ''}
                        {c.edad ? ` · ${c.edad} años` : ''}
                      </span>
                      {c.direccion && <span>{c.direccion}</span>}
                      {c.descripcion && <span>{c.descripcion}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {/* SECUESTROS */}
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
          {detalle.detalle_elementos_secuestrados && (
            <p className="field-hint" style={{ marginTop: 8, whiteSpace: 'pre-line' }}>
              {detalle.detalle_elementos_secuestrados}
            </p>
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
                    {(a.id_allanamiento || a.fecha_allanamiento) && (
                      <span>
                        {[a.id_allanamiento && `ID ${a.id_allanamiento}`, a.fecha_allanamiento, a.hora_allanamiento]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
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
              Personas (Estadística) <span className="detail-count">{suma(detalle.personas)}</span>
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
            {esAdmin && onEliminar && (
              <button type="button" className="btn ghost danger spacer" onClick={() => setConfirmando(true)}>
                <Trash2 size={16} aria-hidden="true" />
                Eliminar
              </button>
            )}
            <button type="button" className="btn" onClick={onClose}>
              Cerrar
            </button>
            {esAdmin && (
              <button type="button" className="btn primary" onClick={() => onEditar(detalle)}>
                <Edit3 size={16} aria-hidden="true" />
                Editar registro
              </button>
            )}
          </>
        )}
      </div>
    </Modal>
  );
};
