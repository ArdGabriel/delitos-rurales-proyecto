import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Eye,
  Edit3,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  PlusCircle,
  RotateCcw,
  FileSearch,
  FileText,
  Trash2,
} from 'lucide-react';
import {
  CatalogosPayload,
  etiquetaRegional,
  ProcedimientoResumen,
  UNIDADES_REGIONALES_TUCUMAN,
} from '../types/domain';
import { api } from '../services/api';
import { ESTADO_BADGE_STYLES, formatFechaHoraAR } from '../utils/formatters';
import { DelitoIconSvg } from '../utils/delitoIcons';

// Solo los anexos cargados, para que la columna no empuje Estado y Acciones fuera de la vista.
const anexosTexto = (r: ProcedimientoResumen) =>
  [
    [r.total_secuestros, 'secuestro', 'secuestros'],
    [r.total_personas, 'persona', 'personas'],
    [r.total_vehiculos, 'vehículo', 'vehículos'],
  ]
    .filter(([n]) => Number(n) > 0)
    .map(([n, uno, varios]) => `${n} ${Number(n) === 1 ? uno : varios}`)
    .join(' · ');

interface Props {
  catalogos: CatalogosPayload;
  esAdmin: boolean;
  refreshTrigger: number;
  onAbrirDetalle: (id: number) => void;
  onEditarRegistro: (id: number) => void;
  onVerEnMapa: (lat: number, lng: number, id: number) => void;
  onIrNuevoProcedimiento: () => void;
}

export const LibroRegistroOperativo: React.FC<Props> = ({
  catalogos,
  esAdmin,
  refreshTrigger,
  onAbrirDetalle,
  onEditarRegistro,
  onVerEnMapa,
  onIrNuevoProcedimiento,
}) => {
  const [busqueda, setBusqueda] = useState('');
  const [claseFiltro, setClaseFiltro] = useState('');
  const [unidadRegional, setUnidadRegional] = useState('');
  const [jurisdiccionId, setJurisdiccionId] = useState('');
  const [dependenciaId, setDependenciaId] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('');
  const [operadorFiltro, setOperadorFiltro] = useState('');
  const [registros, setRegistros] = useState<ProcedimientoResumen[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmBorrarId, setConfirmBorrarId] = useState<number | null>(null);
  const [borrandoId, setBorrandoId] = useState<number | null>(null);

  const eliminarRegistro = async (id: number) => {
    setBorrandoId(id);
    setError(null);
    try {
      await api.eliminarProcedimiento(id);
      setConfirmBorrarId(null);
      await cargarListado();
    } catch (err: any) {
      setError(err?.message || 'No se pudo eliminar el registro.');
    } finally {
      setBorrandoId(null);
    }
  };

  const cargarListado = async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await api.listarProcedimientos({
        q: busqueda || undefined,
        clase_registro: claseFiltro || undefined,
        unidad_regional: unidadRegional || undefined,
        jurisdiccion_id: jurisdiccionId || undefined,
        dependencia_id: dependenciaId || undefined,
        estado_hecho: estadoFiltro || undefined,
      });
      setRegistros(data);
    } catch (err: any) {
      setError(err?.message || 'No se pudo consultar el libro.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(cargarListado, 180);
    return () => clearTimeout(t);
  }, [busqueda, claseFiltro, unidadRegional, jurisdiccionId, dependenciaId, estadoFiltro, refreshTrigger]);

  const jurisdiccionesFiltradas = useMemo(
    () =>
      catalogos.jurisdicciones.filter(
        (j) => !unidadRegional || j.unidad_regional === unidadRegional
      ),
    [catalogos.jurisdicciones, unidadRegional]
  );

  const operadoresDisponibles = useMemo(() => {
    if (!registros) return [];
    const s = new Set<string>();
    for (const r of registros) {
      if (r.usuario_carga) s.add(r.usuario_carga);
    }
    if (operadorFiltro) s.add(operadorFiltro);
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'es'));
  }, [registros, operadorFiltro]);

  const registrosMostrados = useMemo(() => {
    if (!registros) return null;
    if (!operadorFiltro) return registros;
    return registros.filter((r) => r.usuario_carga === operadorFiltro);
  }, [registros, operadorFiltro]);

  const hayFiltros = Boolean(
    busqueda || claseFiltro || unidadRegional || jurisdiccionId || dependenciaId || estadoFiltro || operadorFiltro
  );
  const limpiar = () => {
    setBusqueda('');
    setClaseFiltro('');
    setUnidadRegional('');
    setJurisdiccionId('');
    setDependenciaId('');
    setEstadoFiltro('');
    setOperadorFiltro('');
  };

  return (
    <div className="page-stack">
      <div className="page-title">
        <div>
          <h1>{esAdmin ? 'Libro operativo y supervisión' : 'Libro operativo'}</h1>
          <p>
            {esAdmin
              ? 'Supervisión general de cargas de operadores, control de estados, edición y auditoría de expedientes.'
              : 'Consulta de procedimientos y hechos registrados con su expediente, ubicación y estado.'}
          </p>
        </div>
        <div className="actions">
          <button type="button" className="btn primary" onClick={onIrNuevoProcedimiento}>
            <PlusCircle size={18} aria-hidden="true" />
            Registrar hecho / procedimiento
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="libro-filtros">
          <label className="field">
            <span className="field-label">Buscar</span>
            <span className="input-icon">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                placeholder="Acta, paraje, ley u operador"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </span>
          </label>
          <label className="field">
            <span className="field-label">Clase</span>
            <select value={claseFiltro} onChange={(e) => setClaseFiltro(e.target.value)}>
              <option value="">Todas</option>
              <option value="PROCEDIMIENTO">Procedimientos</option>
              <option value="HECHO_DENUNCIADO">Hechos denunciados</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">Regional</span>
            <select
              value={unidadRegional}
              onChange={(e) => {
                setUnidadRegional(e.target.value);
                setJurisdiccionId('');
              }}
            >
              <option value="">Todas las Regionales</option>
              {UNIDADES_REGIONALES_TUCUMAN.map((u) => (
                <option key={u.codigo} value={u.codigo}>
                  {u.etiqueta}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Comisaría</span>
            <select value={jurisdiccionId} onChange={(e) => setJurisdiccionId(e.target.value)}>
              <option value="">Todas las comisarías</option>
              {unidadRegional
                ? jurisdiccionesFiltradas.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.nombre}
                    </option>
                  ))
                : UNIDADES_REGIONALES_TUCUMAN.map((u) => {
                    const grupo = catalogos.jurisdicciones.filter((j) => j.unidad_regional === u.codigo);
                    if (grupo.length === 0) return null;
                    return (
                      <optgroup key={u.codigo} label={u.etiqueta}>
                        {grupo.map((j) => (
                          <option key={j.id} value={j.id}>
                            {j.nombre}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Dependencia</span>
            <select value={dependenciaId} onChange={(e) => setDependenciaId(e.target.value)}>
              <option value="">Todas</option>
              {catalogos.dependencias.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Estado</span>
            <select value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value)}>
              <option value="">Todos</option>
              <option value="ACTIVO">Activo</option>
              <option value="EN_INVESTIGACION">En investigación</option>
              <option value="ESCLARECIDO">Esclarecido</option>
              <option value="ARCHIVADO">Archivado</option>
            </select>
          </label>
          {esAdmin && (
            <label className="field">
              <span className="field-label">Operador de carga</span>
              <select value={operadorFiltro} onChange={(e) => setOperadorFiltro(e.target.value)}>
                <option value="">Todos los operadores</option>
                {operadoresDisponibles.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="btn" onClick={limpiar} disabled={!hayFiltros}>
            <RotateCcw size={16} aria-hidden="true" />
            Limpiar
          </button>
        </div>
      </div>

      {error && (
        <div className="error-box" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
          <button type="button" className="btn sm" onClick={cargarListado}>
            Reintentar
          </button>
        </div>
      )}

      {registrosMostrados === null ? (
        !error && (
          <div className="skeleton-rows" aria-busy="true" aria-label="Cargando registros">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className="skeleton skeleton-row" />
            ))}
          </div>
        )
      ) : registrosMostrados.length === 0 ? (
        <div className="empty-state">
          <FileSearch size={28} aria-hidden="true" />
          <strong>{hayFiltros ? 'Ningún registro coincide con la búsqueda' : 'Todavía no hay registros'}</strong>
          <span>{hayFiltros ? 'Probá con otros filtros o limpialos.' : 'Cargá el primer procedimiento para empezar el libro.'}</span>
          {hayFiltros ? (
            <button type="button" className="btn sm" onClick={limpiar}>
              Limpiar filtros
            </button>
          ) : (
            <button type="button" className="btn primary sm" onClick={onIrNuevoProcedimiento}>
              Cargar procedimiento
            </button>
          )}
        </div>
      ) : (
        <div className="panel flush">
          <div className="panel-heading">
            <h2>Registros</h2>
            <span className="libro-count" aria-live="polite">
              {cargando
                ? 'Actualizando…'
                : `${registrosMostrados.length} ${registrosMostrados.length === 1 ? 'registro' : 'registros'}`}
            </span>
          </div>
          <div className="table-wrap libro-tabla">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fecha y expediente</th>
                  <th>Clase</th>
                  <th>Tipificación y lugar</th>
                  <th>Dependencia</th>
                  <th>Anexos</th>
                  <th>Estado</th>
                  <th className="num">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {registrosMostrados.map((r, idx) => {
                  const est = ESTADO_BADGE_STYLES[r.estado_hecho];
                  const esProcedimiento = r.clase_registro === 'PROCEDIMIENTO';
                  return (
                    <tr key={r.id} className="row-in" style={{ '--i': idx } as React.CSSProperties}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <time className="cell-strong">{formatFechaHoraAR(r.fecha_hora)}</time>
                        <span className="cell-secondary">{r.nro_expediente_acta || `Registro N° ${r.id}`}</span>
                      </td>
                      <td>
                        <div className="tag-row" style={{ flexWrap: 'nowrap' }}>
                          <span className={`tag ${esProcedimiento ? 'accent' : 'danger'}`}>
                            {esProcedimiento ? (
                              <ShieldCheck size={14} aria-hidden="true" />
                            ) : (
                              <AlertTriangle size={14} aria-hidden="true" />
                            )}
                            {esProcedimiento ? 'Procedimiento' : 'Hecho'}
                          </span>
                          {r.es_evasion_tributaria && <span className="tag info">26.735</span>}
                        </div>
                        <span className="cell-secondary">{r.tipo_procedimiento === 'INFRACCION' ? 'Infracción' : 'Causa'}</span>
                      </td>
                      <td className="libro-celda-texto">
                        <div className="attr-delito-cell">
                          <DelitoIconSvg
                            delitoNombre={r.delito_nombre}
                            tipificacionNombre={r.tipificacion_nombre}
                            modusNombre={r.modus_operandi_nombre}
                            colorPin={r.color_pin}
                            claseRegistro={r.clase_registro}
                            size={24}
                          />
                          <div>
                            <span className="cell-strong">{r.delito_nombre || r.tipificacion_nombre || '—'}</span>
                            <span className="cell-secondary">
                              {r.direccion_hecho || r.localidad_paraje || '—'}
                              {r.jurisdiccion_nombre ? ` · ${r.jurisdiccion_nombre}` : ''}
                              {r.unidad_regional ? ` (${etiquetaRegional(r.unidad_regional)})` : ''}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="libro-celda-texto">
                        <span className="cell-strong">{r.dependencia_nombre || '—'}</span>
                        {esAdmin && r.usuario_carga && (
                          <span className="cell-secondary" title="Usuario que registró el hecho">
                            Cargó: {r.usuario_carga}
                          </span>
                        )}
                      </td>
                      <td style={{ minWidth: 120 }}>
                        <span className="cell-secondary" style={{ marginTop: 0 }}>
                          {anexosTexto(r) || '—'}
                        </span>
                      </td>
                      <td>
                        <span className={est.classes}>{est.label}</span>
                      </td>
                      <td className="num">
                        <div className="row-actions">
                          {r.tiene_pdf && (
                            <a
                              href={`/api/procedimientos/${r.id}/pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn icon"
                              aria-label="Abrir PDF de denuncia"
                              title={r.pdf_nombre || 'Abrir PDF de denuncia'}
                            >
                              <FileText size={16} aria-hidden="true" />
                            </a>
                          )}
                          {r.latitud !== null && r.longitud !== null && (
                            <button
                              type="button"
                              className="btn icon"
                              onClick={() => onVerEnMapa(r.latitud!, r.longitud!, r.id)}
                              aria-label="Ver en el mapa"
                              title="Ver en el mapa"
                            >
                              <MapPin size={16} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn icon"
                            onClick={() => onAbrirDetalle(r.id)}
                            aria-label="Ver ficha"
                            title="Ver ficha"
                          >
                            <Eye size={16} aria-hidden="true" />
                          </button>
                          {esAdmin && (
                            <button
                              type="button"
                              className="btn icon"
                              onClick={() => onEditarRegistro(r.id)}
                              aria-label="Editar registro"
                              title="Editar registro"
                            >
                              <Edit3 size={16} aria-hidden="true" />
                            </button>
                          )}
                          {esAdmin &&
                            (confirmBorrarId === r.id ? (
                              <span className="attr-confirm-inline">
                                <button
                                  type="button"
                                  className="btn sm danger solid"
                                  disabled={borrandoId === r.id}
                                  onClick={() => eliminarRegistro(r.id)}
                                >
                                  {borrandoId === r.id ? '…' : 'Borrar'}
                                </button>
                                <button
                                  type="button"
                                  className="btn sm ghost"
                                  disabled={borrandoId === r.id}
                                  onClick={() => setConfirmBorrarId(null)}
                                >
                                  No
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="btn icon danger"
                                onClick={() => setConfirmBorrarId(r.id)}
                                aria-label="Borrar hecho"
                                title="Borrar hecho"
                              >
                                <Trash2 size={16} aria-hidden="true" />
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
