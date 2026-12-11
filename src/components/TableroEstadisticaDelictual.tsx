import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileDown,
  Filter,
  GitCompare,
  Layers,
  MapPin,
  Package,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  BloqueEstadisticaDelictual,
  CatalogosPayload,
  DelitoAgrupadoEstadistico,
  EstadisticaDelictualResponse,
  etiquetaRegional,
  ItemEstadistico,
  MatrizMensualResponse,
  UNIDADES_REGIONALES_TUCUMAN,
} from '../types/domain';
import { api } from '../services/api';
import { DelitoIconSvg } from '../utils/delitoIcons';
import { formatFechaHoraAR, formatNumberAR } from '../utils/formatters';
import { CountUp } from './Motion';

export type ModoVisualEstadistica = 'AMBOS' | 'SOLO_CUADROS' | 'SOLO_GRAFICOS';
export type EscalaComparacion = 'MESES' | 'SEMANAS' | 'ANIOS' | 'LIBRE';

export interface FiltrosInicialesEstadistica {
  fechaDesde?: string;
  fechaHasta?: string;
  dependenciaId?: string;
  unidadRegional?: string;
  jurisdiccionIds?: string;
  delitoId?: string;
  claseRegistro?: string;
  etiquetaZona?: string;
}

interface Props {
  catalogos: CatalogosPayload;
  refreshTrigger?: number;
  filtrosIniciales?: FiltrosInicialesEstadistica;
}

type ClaveSeccion =
  | 'DELITOS'
  | 'REGIONALES'
  | 'FRANJA'
  | 'LUGAR'
  | 'ARMA'
  | 'VEHICULO'
  | 'SUSTRAIDOS'
  | 'MENCIONADOS_EST'
  | 'MENCIONADOS_LISTA'
  | 'MATRIZ_SECUESTROS';

const SECCIONES_CONFIG: Array<{ key: ClaveSeccion; label: string }> = [
  { key: 'DELITOS', label: 'Delito y Modus Operandi' },
  { key: 'REGIONALES', label: 'Unidades Regionales' },
  { key: 'FRANJA', label: 'Franja Horaria' },
  { key: 'LUGAR', label: 'Lugar del Hecho' },
  { key: 'ARMA', label: 'Arma Utilizada' },
  { key: 'VEHICULO', label: 'Vehículo Utilizado' },
  { key: 'SUSTRAIDOS', label: 'Elementos Sustraídos' },
  { key: 'MENCIONADOS_EST', label: 'Estadística de Mencionados' },
  { key: 'MENCIONADOS_LISTA', label: 'Listado de Mencionados' },
  { key: 'MATRIZ_SECUESTROS', label: 'Secuestros Operativos' },
];

interface FilaComparada {
  etiqueta: string;
  cantA: number;
  pctA: number;
  cantB: number;
  pctB: number;
  dif: number;
  varPct: number | null;
  color?: string;
  modus?: ItemEstadistico[];
}

function escaparHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rangoMes(ym: string): { desde: string; hasta: string; etiqueta: string } {
  if (!/^\d{4}-\d{2}$/.test(ym)) return { desde: '', hasta: '', etiqueta: 'Sin mes' };
  const [y, m] = ym.split('-').map(Number);
  const ultimoDia = new Date(y, m, 0).getDate();
  const nombres = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];
  return {
    desde: `${ym}-01`,
    hasta: `${ym}-${String(ultimoDia).padStart(2, '0')}`,
    etiqueta: `${nombres[(m - 1) % 12]} ${y}`,
  };
}

function rangoSemanaISO(isoWeek: string): { desde: string; hasta: string; etiqueta: string } {
  const match = /^(\d{4})-W(\d{2})$/.exec(isoWeek);
  if (!match) return { desde: '', hasta: '', etiqueta: isoWeek || 'Semana' };
  const year = Number(match[1]);
  const week = Number(match[2]);
  const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7));
  const dow = simple.getUTCDay();
  const monday = new Date(simple);
  if (dow <= 4) monday.setUTCDate(simple.getUTCDate() - (dow === 0 ? 6 : dow - 1));
  else monday.setUTCDate(simple.getUTCDate() + (8 - dow));
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return {
    desde: fmt(monday),
    hasta: fmt(sunday),
    etiqueta: `Sem. ${week}/${year} (${fmt(monday).slice(5)} al ${fmt(sunday).slice(5)})`,
  };
}

function semanaIsoActualYPrevia(): { actual: string; previa: string } {
  const hoy = new Date();
  const calc = (d: Date) => {
    const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  };
  const prevDate = new Date(hoy);
  prevDate.setDate(hoy.getDate() - 7);
  return { actual: calc(hoy), previa: calc(prevDate) };
}

function combinarSeriesComparativas(
  serieA: Array<ItemEstadistico & { modus?: ItemEstadistico[] }>,
  serieB: ItemEstadistico[] | undefined
): FilaComparada[] {
  const mapB = new Map<string, ItemEstadistico>();
  for (const b of serieB || []) mapB.set(b.etiqueta, b);

  const vistos = new Set<string>();
  const resultado: FilaComparada[] = [];

  for (const a of serieA) {
    vistos.add(a.etiqueta);
    const b = mapB.get(a.etiqueta);
    const cantA = a.cantidad;
    const cantB = b ? b.cantidad : 0;
    const dif = cantA - cantB;
    const varPct = cantB > 0 ? Math.round(((cantA - cantB) / cantB) * 100) : cantA > 0 ? 100 : 0;
    resultado.push({
      etiqueta: a.etiqueta,
      cantA,
      pctA: a.porcentaje,
      cantB,
      pctB: b ? b.porcentaje : 0,
      dif,
      varPct: cantB === 0 && cantA === 0 ? 0 : cantB === 0 ? null : varPct,
      color: a.color,
      modus: a.modus,
    });
  }

  for (const b of serieB || []) {
    if (vistos.has(b.etiqueta)) continue;
    resultado.push({
      etiqueta: b.etiqueta,
      cantA: 0,
      pctA: 0,
      cantB: b.cantidad,
      pctB: b.porcentaje,
      dif: -b.cantidad,
      varPct: -100,
      color: b.color,
    });
  }

  return resultado.sort((x, y) => y.cantA + y.cantB - (x.cantA + x.cantB));
}

// ============================================================================
// SUB-COMPONENTE DE CUADRO DINÁMICO INTERACTIVO (ORDENAMIENTO, DRILL-DOWN Y FILTRO)
// ============================================================================
interface PropsCuadroDinamico {
  titulo: string;
  subtitulo: string;
  icono: React.ReactNode;
  modoGlobal: ModoVisualEstadistica;
  serieA: Array<ItemEstadistico & { modus?: ItemEstadistico[] }>;
  serieB?: ItemEstadistico[];
  hayComparacion: boolean;
  etiquetaA: string;
  etiquetaB: string;
  colorDefault: string;
  esDelito?: boolean;
  valorFiltroActivo?: string;
  onSeleccionarFiltro?: (etiqueta: string) => void;
  onOcultar: () => void;
}

const CuadroDinamico: React.FC<PropsCuadroDinamico> = ({
  titulo,
  subtitulo,
  icono,
  modoGlobal,
  serieA,
  serieB,
  hayComparacion,
  etiquetaA,
  etiquetaB,
  colorDefault,
  esDelito,
  valorFiltroActivo,
  onSeleccionarFiltro,
  onOcultar,
}) => {
  const [modoLocal, setModoLocal] = useState<ModoVisualEstadistica | null>(null);
  const [ordenCampo, setOrdenCampo] = useState<'CANT' | 'NOMBRE' | 'DIF'>('CANT');
  const [ordenAsc, setOrdenAsc] = useState<boolean>(false);
  const [busquedaLocal, setBusquedaLocal] = useState<string>('');
  const [verTodos, setVerTodos] = useState<boolean>(false);
  const [expandidos, setExpandidos] = useState<Record<string, boolean>>({});

  const modoEfectivo = modoLocal || modoGlobal;
  const verCuadro = modoEfectivo === 'AMBOS' || modoEfectivo === 'SOLO_CUADROS';
  const verGrafico = modoEfectivo === 'AMBOS' || modoEfectivo === 'SOLO_GRAFICOS';

  const combinadaBase = useMemo(
    () => combinarSeriesComparativas(serieA, hayComparacion ? serieB : undefined),
    [serieA, serieB, hayComparacion]
  );

  const filasOrdenadas = useMemo(() => {
    const q = busquedaLocal.trim().toLowerCase();
    const filtradas = q
      ? combinadaBase.filter((r) => r.etiqueta.toLowerCase().includes(q))
      : [...combinadaBase];

    filtradas.sort((a, b) => {
      let cmp = 0;
      if (ordenCampo === 'NOMBRE') cmp = a.etiqueta.localeCompare(b.etiqueta, 'es');
      else if (ordenCampo === 'DIF') cmp = a.dif - b.dif;
      else cmp = a.cantA - b.cantA || a.cantB - b.cantB;
      return ordenAsc ? cmp : -cmp;
    });

    return filtradas;
  }, [combinadaBase, busquedaLocal, ordenCampo, ordenAsc]);

  const totalA = combinadaBase.reduce((acc, x) => acc + x.cantA, 0);
  const totalB = combinadaBase.reduce((acc, x) => acc + x.cantB, 0);
  const maxVal = Math.max(1, ...combinadaBase.map((x) => Math.max(x.cantA, x.cantB)));
  const filasVisibles = verTodos ? filasOrdenadas : filasOrdenadas.slice(0, 7);

  const cambiarOrden = (campo: 'CANT' | 'NOMBRE' | 'DIF') => {
    if (ordenCampo === campo) setOrdenAsc((v) => !v);
    else {
      setOrdenCampo(campo);
      setOrdenAsc(campo === 'NOMBRE');
    }
  };

  return (
    <section className={`dyn-card${modoEfectivo === 'AMBOS' ? ' span-all' : ''}`}>
      <div className="dyn-card-head">
        <div className="dyn-card-title">
          <span className="dyn-card-icon" aria-hidden="true">
            {icono}
          </span>
          <div style={{ minWidth: 0 }}>
            <h2>{titulo}</h2>
            <p>
              {subtitulo}
              {onSeleccionarFiltro ? ' · Clic en una fila para filtrar' : ''}
            </p>
          </div>
        </div>

        <div className="dyn-card-tools">
          {combinadaBase.length > 5 && (
            <input
              type="search"
              placeholder="Filtrar cuadro…"
              value={busquedaLocal}
              onChange={(e) => setBusquedaLocal(e.target.value)}
              style={{ height: 28, minHeight: 28, width: 135, fontSize: '0.74rem', padding: '0 8px' }}
            />
          )}

          <div className="dyn-mini-tabs" role="group" aria-label={`Vista de ${titulo}`}>
            <button
              type="button"
              aria-pressed={modoEfectivo === 'AMBOS'}
              onClick={() => setModoLocal('AMBOS')}
              title="Cuadro + Gráfico"
            >
              Ambos
            </button>
            <button
              type="button"
              aria-pressed={modoEfectivo === 'SOLO_CUADROS'}
              onClick={() => setModoLocal('SOLO_CUADROS')}
              title="Solo cuadro"
            >
              Cuadro
            </button>
            <button
              type="button"
              aria-pressed={modoEfectivo === 'SOLO_GRAFICOS'}
              onClick={() => setModoLocal('SOLO_GRAFICOS')}
              title="Solo gráfico"
            >
              Gráfico
            </button>
          </div>

          <span className="tag accent">{totalA}</span>

          <button
            type="button"
            className="btn ghost icon sm"
            onClick={onOcultar}
            title="Ocultar este cuadro"
            aria-label={`Ocultar ${titulo}`}
            style={{ width: 28, height: 28, minHeight: 28 }}
          >
            <EyeOff size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {combinadaBase.length === 0 || (totalA === 0 && totalB === 0) ? (
        <p className="field-hint" style={{ margin: 0 }}>
          Sin registros cargados para este indicador con los filtros actuales.
        </p>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              verCuadro && verGrafico
                ? 'repeat(auto-fit, minmax(min(100%, 330px), 1fr))'
                : 'minmax(0, 1fr)',
            gap: 18,
            alignItems: 'start',
            minWidth: 0,
          }}
        >
          {/* CUADRO DINÁMICO INTERACTIVO */}
          {verCuadro && (
            <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
              <div className="dyn-table-box">
                <table className="dyn-table">
                  <thead>
                    <tr>
                      <th style={{ width: hayComparacion ? '46%' : '58%' }}>
                        <button
                          type="button"
                          className="dyn-th-btn"
                          onClick={() => cambiarOrden('NOMBRE')}
                        >
                          <span>Categoría</span>
                          <ArrowUpDown size={11} />
                        </button>
                      </th>
                      <th style={{ width: hayComparacion ? '18%' : '18%', textAlign: 'right' }}>
                        <button
                          type="button"
                          className="dyn-th-btn"
                          style={{ marginLeft: 'auto' }}
                          onClick={() => cambiarOrden('CANT')}
                        >
                          <span>{hayComparacion ? 'Per. A' : 'Cant.'}</span>
                          <ArrowUpDown size={11} />
                        </button>
                      </th>
                      {hayComparacion ? (
                        <>
                          <th style={{ width: '16%', textAlign: 'right' }}>Per. B</th>
                          <th style={{ width: '20%', textAlign: 'right' }}>
                            <button
                              type="button"
                              className="dyn-th-btn"
                              style={{ marginLeft: 'auto' }}
                              onClick={() => cambiarOrden('DIF')}
                            >
                              <span>Var.</span>
                              <ArrowUpDown size={11} />
                            </button>
                          </th>
                        </>
                      ) : (
                        <th style={{ width: '24%', textAlign: 'right' }}>Participación</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {filasVisibles.map((row, idx) => {
                      const seleccionada = valorFiltroActivo === row.etiqueta;
                      const tieneModus = Boolean(row.modus && row.modus.length > 0);
                      const abierto = Boolean(expandidos[row.etiqueta]);
                      const barColor = row.color || colorDefault;

                      return (
                        <React.Fragment key={row.etiqueta}>
                          <tr
                            className={`dyn-row${onSeleccionarFiltro ? ' clickable' : ''}${
                              seleccionada ? ' selected' : ''
                            }`}
                            onClick={() => onSeleccionarFiltro?.(row.etiqueta)}
                            title={
                              onSeleccionarFiltro
                                ? `Clic para filtrar por "${row.etiqueta}"`
                                : row.etiqueta
                            }
                          >
                            <td>
                              <div className="dyn-cat-cell">
                                {tieneModus ? (
                                  <button
                                    type="button"
                                    className="btn ghost icon sm"
                                    style={{ width: 22, height: 22, minHeight: 22, padding: 0 }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandidos((p) => ({
                                        ...p,
                                        [row.etiqueta]: !p[row.etiqueta],
                                      }));
                                    }}
                                    title="Desglosar Modus Operandi"
                                  >
                                    {abierto ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                  </button>
                                ) : (
                                  <span className={`dyn-rank${idx < 3 ? ' top' : ''}`}>
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                )}
                                {esDelito && (
                                  <DelitoIconSvg
                                    delitoNombre={row.etiqueta}
                                    colorPin={row.color}
                                    size={17}
                                  />
                                )}
                                <span className="dyn-cat-text" title={row.etiqueta}>
                                  {row.etiqueta}
                                </span>
                              </div>
                            </td>
                            <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                              <strong>{row.cantA}</strong>
                            </td>
                            {hayComparacion ? (
                              <>
                                <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                                  {row.cantB}
                                </td>
                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                  <span
                                    className={`tag ${
                                      row.dif > 0 ? 'danger' : row.dif < 0 ? 'accent' : ''
                                    }`}
                                  >
                                    {row.dif > 0 ? `+${row.dif}` : row.dif}
                                  </span>
                                </td>
                              </>
                            ) : (
                              <td style={{ textAlign: 'right' }}>
                                <div className="dyn-share-wrap">
                                  <span style={{ fontWeight: 700, fontSize: '0.76rem', fontVariantNumeric: 'tabular-nums' }}>
                                    {row.pctA}%
                                  </span>
                                  <div className="dyn-share-bar">
                                    <div
                                      className="dyn-share-fill"
                                      style={{
                                        width: `${Math.min(100, Math.max(4, row.pctA))}%`,
                                        background: barColor,
                                      }}
                                    />
                                  </div>
                                </div>
                              </td>
                            )}
                          </tr>

                          {/* SUB-FILAS DESPLEGABLES DE MODUS OPERANDI */}
                          {tieneModus &&
                            abierto &&
                            row.modus!.map((m) => (
                              <tr key={`${row.etiqueta}::${m.etiqueta}`} className="dyn-subrow">
                                <td>↳ {m.etiqueta}</td>
                                <td style={{ textAlign: 'right', fontWeight: 700 }}>{m.cantidad}</td>
                                <td
                                  colSpan={hayComparacion ? 2 : 1}
                                  style={{ textAlign: 'right' }}
                                >
                                  {m.porcentaje}% del delito
                                </td>
                              </tr>
                            ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: 'var(--surface-2)', fontWeight: 800 }}>
                      <td style={{ padding: '8px 10px' }}>TOTAL</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>{totalA}</td>
                      {hayComparacion ? (
                        <>
                          <td style={{ padding: '8px 10px', textAlign: 'right' }}>{totalB}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                            {totalA - totalB > 0 ? `+${totalA - totalB}` : totalA - totalB}
                          </td>
                        </>
                      ) : (
                        <td style={{ padding: '8px 10px', textAlign: 'right' }}>100%</td>
                      )}
                    </tr>
                  </tfoot>
                </table>
              </div>

              {filasOrdenadas.length > 7 && (
                <button
                  type="button"
                  className="btn ghost sm"
                  style={{ justifySelf: 'start' }}
                  onClick={() => setVerTodos((v) => !v)}
                >
                  {verTodos ? 'Mostrar Top 7' : `Ver las ${filasOrdenadas.length} categorías`}
                </button>
              )}
            </div>
          )}

          {/* GRÁFICO EN BARRAS DINÁMICO (CLICKEABLE PARA FILTRAR) */}
          {verGrafico && (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 10, minWidth: 0 }}>
              {hayComparacion && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: '0.74rem', fontWeight: 700 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: colorDefault }} />
                    {etiquetaA}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: '#64748B' }} />
                    {etiquetaB}
                  </span>
                </div>
              )}

              {filasVisibles.map((row) => {
                const wA = row.cantA === 0 ? 2 : Math.max(5, Math.round((row.cantA / maxVal) * 100));
                const wB = row.cantB === 0 ? 2 : Math.max(5, Math.round((row.cantB / maxVal) * 100));
                const barColor = row.color || colorDefault;
                const seleccionada = valorFiltroActivo === row.etiqueta;

                return (
                  <div
                    key={row.etiqueta}
                    className={`an-bar-item${onSeleccionarFiltro ? ' dyn-bar-clickable' : ''}${
                      seleccionada ? ' selected' : ''
                    }`}
                    onClick={() => onSeleccionarFiltro?.(row.etiqueta)}
                    title={row.etiqueta}
                  >
                    <div className="an-bar-top">
                      <span className="an-bar-name">
                        {esDelito && (
                          <DelitoIconSvg delitoNombre={row.etiqueta} colorPin={row.color} size={16} />
                        )}
                        <span>{row.etiqueta}</span>
                      </span>
                      <span className="an-bar-stat">
                        <strong>{row.cantA}</strong>
                        {hayComparacion ? (
                          <small> vs {row.cantB}</small>
                        ) : (
                          <small> ({row.pctA}%)</small>
                        )}
                      </span>
                    </div>
                    <div className="an-bar-track">
                      <div className="an-bar-fill" style={{ width: `${wA}%`, background: barColor }} />
                    </div>
                    {hayComparacion && (
                      <div className="an-bar-track" style={{ height: 6, opacity: 0.85 }}>
                        <div className="an-bar-fill" style={{ width: `${wB}%`, background: '#64748B' }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

// ============================================================================
// TABLERO PRINCIPAL DE ESTADÍSTICA DELICTUAL, COMPARADOR E INFORME PDF MODERNO
// ============================================================================
export const TableroEstadisticaDelictual: React.FC<Props> = ({
  catalogos,
  refreshTrigger = 0,
  filtrosIniciales,
}) => {
  const hoy = new Date();
  const mesActualStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
  const mesPrevDate = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const mesPrevStr = `${mesPrevDate.getFullYear()}-${String(mesPrevDate.getMonth() + 1).padStart(2, '0')}`;
  const semInit = useMemo(() => semanaIsoActualYPrevia(), []);

  // Modo visual global y secciones
  const [modoVisual, setModoVisual] = useState<ModoVisualEstadistica>('AMBOS');
  const [mostrarConfigSecciones, setMostrarConfigSecciones] = useState(false);
  const [mostrarConfigPdf, setMostrarConfigPdf] = useState(false);
  const [seccionesVisibles, setSeccionesVisibles] = useState<Record<ClaveSeccion, boolean>>({
    DELITOS: true,
    REGIONALES: true,
    FRANJA: true,
    LUGAR: true,
    ARMA: true,
    VEHICULO: true,
    SUSTRAIDOS: true,
    MENCIONADOS_EST: true,
    MENCIONADOS_LISTA: true,
    MATRIZ_SECUESTROS: true,
  });

  // Filtros estructurales
  const [dependenciaId, setDependenciaId] = useState<string>(filtrosIniciales?.dependenciaId || '');
  const [unidadRegional, setUnidadRegional] = useState<string>(filtrosIniciales?.unidadRegional || '');
  const [jurisdiccionId, setJurisdiccionId] = useState<string>('');
  const [jurisdiccionIdsMapa, setJurisdiccionIdsMapa] = useState<string>(
    filtrosIniciales?.jurisdiccionIds || ''
  );
  const [delitoId, setDelitoId] = useState<string>(filtrosIniciales?.delitoId || '');
  const [claseRegistro, setClaseRegistro] = useState<string>(filtrosIniciales?.claseRegistro || '');

  // Filtros cruzados dinámicos (al hacer clic sobre filas/barras de cualquier cuadro)
  const [cruzadoDelito, setCruzadoDelito] = useState<string>('');
  const [cruzadoRegional, setCruzadoRegional] = useState<string>('');
  const [cruzadoFranja, setCruzadoFranja] = useState<string>('');
  const [cruzadoLugar, setCruzadoLugar] = useState<string>('');
  const [cruzadoArma, setCruzadoArma] = useState<string>('');
  const [cruzadoVehiculo, setCruzadoVehiculo] = useState<string>('');
  const [cruzadoSustraido, setCruzadoSustraido] = useState<string>('');

  // Filtro temporal simple vs Comparador de períodos
  const [modoComparar, setModoComparar] = useState<boolean>(false);
  const [escalaComp, setEscalaComp] = useState<EscalaComparacion>('MESES');
  const [fechaDesdeSimple, setFechaDesdeSimple] = useState<string>(filtrosIniciales?.fechaDesde || '');
  const [fechaHastaSimple, setFechaHastaSimple] = useState<string>(filtrosIniciales?.fechaHasta || '');

  const [mesA, setMesA] = useState<string>(mesActualStr);
  const [mesB, setMesB] = useState<string>(mesPrevStr);
  const [semanaA, setSemanaA] = useState<string>(semInit.actual);
  const [semanaB, setSemanaB] = useState<string>(semInit.previa);
  const [anioA, setAnioA] = useState<number>(hoy.getFullYear());
  const [anioB, setAnioB] = useState<number>(hoy.getFullYear() - 1);
  const [libreDesdeA, setLibreDesdeA] = useState<string>('');
  const [libreHastaA, setLibreHastaA] = useState<string>('');
  const [libreDesdeB, setLibreDesdeB] = useState<string>('');
  const [libreHastaB, setLibreHastaB] = useState<string>('');

  const [subTabMencionados, setSubTabMencionados] = useState<'SITUACION' | 'SEXO' | 'EDAD'>('SITUACION');
  const [busquedaMencionado, setBusquedaMencionado] = useState<string>('');

  // Personalización del Informe PDF
  const [tituloPdf, setTituloPdf] = useState(
    'Informe Ejecutivo de Situación Delictual y Estadística Operativa'
  );
  const [destinatarioPdf, setDestinatarioPdf] = useState(
    'Jefatura — Dirección General de Delitos Rurales y Ambientales (DGDRyA)'
  );
  const [conclusionesPdf, setConclusionesPdf] = useState('');

  // Sincronizar cuando llegan nuevos filtros desde el Mapa ("Analizar todo") o se limpia al entrar desde el menú
  useEffect(() => {
    setDependenciaId(filtrosIniciales?.dependenciaId || '');
    setUnidadRegional(filtrosIniciales?.unidadRegional || '');
    setJurisdiccionIdsMapa(filtrosIniciales?.jurisdiccionIds || '');
    setDelitoId(filtrosIniciales?.delitoId || '');
    setClaseRegistro(filtrosIniciales?.claseRegistro || '');
    setFechaDesdeSimple(filtrosIniciales?.fechaDesde || '');
    setFechaHastaSimple(filtrosIniciales?.fechaHasta || '');
  }, [
    filtrosIniciales?.dependenciaId,
    filtrosIniciales?.unidadRegional,
    filtrosIniciales?.jurisdiccionIds,
    filtrosIniciales?.delitoId,
    filtrosIniciales?.claseRegistro,
    filtrosIniciales?.fechaDesde,
    filtrosIniciales?.fechaHasta,
  ]);

  const [datos, setDatos] = useState<EstadisticaDelictualResponse | null>(null);
  const [matriz, setMatriz] = useState<MatrizMensualResponse | null>(null);
  const [cargando, setCargando] = useState<boolean>(false);

  const rangosEfectivos = useMemo(() => {
    if (!modoComparar) {
      const etiq =
        fechaDesdeSimple || fechaHastaSimple
          ? `${fechaDesdeSimple || 'Inicio'} al ${fechaHastaSimple || 'Hoy'}`
          : 'Histórico total cargado';
      return {
        desdeA: fechaDesdeSimple || undefined,
        hastaA: fechaHastaSimple || undefined,
        etiquetaA: etiq,
        desdeB: undefined,
        hastaB: undefined,
        etiquetaB: '',
      };
    }

    if (escalaComp === 'MESES') {
      const rA = rangoMes(mesA);
      const rB = rangoMes(mesB);
      return { desdeA: rA.desde, hastaA: rA.hasta, etiquetaA: rA.etiqueta, desdeB: rB.desde, hastaB: rB.hasta, etiquetaB: rB.etiqueta };
    }
    if (escalaComp === 'SEMANAS') {
      const rA = rangoSemanaISO(semanaA);
      const rB = rangoSemanaISO(semanaB);
      return { desdeA: rA.desde, hastaA: rA.hasta, etiquetaA: rA.etiqueta, desdeB: rB.desde, hastaB: rB.hasta, etiquetaB: rB.etiqueta };
    }
    if (escalaComp === 'ANIOS') {
      return {
        desdeA: `${anioA}-01-01`,
        hastaA: `${anioA}-12-31`,
        etiquetaA: `Año ${anioA}`,
        desdeB: `${anioB}-01-01`,
        hastaB: `${anioB}-12-31`,
        etiquetaB: `Año ${anioB}`,
      };
    }
    return {
      desdeA: libreDesdeA || undefined,
      hastaA: libreHastaA || undefined,
      etiquetaA: `${libreDesdeA || 'Inicio'} al ${libreHastaA || 'Fin'}`,
      desdeB: libreDesdeB || undefined,
      hastaB: libreHastaB || undefined,
      etiquetaB: `${libreDesdeB || 'Inicio'} al ${libreHastaB || 'Fin'}`,
    };
  }, [
    modoComparar, escalaComp, fechaDesdeSimple, fechaHastaSimple,
    mesA, mesB, semanaA, semanaB, anioA, anioB,
    libreDesdeA, libreHastaA, libreDesdeB, libreHastaB,
  ]);

  const jurEfectiva = jurisdiccionId || jurisdiccionIdsMapa || undefined;

  useEffect(() => {
    let cancelado = false;
    setCargando(true);

    Promise.all([
      api.obtenerEstadisticaDelictual({
        fecha_desde: rangosEfectivos.desdeA,
        fecha_hasta: rangosEfectivos.hastaA,
        comp_desde: rangosEfectivos.desdeB,
        comp_hasta: rangosEfectivos.hastaB,
        dependencia_id: dependenciaId || undefined,
        delito_id: delitoId || undefined,
        clase_registro: claseRegistro || undefined,
        unidad_regional: unidadRegional || undefined,
        jurisdiccion_ids: jurEfectiva,
        regional_label: cruzadoRegional || undefined,
        delito_label: cruzadoDelito || undefined,
        franja_label: cruzadoFranja || undefined,
        lugar_label: cruzadoLugar || undefined,
        arma_label: cruzadoArma || undefined,
        vehiculo_label: cruzadoVehiculo || undefined,
        sustraido_label: cruzadoSustraido || undefined,
      }),
      api.obtenerMatrizMensual({
        modo: 'CALENDARIO',
        anio: modoComparar && escalaComp === 'ANIOS' ? anioA : hoy.getFullYear(),
        dependencia_id: dependenciaId || undefined,
        incluir_sin_movimiento: false,
      }),
    ])
      .then(([resDel, resMat]) => {
        if (!cancelado) {
          setDatos(resDel);
          setMatriz(resMat);
        }
      })
      .catch((err) => console.error('Error cargando estadística delictual:', err))
      .finally(() => {
        if (!cancelado) setCargando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [
    rangosEfectivos.desdeA, rangosEfectivos.hastaA,
    rangosEfectivos.desdeB, rangosEfectivos.hastaB,
    dependenciaId, unidadRegional, delitoId, claseRegistro, jurEfectiva,
    cruzadoRegional, cruzadoDelito, cruzadoFranja, cruzadoLugar, cruzadoArma, cruzadoVehiculo, cruzadoSustraido,
    refreshTrigger,
  ]);

  const toggleSeccion = (k: ClaveSeccion) => {
    setSeccionesVisibles((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const limpiarCruzados = () => {
    setCruzadoDelito('');
    setCruzadoRegional('');
    setCruzadoFranja('');
    setCruzadoLugar('');
    setCruzadoArma('');
    setCruzadoVehiculo('');
    setCruzadoSustraido('');
  };

  const limpiarTodo = () => {
    setDependenciaId('');
    setUnidadRegional('');
    setJurisdiccionId('');
    setJurisdiccionIdsMapa('');
    setDelitoId('');
    setClaseRegistro('');
    setFechaDesdeSimple('');
    setFechaHastaSimple('');
    setModoComparar(false);
    limpiarCruzados();
  };

  const chipsCruzados = [
    cruzadoRegional && { label: `Regional: ${cruzadoRegional}`, clear: () => setCruzadoRegional('') },
    cruzadoDelito && { label: `Delito: ${cruzadoDelito}`, clear: () => setCruzadoDelito('') },
    cruzadoFranja && { label: `Franja: ${cruzadoFranja}`, clear: () => setCruzadoFranja('') },
    cruzadoLugar && { label: `Lugar: ${cruzadoLugar}`, clear: () => setCruzadoLugar('') },
    cruzadoArma && { label: `Arma: ${cruzadoArma}`, clear: () => setCruzadoArma('') },
    cruzadoVehiculo && { label: `Vehículo: ${cruzadoVehiculo}`, clear: () => setCruzadoVehiculo('') },
    cruzadoSustraido && { label: `Sustraído: ${cruzadoSustraido}`, clear: () => setCruzadoSustraido('') },
  ].filter(Boolean) as Array<{ label: string; clear: () => void }>;

  const actual: BloqueEstadisticaDelictual | null = datos?.actual || null;
  const comp: BloqueEstadisticaDelictual | null = modoComparar ? datos?.comparacion || null : null;

  const mencionadosFiltrados = useMemo(() => {
    const lista = actual?.mencionados.listado || [];
    const q = busquedaMencionado.trim().toLowerCase();
    if (!q) return lista;
    return lista.filter((m) =>
      [m.apellido_nombre, m.alias, m.dni, m.situacion_procesal, m.delito, m.jurisdiccion, m.direccion]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q))
    );
  }, [actual?.mencionados.listado, busquedaMencionado]);

  // Síntesis automática de inteligencia para pantalla y PDF
  const sintesisInteligencia = useMemo(() => {
    if (!actual || actual.kpis.total === 0) return [];
    const items: string[] = [];
    const topDel = actual.delitosAgrupados[0];
    if (topDel) {
      items.push(
        `Principal incidencia delictiva: "${topDel.etiqueta}" concentra ${topDel.cantidad} registros (${topDel.porcentaje}% del total).`
      );
    }
    const topFranja = [...actual.franjaHoraria].sort((a, b) => b.cantidad - a.cantidad)[0];
    if (topFranja && topFranja.cantidad > 0) {
      items.push(
        `Franja horaria crítica: mayor actividad en ${topFranja.etiqueta} con ${topFranja.cantidad} casos (${topFranja.porcentaje}%).`
      );
    }
    const topLugar = actual.lugarHecho[0];
    if (topLugar) {
      items.push(
        `Ámbito predominante: "${topLugar.etiqueta}" registra ${topLugar.cantidad} intervenciones (${topLugar.porcentaje}%).`
      );
    }
    if (comp) {
      const dif = actual.kpis.total - comp.kpis.total;
      const signo = dif > 0 ? `un incremento de +${dif}` : dif < 0 ? `una reducción de ${dif}` : 'estabilidad sin variación';
      items.push(
        `Comparativa interperíodo (${rangosEfectivos.etiquetaA} vs ${rangosEfectivos.etiquetaB}): se observa ${signo} registros.`
      );
    } else {
      items.push(
        `Nivel de respuesta operativa: tasa de esclarecimiento del ${actual.kpis.tasaEsclarecimiento}% (${actual.kpis.esclarecidos} resueltos y ${actual.kpis.enInvestigacion} en investigación).`
      );
    }
    return items;
  }, [actual, comp, rangosEfectivos]);

  // ============================================================================
  // GENERADOR DE INFORME PDF EJECUTIVO MODERNO (DISEÑO EDITORIAL A4)
  // ============================================================================
  const emitirInformePdf = () => {
    if (!actual) return;
    const win = window.open('', '_blank', 'width=1080,height=860');
    if (!win) {
      alert('Habilitá las ventanas emergentes en el navegador para emitir el Informe PDF.');
      return;
    }

    const verCuadro = modoVisual === 'AMBOS' || modoVisual === 'SOLO_CUADROS';
    const verGrafico = modoVisual === 'AMBOS' || modoVisual === 'SOLO_GRAFICOS';
    const ahora = new Date();
    const codigoDoc = `INF-DGDRyA-${ahora.getFullYear()}${String(ahora.getMonth() + 1).padStart(2, '0')}${String(ahora.getDate()).padStart(2, '0')}-${String(ahora.getHours()).padStart(2, '0')}${String(ahora.getMinutes()).padStart(2, '0')}`;
    const fechaEmision = new Intl.DateTimeFormat('es-AR', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(ahora);

    // Anillo SVG para tasa de esclarecimiento
    const pctEsc = Math.min(100, Math.max(0, actual.kpis.tasaEsclarecimiento));
    const circunf = 2 * Math.PI * 18;
    const strokeDash = `${((pctEsc / 100) * circunf).toFixed(1)} ${circunf.toFixed(1)}`;

    const construirTarjetaPdf = (
      numero: string,
      titulo: string,
      serieA: ItemEstadistico[],
      serieB?: ItemEstadistico[],
      colorBase = '#15803D'
    ): string => {
      const comb = combinarSeriesComparativas(serieA, comp ? serieB : undefined);
      const tA = comb.reduce((s, r) => s + r.cantA, 0);
      const tB = comb.reduce((s, r) => s + r.cantB, 0);
      if (comb.length === 0 || (tA === 0 && tB === 0)) return '';
      const maxV = Math.max(1, ...comb.map((x) => Math.max(x.cantA, x.cantB)));

      const tablaHtml = verCuadro
        ? `
          <div class="tbl-card">
            <table>
              <thead>
                <tr>
                  <th style="width:${comp ? '46%' : '62%'}">Categoría</th>
                  <th style="width:${comp ? '18%' : '16%'};text-align:right">${escaparHtml(comp ? 'Per. A' : 'Cant.')}</th>
                  ${
                    comp
                      ? `<th style="width:16%;text-align:right">Per. B</th><th style="width:20%;text-align:right">Var.</th>`
                      : `<th style="width:22%;text-align:right">Participación</th>`
                  }
                </tr>
              </thead>
              <tbody>
                ${comb
                  .slice(0, 14)
                  .map(
                    (r, idx) => `
                  <tr>
                    <td>
                      <div class="cat-cell">
                        <span class="rk">${String(idx + 1).padStart(2, '0')}</span>
                        <span class="cat-txt">${escaparHtml(r.etiqueta)}</span>
                      </div>
                    </td>
                    <td style="text-align:right;font-weight:700">${r.cantA}</td>
                    ${
                      comp
                        ? `<td style="text-align:right">${r.cantB}</td>
                           <td style="text-align:right">
                             <span class="delta ${r.dif > 0 ? 'up' : r.dif < 0 ? 'down' : 'eq'}">${r.dif > 0 ? `+${r.dif}` : r.dif}</span>
                           </td>`
                        : `<td style="text-align:right">
                             <div class="pct-cell">
                               <span>${r.pctA}%</span>
                               <div class="mini-bar"><div style="width:${Math.min(100, Math.max(4, r.pctA))}%;background:${r.color || colorBase}"></div></div>
                             </div>
                           </td>`
                    }
                  </tr>`
                  )
                  .join('')}
              </tbody>
              <tfoot>
                <tr>
                  <td>TOTAL CONSOLIDADO</td>
                  <td style="text-align:right">${tA}</td>
                  ${
                    comp
                      ? `<td style="text-align:right">${tB}</td><td style="text-align:right">${tA - tB > 0 ? `+${tA - tB}` : tA - tB}</td>`
                      : `<td style="text-align:right">100%</td>`
                  }
                </tr>
              </tfoot>
            </table>
          </div>
        `
        : '';

      const graficoHtml = verGrafico
        ? `
          <div class="chart-card">
            ${
              comp
                ? `<div class="legend-row">
                     <span><i style="background:${colorBase}"></i>${escaparHtml(rangosEfectivos.etiquetaA)}</span>
                     <span><i style="background:#64748B"></i>${escaparHtml(rangosEfectivos.etiquetaB)}</span>
                   </div>`
                : ''
            }
            ${comb
              .slice(0, 12)
              .map((r) => {
                const wA = r.cantA === 0 ? 2 : Math.max(4, Math.round((r.cantA / maxV) * 100));
                const wB = r.cantB === 0 ? 2 : Math.max(4, Math.round((r.cantB / maxV) * 100));
                const c = r.color || colorBase;
                return `
                  <div class="bar-item">
                    <div class="bar-top">
                      <span>${escaparHtml(r.etiqueta)}</span>
                      <span><strong>${r.cantA}</strong>${comp ? ` vs ${r.cantB}` : ` (${r.pctA}%)`}</span>
                    </div>
                    <div class="bar-track"><div class="bar-fill" style="width:${wA}%;background:${c}"></div></div>
                    ${comp ? `<div class="bar-track sub"><div class="bar-fill" style="width:${wB}%;background:#64748B"></div></div>` : ''}
                  </div>
                `;
              })
              .join('')}
          </div>
        `
        : '';

      return `
        <section class="sec-card">
          <div class="sec-head">
            <div class="sec-title">
              <span class="sec-num">${numero}</span>
              <h2>${escaparHtml(titulo)}</h2>
            </div>
            <span class="sec-badge">${tA} registros</span>
          </div>
          <div class="${verCuadro && verGrafico ? 'two-col' : 'one-col'}">
            ${tablaHtml}
            ${graficoHtml}
          </div>
        </section>
      `;
    };

    const bloquesHtml: string[] = [];
    if (seccionesVisibles.DELITOS) {
      bloquesHtml.push(construirTarjetaPdf('01', 'Delitos y Tipificaciones', actual.delitosAgrupados, comp?.delitosAgrupados, '#DC2626'));
      bloquesHtml.push(construirTarjetaPdf('02', 'Modalidad Comisiva (Delito y Modus Operandi)', actual.delitoModus, comp?.delitoModus, '#B91C1C'));
    }
    if (seccionesVisibles.REGIONALES && actual.regionales) {
      bloquesHtml.push(construirTarjetaPdf('02B', 'Distribución por Unidad Regional', actual.regionales, comp?.regionales, '#059669'));
    }
    if (seccionesVisibles.FRANJA) {
      bloquesHtml.push(construirTarjetaPdf('03', 'Franja Horaria de Ocurrencia', actual.franjaHoraria, comp?.franjaHoraria, '#0284C7'));
    }
    if (seccionesVisibles.LUGAR) {
      bloquesHtml.push(construirTarjetaPdf('04', 'Ámbito y Lugar del Hecho', actual.lugarHecho, comp?.lugarHecho, '#15803D'));
    }
    if (seccionesVisibles.ARMA) {
      bloquesHtml.push(construirTarjetaPdf('05', 'Arma Utilizada', actual.armaUtilizada, comp?.armaUtilizada, '#4338CA'));
    }
    if (seccionesVisibles.VEHICULO) {
      bloquesHtml.push(construirTarjetaPdf('06', 'Vehículo o Medio de Movilidad', actual.vehiculoUtilizado, comp?.vehiculoUtilizado, '#D97706'));
    }
    if (seccionesVisibles.SUSTRAIDOS) {
      bloquesHtml.push(construirTarjetaPdf('07', 'Elementos Sustraídos', actual.elementosSustraidos, comp?.elementosSustraidos, '#BE123C'));
    }
    if (seccionesVisibles.MENCIONADOS_EST) {
      bloquesHtml.push(construirTarjetaPdf('08', 'Mencionados / Causantes por Situación Procesal', actual.mencionados.porSituacion, comp?.mencionados.porSituacion, '#7C3AED'));
    }

    const listadoMencionadosHtml =
      seccionesVisibles.MENCIONADOS_LISTA && mencionadosFiltrados.length > 0
        ? `
        <section class="sec-card">
          <div class="sec-head">
            <div class="sec-title">
              <span class="sec-num">09</span>
              <h2>Nómina de Personas Mencionadas / Causantes</h2>
            </div>
            <span class="sec-badge">${mencionadosFiltrados.length} personas</span>
          </div>
          <div class="tbl-card">
            <table>
              <thead>
                <tr>
                  <th style="width:22%">Apellido y Nombre / Alias</th>
                  <th style="width:18%">DNI / Edad / Sexo</th>
                  <th style="width:16%">Situación</th>
                  <th style="width:16%">Domicilio</th>
                  <th style="width:16%">Delito / Jurisdicción</th>
                  <th style="width:12%">Fecha</th>
                </tr>
              </thead>
              <tbody>
                ${mencionadosFiltrados
                  .map(
                    (m) => `
                  <tr>
                    <td><strong>${escaparHtml(m.apellido_nombre)}</strong>${m.alias ? `<br/><span class="muted">“${escaparHtml(m.alias)}”</span>` : ''}</td>
                    <td>${m.dni ? `DNI ${escaparHtml(m.dni)}` : 'S/D'}<br/><span class="muted">${m.edad ? `${m.edad} años` : 'S/E'} · ${escaparHtml(m.sexo)}</span></td>
                    <td><span class="pill-sit">${escaparHtml(m.situacion_procesal)}</span></td>
                    <td>${escaparHtml(m.direccion || '—')}</td>
                    <td><strong>${escaparHtml(m.delito)}</strong><br/><span class="muted">${escaparHtml(m.jurisdiccion)}</span></td>
                    <td>${escaparHtml(formatFechaHoraAR(m.fecha_hora))}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      `
        : '';

    const matrizSecuestrosHtml =
      seccionesVisibles.MATRIZ_SECUESTROS && matriz
        ? (() => {
            const conMov = matriz.filas.filter((f) => f.total > 0);
            if (conMov.length === 0) return '';
            return `
              <section class="sec-card">
                <div class="sec-head">
                  <div class="sec-title">
                    <span class="sec-num">10</span>
                    <h2>Consolidado Operativo y Elementos Secuestrados (${escaparHtml(matriz.etiquetaPeriodo)})</h2>
                  </div>
                  <span class="sec-badge">${conMov.length} rubros</span>
                </div>
                <div class="tbl-card">
                  <table>
                    <thead>
                      <tr>
                        <th style="width:18%">Bloque</th>
                        <th style="width:42%">Concepto / Rubro</th>
                        <th style="width:16%">Origen</th>
                        <th style="width:10%">Unidad</th>
                        <th style="width:14%;text-align:right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${conMov
                        .map(
                          (f) => `
                        <tr>
                          <td><span class="pill-sit">${escaparHtml(f.bloque)}</span></td>
                          <td><strong>${escaparHtml(f.concepto)}</strong> <span class="muted">(${escaparHtml(f.rubro)})</span></td>
                          <td>${escaparHtml(f.origen || '—')}</td>
                          <td>${escaparHtml(f.unidad_codigo)}</td>
                          <td style="text-align:right;font-weight:800">${formatNumberAR(f.total, f.tipo_dato)}</td>
                        </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>
              </section>
            `;
          })()
        : '';

    const depSelNombre = dependenciaId
      ? catalogos.dependencias.find((d) => String(d.id) === dependenciaId)?.nombre || 'Filtrada'
      : 'Todas las Dependencias DGDRyA';
    const regSelNombre = unidadRegional ? etiquetaRegional(unidadRegional) : 'Todas las Regionales';

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${escaparHtml(tituloPdf)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { width: 100%; max-width: 100%; margin: 0; padding: 0; overflow-x: hidden; background: #F8FAFC; color: #0F172A; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; font-size: 10px; line-height: 1.4; }
    @media print { html, body { background: #FFFFFF; } .no-print { display: none !important; } }

    .page-wrap { max-width: 100%; margin: 0 auto; }
    .no-print { background: #0B2419; color: #FFFFFF; padding: 12px 18px; display: flex; justify-content: space-between; align-items: center; gap: 12px; border-bottom: 3px solid #16A34A; margin-bottom: 14px; }
    .no-print button { background: #16A34A; color: #FFFFFF; border: 0; padding: 8px 16px; border-radius: 7px; font-weight: 700; font-size: 12px; cursor: pointer; }

    /* CABECERA EJECUTIVA INSTITUCIONAL MODERNA */
    .hero-banner { background: linear-gradient(135deg, #0B2419 0%, #14532D 100%); color: #FFFFFF; border-radius: 12px; padding: 16px 18px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; gap: 16px; position: relative; overflow: hidden; }
    .hero-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .hero-left img { width: 62px; height: 62px; object-fit: contain; background: transparent; padding: 0; border-radius: 50%; border: 0; filter: drop-shadow(0 4px 10px rgba(0,0,0,0.34)); flex-shrink: 0; }
    .hero-kicker { display: inline-block; font-size: 8.5px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; background: rgba(22, 163, 74, 0.35); border: 1px solid rgba(134, 239, 172, 0.4); color: #DCFCE7; padding: 2px 8px; border-radius: 999px; margin-bottom: 4px; }
    .hero-left h1 { margin: 0; font-size: 15.5px; font-weight: 800; letter-spacing: -0.01em; line-height: 1.2; color: #FFFFFF; }
    .hero-left p { margin: 3px 0 0; font-size: 9.5px; color: #BBF7D0; }
    .hero-right { text-align: right; font-size: 9px; color: #E2E8F0; flex-shrink: 0; line-height: 1.5; }
    .doc-code { display: inline-block; font-weight: 800; color: #FFFFFF; background: rgba(255,255,255,0.12); padding: 2px 8px; border-radius: 6px; margin-bottom: 3px; font-variant-numeric: tabular-nums; }

    /* BANDA DE ALCANCE Y FILTROS */
    .scope-strip { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .scope-pill { background: #F1F5F9; border: 1px solid #CBD5E1; border-radius: 7px; padding: 5px 10px; font-size: 9.2px; color: #334155; }
    .scope-pill strong { color: #0F172A; }

    /* TARJETAS KPI EJECUTIVAS */
    .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9px; margin-bottom: 12px; }
    .kpi-card { background: #FFFFFF; border: 1px solid #E2E8F0; border-top: 3.5px solid #15803D; border-radius: 10px; padding: 9px 11px; display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
    .kpi-card.c2 { border-top-color: #0284C7; }
    .kpi-card.c3 { border-top-color: #7C3AED; }
    .kpi-card.c4 { border-top-color: #DC2626; }
    .kpi-lbl { display: block; font-size: 8.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #64748B; }
    .kpi-val { display: block; font-size: 19px; font-weight: 800; color: #0F172A; line-height: 1.15; margin: 2px 0; font-variant-numeric: tabular-nums; }
    .kpi-sub { display: block; font-size: 8.5px; color: #475569; font-weight: 600; }

    /* SÍNTESIS EJECUTIVA DE INTELIGENCIA */
    .insight-box { background: #F0FDF4; border: 1px solid #BBF7D0; border-left: 4px solid #15803D; border-radius: 9px; padding: 10px 13px; margin-bottom: 13px; page-break-inside: avoid; }
    .insight-box h3 { margin: 0 0 5px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #14532D; }
    .insight-box ul { margin: 0; padding-left: 16px; color: #1E293B; font-size: 9.6px; }
    .insight-box li { margin-bottom: 2.5px; }
    .analyst-notes { margin-top: 7px; padding-top: 7px; border-top: 1px dashed #86EFAC; white-space: pre-line; color: #0F172A; font-weight: 500; }

    /* TARJETAS DE SECCIÓN ESTADÍSTICA */
    .sec-card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 10px; padding: 11px 13px; margin-bottom: 12px; page-break-inside: avoid; break-inside: avoid; }
    .sec-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-bottom: 7px; margin-bottom: 9px; border-bottom: 1px solid #F1F5F9; }
    .sec-title { display: flex; align-items: center; gap: 8px; }
    .sec-num { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 6px; background: #DCFCE7; color: #14532D; font-weight: 800; font-size: 9px; }
    .sec-head h2 { margin: 0; font-size: 11px; font-weight: 800; color: #0F172A; text-transform: uppercase; letter-spacing: 0.03em; }
    .sec-badge { background: #F1F5F9; color: #334155; font-weight: 700; font-size: 8.8px; padding: 2px 8px; border-radius: 999px; }

    .two-col { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: start; }
    .two-col > * { min-width: 0; max-width: 100%; }
    .one-col { display: block; width: 100%; }

    /* TABLAS MODERNAS SIN BORDES PESADOS */
    .tbl-card { border: 1px solid #E2E8F0; border-radius: 8px; overflow: hidden; }
    table { width: 100%; max-width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9.2px; }
    th { background: #F8FAFC; color: #64748B; font-size: 8.3px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; padding: 6px 7px; border-bottom: 1px solid #E2E8F0; text-align: left; }
    td { padding: 5.5px 7px; border-bottom: 1px solid #F1F5F9; vertical-align: middle; overflow-wrap: anywhere; word-break: break-word; }
    tbody tr:nth-child(even) { background: #FCFDFE; }
    tfoot td { background: #F1F5F9; font-weight: 800; color: #0F172A; padding: 6px 7px; border-top: 1px solid #CBD5E1; border-bottom: 0; }

    .cat-cell { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .rk { display: inline-block; min-width: 18px; text-align: center; padding: 1px 4px; border-radius: 4px; background: #F1F5F9; color: #64748B; font-size: 8px; font-weight: 800; flex-shrink: 0; }
    .cat-txt { font-weight: 600; color: #1E293B; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pct-cell { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; font-weight: 700; }
    .mini-bar { width: 54px; height: 4px; background: #E2E8F0; border-radius: 999px; overflow: hidden; }
    .mini-bar > div { height: 100%; border-radius: 999px; }

    .delta { display: inline-block; padding: 1px 6px; border-radius: 999px; font-size: 8.3px; font-weight: 800; }
    .delta.up { background: #FEE2E2; color: #B91C1C; }
    .delta.down { background: #DCFCE7; color: #15803D; }
    .delta.eq { background: #F1F5F9; color: #475569; }
    .pill-sit { display: inline-block; padding: 1.5px 6px; border-radius: 5px; background: #EEF2FF; color: #3730A3; font-weight: 700; font-size: 8.3px; }
    .muted { color: #64748B; font-size: 8.4px; }

    /* GRÁFICOS DE BARRAS MODERNOS */
    .chart-card { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 9px 11px; min-width: 0; max-width: 100%; overflow: hidden; }
    .legend-row { display: flex; gap: 12px; font-size: 8.6px; font-weight: 700; color: #475569; margin-bottom: 7px; }
    .legend-row i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 4px; vertical-align: middle; }
    .bar-item { margin-bottom: 7px; min-width: 0; }
    .bar-item:last-child { margin-bottom: 0; }
    .bar-top { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; font-size: 8.9px; margin-bottom: 2.5px; min-width: 0; }
    .bar-top > span:first-child { flex: 1 1 0%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; color: #1E293B; }
    .bar-top > span:last-child { flex-shrink: 0; white-space: nowrap; color: #475569; font-variant-numeric: tabular-nums; }
    .bar-track { width: 100%; height: 8.5px; background: #E2E8F0; border-radius: 999px; overflow: hidden; }
    .bar-track.sub { height: 5.5px; margin-top: 2px; }
    .bar-fill { height: 100%; border-radius: 999px; }

    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 44px; margin-top: 26px; page-break-inside: avoid; text-align: center; font-size: 9px; color: #475569; }
    .sig-ln { border-top: 1.5px solid #94A3B8; padding-top: 5px; margin-top: 30px; font-weight: 700; color: #1E293B; }
  </style>
</head>
<body>
  <div class="no-print">
    <div>
      <strong>Vista previa ejecutiva A4</strong> — En Destino seleccioná <strong>"Guardar como PDF"</strong>
    </div>
    <button onclick="window.print()">Descargar / Imprimir PDF</button>
  </div>

  <div class="page-wrap">
    <header class="hero-banner">
      <div class="hero-left">
        <img src="/escudo-dgdrya.webp" alt="DGDRyA" />
        <div>
          <span class="hero-kicker">Uso Oficial · Inteligencia y Estadística Operativa</span>
          <h1>${escaparHtml(tituloPdf)}</h1>
          <p>Policía de Tucumán · Dirección General de Delitos Rurales y Ambientales</p>
        </div>
      </div>
      <div class="hero-right">
        <span class="doc-code">${escaparHtml(codigoDoc)}</span>
        <div><strong>Emisión:</strong> ${escaparHtml(fechaEmision)}</div>
        <div><strong>Para:</strong> ${escaparHtml(destinatarioPdf)}</div>
      </div>
    </header>

    <div class="scope-strip">
      <div class="scope-pill"><strong>Período:</strong> ${escaparHtml(rangosEfectivos.etiquetaA)}</div>
      ${comp ? `<div class="scope-pill"><strong>Comparado contra:</strong> ${escaparHtml(rangosEfectivos.etiquetaB)}</div>` : ''}
      <div class="scope-pill"><strong>Dependencia:</strong> ${escaparHtml(depSelNombre)}</div>
      <div class="scope-pill"><strong>Regional:</strong> ${escaparHtml(regSelNombre)}</div>
      ${filtrosIniciales?.etiquetaZona ? `<div class="scope-pill"><strong>Alcance:</strong> ${escaparHtml(filtrosIniciales.etiquetaZona)}</div>` : ''}
      ${chipsCruzados.map((c) => `<div class="scope-pill"><strong>Filtro:</strong> ${escaparHtml(c.label)}</div>`).join('')}
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div>
          <span class="kpi-lbl">Total Registros</span>
          <strong class="kpi-val">${actual.kpis.total}</strong>
          <span class="kpi-sub">${comp ? `Vs ${comp.kpis.total} en período previo` : `${actual.kpis.procedimientos} proc. · ${actual.kpis.hechos} hechos`}</span>
        </div>
      </div>
      <div class="kpi-card c2">
        <div>
          <span class="kpi-lbl">Esclarecimiento</span>
          <strong class="kpi-val">${actual.kpis.tasaEsclarecimiento}%</strong>
          <span class="kpi-sub">${actual.kpis.esclarecidos} resueltos · ${actual.kpis.enInvestigacion} en inv.</span>
        </div>
        <svg width="44" height="44" viewBox="0 0 44 44">
          <circle cx="22" cy="22" r="18" fill="none" stroke="#E2E8F0" stroke-width="4.5" />
          <circle cx="22" cy="22" r="18" fill="none" stroke="#0284C7" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${strokeDash}" transform="rotate(-90 22 22)" />
        </svg>
      </div>
      <div class="kpi-card c3">
        <div>
          <span class="kpi-lbl">Mencionados</span>
          <strong class="kpi-val">${actual.kpis.totalMencionados}</strong>
          <span class="kpi-sub">${comp ? `Vs ${comp.kpis.totalMencionados} previos` : 'Causantes e involucrados'}</span>
        </div>
      </div>
      <div class="kpi-card c4">
        <div>
          <span class="kpi-lbl">Rubros Sustraídos</span>
          <strong class="kpi-val">${actual.kpis.totalElementosSustraidos}</strong>
          <span class="kpi-sub">${comp ? `Vs ${comp.kpis.totalElementosSustraidos} previos` : 'Bienes y ganado denunciado'}</span>
        </div>
      </div>
    </div>

    ${
      sintesisInteligencia.length > 0 || conclusionesPdf.trim()
        ? `
      <div class="insight-box">
        <h3>Síntesis Ejecutiva de Inteligencia Delictual</h3>
        ${sintesisInteligencia.length > 0 ? `<ul>${sintesisInteligencia.map((s) => `<li>${escaparHtml(s)}</li>`).join('')}</ul>` : ''}
        ${conclusionesPdf.trim() ? `<div class="analyst-notes"><strong>Apreciación del Analista:</strong> ${escaparHtml(conclusionesPdf.trim())}</div>` : ''}
      </div>
    `
        : ''
    }

    ${bloquesHtml.join('')}
    ${listadoMencionadosHtml}
    ${matrizSecuestrosHtml}

    <div class="sigs">
      <div><div class="sig-ln">Firma y Sello — Sección Análisis Estadístico DGDRyA</div></div>
      <div><div class="sig-ln">V° B° — Dirección General de Delitos Rurales y Ambientales</div></div>
    </div>
  </div>

  <script>window.onload = function() { setTimeout(function() { window.print(); }, 350); };</script>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const difTotal = comp && actual ? actual.kpis.total - comp.kpis.total : 0;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16, minWidth: 0 }}>
      {/* BARRA DE HERRAMIENTAS, FILTROS Y COMPARADOR */}
      <div className="panel" style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <div className="segmented" role="group" aria-label="Formato global de visualización">
              <button
                type="button"
                aria-pressed={modoVisual === 'AMBOS'}
                onClick={() => setModoVisual('AMBOS')}
              >
                <Layers size={15} aria-hidden="true" />
                Cuadros y gráficos
              </button>
              <button
                type="button"
                aria-pressed={modoVisual === 'SOLO_CUADROS'}
                onClick={() => setModoVisual('SOLO_CUADROS')}
              >
                <Table2 size={15} aria-hidden="true" />
                Solo cuadros
              </button>
              <button
                type="button"
                aria-pressed={modoVisual === 'SOLO_GRAFICOS'}
                onClick={() => setModoVisual('SOLO_GRAFICOS')}
              >
                <BarChart3 size={15} aria-hidden="true" />
                Solo gráficos
              </button>
            </div>

            <button
              type="button"
              className={`btn sm${modoComparar ? ' primary' : ''}`}
              onClick={() => setModoComparar((v) => !v)}
            >
              <GitCompare size={15} aria-hidden="true" />
              {modoComparar ? 'Comparando períodos' : 'Comparar semanas / meses / años'}
            </button>

            <button
              type="button"
              className={`btn sm${mostrarConfigSecciones ? ' active' : ''}`}
              onClick={() => setMostrarConfigSecciones((v) => !v)}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Cuadros visibles ({Object.values(seccionesVisibles).filter(Boolean).length})
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn ghost sm" onClick={limpiarTodo}>
              <RotateCcw size={14} aria-hidden="true" />
              Limpiar todo
            </button>
            <button type="button" className="btn sm" onClick={() => setMostrarConfigPdf((v) => !v)}>
              Personalizar PDF
            </button>
            <button type="button" className="btn primary sm" onClick={emitirInformePdf} disabled={!actual}>
              <FileDown size={15} aria-hidden="true" />
              Emitir Informe PDF
            </button>
          </div>
        </div>

        {/* PÍLDORAS DE CUADROS VISIBLES */}
        {mostrarConfigSecciones && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--r-md)',
              background: 'var(--surface-2)',
              border: '1px solid var(--line)',
              display: 'grid',
              gap: 8,
            }}
          >
            <span className="field-hint" style={{ margin: 0, fontWeight: 600 }}>
              Activá o desactivá los cuadros que querés visualizar en pantalla e incluir en el Informe PDF:
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {SECCIONES_CONFIG.map((sec) => {
                const on = seccionesVisibles[sec.key];
                return (
                  <button
                    key={sec.key}
                    type="button"
                    className={`rubro-pill${on ? ' active' : ''}`}
                    onClick={() => toggleSeccion(sec.key)}
                  >
                    {on ? <Eye size={13} /> : <EyeOff size={13} />}
                    <span>{sec.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* PERSONALIZACIÓN DEL INFORME PDF */}
        {mostrarConfigPdf && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 'var(--r-md)',
              background: 'var(--surface-2)',
              border: '1px solid var(--accent-line)',
              display: 'grid',
              gap: 10,
            }}
          >
            <div className="form-grid">
              <label className="field">
                <span className="field-label">Título del Informe PDF</span>
                <input type="text" value={tituloPdf} onChange={(e) => setTituloPdf(e.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">Destinatario / Superioridad</span>
                <input type="text" value={destinatarioPdf} onChange={(e) => setDestinatarioPdf(e.target.value)} />
              </label>
              <label className="field span-all">
                <span className="field-label">Apreciación del Analista (se suma a la Síntesis Automática en el PDF)</span>
                <textarea
                  rows={2}
                  placeholder="Observaciones operativas, patrones detectados o sugerencias de prevención rural…"
                  value={conclusionesPdf}
                  onChange={(e) => setConclusionesPdf(e.target.value)}
                />
              </label>
            </div>
          </div>
        )}

        {/* FILTROS ESTRUCTURALES */}
        <div
          className="form-grid"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}
        >
          <label className="field">
            <span className="field-label">Unidad Regional</span>
            <select
              value={unidadRegional}
              onChange={(e) => {
                setUnidadRegional(e.target.value);
                setJurisdiccionId('');
                setJurisdiccionIdsMapa('');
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
            <span className="field-label">Jurisdicción / Comisaría</span>
            <select
              value={jurisdiccionId}
              onChange={(e) => {
                setJurisdiccionId(e.target.value);
                if (e.target.value) setJurisdiccionIdsMapa('');
              }}
            >
              <option value="">
                {jurisdiccionIdsMapa ? 'Zona heredada del Mapa' : 'Todas las comisarías'}
              </option>
              {unidadRegional
                ? catalogos.jurisdicciones
                    .filter((j) => j.unidad_regional === unidadRegional)
                    .map((j) => (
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
            <span className="field-label">Dependencia DGDRyA</span>
            <select value={dependenciaId} onChange={(e) => setDependenciaId(e.target.value)}>
              <option value="">Todas las dependencias</option>
              {catalogos.dependencias.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field-label">Delito</span>
            <select value={delitoId} onChange={(e) => setDelitoId(e.target.value)}>
              <option value="">Todos los delitos</option>
              {catalogos.delitos.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field-label">Clase de registro</span>
            <select value={claseRegistro} onChange={(e) => setClaseRegistro(e.target.value)}>
              <option value="">Hechos y procedimientos</option>
              <option value="HECHO_DENUNCIADO">Solo hechos denunciados</option>
              <option value="PROCEDIMIENTO">Solo procedimientos</option>
            </select>
          </label>
        </div>

        {/* RANGO DE FECHAS O COMPARADOR DE PERÍODOS */}
        {!modoComparar ? (
          <div className="form-grid cols-4" style={{ alignItems: 'end' }}>
            <label className="field">
              <span className="field-label">Fecha desde</span>
              <input type="date" value={fechaDesdeSimple} onChange={(e) => setFechaDesdeSimple(e.target.value)} />
            </label>
            <label className="field">
              <span className="field-label">Fecha hasta</span>
              <input type="date" value={fechaHastaSimple} onChange={(e) => setFechaHastaSimple(e.target.value)} />
            </label>
            <div className="field span-2">
              <span className="field-hint" style={{ margin: 0 }}>
                <CalendarRange size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 5 }} />
                Período: <strong>{rangosEfectivos.etiquetaA}</strong>. Hacé clic en cualquier fila o barra de los cuadros para filtrar dinámicamente.
              </span>
            </div>
          </div>
        ) : (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 'var(--r-md)',
              background: 'var(--accent-soft)',
              border: '1px solid var(--accent-line)',
              display: 'grid',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <strong style={{ fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: 7 }}>
                <GitCompare size={16} aria-hidden="true" />
                Comparador de Períodos: Período A vs Período B
              </strong>
              <div className="segmented" role="group" aria-label="Escala de comparación">
                <button type="button" aria-pressed={escalaComp === 'SEMANAS'} onClick={() => setEscalaComp('SEMANAS')}>
                  Semanas
                </button>
                <button type="button" aria-pressed={escalaComp === 'MESES'} onClick={() => setEscalaComp('MESES')}>
                  Meses
                </button>
                <button type="button" aria-pressed={escalaComp === 'ANIOS'} onClick={() => setEscalaComp('ANIOS')}>
                  Años
                </button>
                <button type="button" aria-pressed={escalaComp === 'LIBRE'} onClick={() => setEscalaComp('LIBRE')}>
                  Fechas libres
                </button>
              </div>
            </div>

            {escalaComp === 'MESES' && (
              <div className="form-grid">
                <label className="field">
                  <span className="field-label">Mes A (Analizado)</span>
                  <input type="month" value={mesA} onChange={(e) => setMesA(e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Mes B (Comparación)</span>
                  <input type="month" value={mesB} onChange={(e) => setMesB(e.target.value)} />
                </label>
              </div>
            )}

            {escalaComp === 'SEMANAS' && (
              <div className="form-grid">
                <label className="field">
                  <span className="field-label">Semana A (Analizada)</span>
                  <input type="week" value={semanaA} onChange={(e) => setSemanaA(e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Semana B (Comparación)</span>
                  <input type="week" value={semanaB} onChange={(e) => setSemanaB(e.target.value)} />
                </label>
              </div>
            )}

            {escalaComp === 'ANIOS' && (
              <div className="form-grid">
                <label className="field">
                  <span className="field-label">Año A (Analizado)</span>
                  <select value={anioA} onChange={(e) => setAnioA(Number(e.target.value))}>
                    {[2023, 2024, 2025, 2026, 2027].map((a) => (
                      <option key={a} value={a}>
                        Año {a}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Año B (Comparación)</span>
                  <select value={anioB} onChange={(e) => setAnioB(Number(e.target.value))}>
                    {[2023, 2024, 2025, 2026, 2027].map((a) => (
                      <option key={a} value={a}>
                        Año {a}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {escalaComp === 'LIBRE' && (
              <div className="form-grid cols-4">
                <label className="field">
                  <span className="field-label">Período A — Desde</span>
                  <input type="date" value={libreDesdeA} onChange={(e) => setLibreDesdeA(e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Período A — Hasta</span>
                  <input type="date" value={libreHastaA} onChange={(e) => setLibreHastaA(e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Período B — Desde</span>
                  <input type="date" value={libreDesdeB} onChange={(e) => setLibreDesdeB(e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Período B — Hasta</span>
                  <input type="date" value={libreHastaB} onChange={(e) => setLibreHastaB(e.target.value)} />
                </label>
              </div>
            )}
          </div>
        )}
      </div>

      {/* BANNER DE FILTROS DINÁMICOS CRUZADOS (CUANDO EL USUARIO CLICKEA EN UN CUADRO) */}
      {chipsCruzados.length > 0 && (
        <div className="dyn-chips-banner" role="status">
          <Filter size={15} aria-hidden="true" style={{ color: 'var(--accent-text)' }} />
          <strong style={{ fontSize: '0.8rem' }}>Filtro dinámico activo:</strong>
          {chipsCruzados.map((c) => (
            <button key={c.label} type="button" className="dyn-chip-active" onClick={c.clear}>
              <span>{c.label}</span>
              <X size={13} aria-hidden="true" />
            </button>
          ))}
          <button type="button" className="btn ghost sm" onClick={limpiarCruzados} style={{ marginLeft: 'auto' }}>
            Quitar filtros dinámicos
          </button>
        </div>
      )}

      {/* INDICADORES CLAVE */}
      {actual && (
        <div className="kpi-band" style={{ '--kpi-cols': 4 } as React.CSSProperties}>
          <div className="kpi">
            <span className="kpi-label">
              <ShieldCheck size={16} aria-hidden="true" />
              Total registros
            </span>
            <span className="kpi-value">
              <CountUp value={actual.kpis.total} />
            </span>
            <span className="kpi-note">
              {comp ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700 }}>
                  {difTotal > 0 ? <ArrowUpRight size={13} /> : difTotal < 0 ? <ArrowDownRight size={13} /> : null}
                  {comp.kpis.total} en {rangosEfectivos.etiquetaB} ({difTotal > 0 ? `+${difTotal}` : difTotal})
                </span>
              ) : (
                `${actual.kpis.procedimientos} procedimientos · ${actual.kpis.hechos} hechos`
              )}
            </span>
          </div>

          <div className="kpi">
            <span className="kpi-label">
              <Check size={16} aria-hidden="true" />
              Esclarecimiento
            </span>
            <span className="kpi-value">{actual.kpis.tasaEsclarecimiento}%</span>
            <span className="kpi-note">
              {comp
                ? `Vs ${comp.kpis.tasaEsclarecimiento}% en ${rangosEfectivos.etiquetaB}`
                : `${actual.kpis.esclarecidos} resueltos · ${actual.kpis.enInvestigacion} en inv.`}
            </span>
          </div>

          <div className="kpi">
            <span className="kpi-label">
              <Users size={16} aria-hidden="true" />
              Mencionados / Causantes
            </span>
            <span className="kpi-value">
              <CountUp value={actual.kpis.totalMencionados} />
            </span>
            <span className="kpi-note">
              {comp
                ? `Vs ${comp.kpis.totalMencionados} en ${rangosEfectivos.etiquetaB}`
                : 'Personas vinculadas en registros'}
            </span>
          </div>

          <div className="kpi">
            <span className="kpi-label">
              <Package size={16} aria-hidden="true" />
              Rubros sustraídos
            </span>
            <span className="kpi-value">
              <CountUp value={actual.kpis.totalElementosSustraidos} />
            </span>
            <span className="kpi-note">
              {comp
                ? `Vs ${comp.kpis.totalElementosSustraidos} en ${rangosEfectivos.etiquetaB}`
                : 'Categorías denunciadas en el mapa'}
            </span>
          </div>
        </div>
      )}

      {/* SÍNTESIS AUTOMÁTICA DE INTELIGENCIA EN PANTALLA */}
      {sintesisInteligencia.length > 0 && (
        <div
          className="panel"
          style={{
            padding: '12px 16px',
            borderLeft: '4px solid var(--accent)',
            display: 'grid',
            gap: 6,
          }}
        >
          <strong style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent-text)' }}>
            <Sparkles size={15} aria-hidden="true" />
            Síntesis automática de lo cargado
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '4px 18px', fontSize: '0.8rem', color: 'var(--text-2)' }}>
            {sintesisInteligencia.map((s, idx) => (
              <div key={idx}>• {s}</div>
            ))}
          </div>
        </div>
      )}

      {/* GRILLA DE CUADROS DINÁMICOS E INTERACTIVOS */}
      {cargando && !actual ? (
        <div className="panel" style={{ textAlign: 'center', padding: 32, color: 'var(--text-2)' }}>
          Actualizando cuadros dinámicos y gráficos…
        </div>
      ) : (
        actual && (
          <div className="form-grid">
            {/* 1. DELITO Y MODUS OPERANDI (CON DRILL-DOWN EXPANDIBLE + FILTRO CRUZADO) */}
            {seccionesVisibles.DELITOS && (
              <CuadroDinamico
                titulo="Delitos y Modus Operandi"
                subtitulo="Expandí cada delito (▸) para ver sus modus operandi"
                icono={<ShieldAlert size={18} />}
                modoGlobal={modoVisual}
                serieA={actual.delitosAgrupados as Array<DelitoAgrupadoEstadistico>}
                serieB={comp?.delitosAgrupados}
                hayComparacion={Boolean(comp)}
                etiquetaA={rangosEfectivos.etiquetaA}
                etiquetaB={rangosEfectivos.etiquetaB}
                colorDefault="#DC2626"
                esDelito
                valorFiltroActivo={cruzadoDelito}
                onSeleccionarFiltro={(et) => setCruzadoDelito((prev) => (prev === et ? '' : et))}
                onOcultar={() => toggleSeccion('DELITOS')}
              />
            )}

            {/* 1B. UNIDADES REGIONALES */}
            {seccionesVisibles.REGIONALES && actual.regionales && (
              <CuadroDinamico
                titulo="Unidades Regionales"
                subtitulo="Distribución por Regional Capital, Norte, Sur, Oeste y Este"
                icono={<MapPin size={18} />}
                modoGlobal={modoVisual}
                serieA={actual.regionales}
                serieB={comp?.regionales}
                hayComparacion={Boolean(comp)}
                etiquetaA={rangosEfectivos.etiquetaA}
                etiquetaB={rangosEfectivos.etiquetaB}
                colorDefault="#059669"
                valorFiltroActivo={cruzadoRegional}
                onSeleccionarFiltro={(et) => setCruzadoRegional((prev) => (prev === et ? '' : et))}
                onOcultar={() => toggleSeccion('REGIONALES')}
              />
            )}

            {/* 2. FRANJA HORARIA */}
            {seccionesVisibles.FRANJA && (
              <CuadroDinamico
                titulo="Franja Horaria"
                subtitulo="Concentración horaria de hechos e intervenciones"
                icono={<Clock size={18} />}
                modoGlobal={modoVisual}
                serieA={actual.franjaHoraria}
                serieB={comp?.franjaHoraria}
                hayComparacion={Boolean(comp)}
                etiquetaA={rangosEfectivos.etiquetaA}
                etiquetaB={rangosEfectivos.etiquetaB}
                colorDefault="#0284C7"
                valorFiltroActivo={cruzadoFranja}
                onSeleccionarFiltro={(et) => setCruzadoFranja((prev) => (prev === et ? '' : et))}
                onOcultar={() => toggleSeccion('FRANJA')}
              />
            )}

            {/* 3. LUGAR DEL HECHO */}
            {seccionesVisibles.LUGAR && (
              <CuadroDinamico
                titulo="Lugar del Hecho"
                subtitulo="Ámbito rural, fincas, rutas, monte o vía pública"
                icono={<MapPin size={18} />}
                modoGlobal={modoVisual}
                serieA={actual.lugarHecho}
                serieB={comp?.lugarHecho}
                hayComparacion={Boolean(comp)}
                etiquetaA={rangosEfectivos.etiquetaA}
                etiquetaB={rangosEfectivos.etiquetaB}
                colorDefault="#15803D"
                valorFiltroActivo={cruzadoLugar}
                onSeleccionarFiltro={(et) => setCruzadoLugar((prev) => (prev === et ? '' : et))}
                onOcultar={() => toggleSeccion('LUGAR')}
              />
            )}

            {/* 4. ARMA UTILIZADA */}
            {seccionesVisibles.ARMA && (
              <CuadroDinamico
                titulo="Arma Utilizada"
                subtitulo="Tipo y presencia de armamento en los hechos"
                icono={<ShieldAlert size={18} />}
                modoGlobal={modoVisual}
                serieA={actual.armaUtilizada}
                serieB={comp?.armaUtilizada}
                hayComparacion={Boolean(comp)}
                etiquetaA={rangosEfectivos.etiquetaA}
                etiquetaB={rangosEfectivos.etiquetaB}
                colorDefault="#4338CA"
                valorFiltroActivo={cruzadoArma}
                onSeleccionarFiltro={(et) => setCruzadoArma((prev) => (prev === et ? '' : et))}
                onOcultar={() => toggleSeccion('ARMA')}
              />
            )}

            {/* 5. VEHÍCULO UTILIZADO */}
            {seccionesVisibles.VEHICULO && (
              <CuadroDinamico
                titulo="Vehículo o Medio Utilizado"
                subtitulo="Movilidad empleada (automotor, moto, equino, a pie)"
                icono={<Truck size={18} />}
                modoGlobal={modoVisual}
                serieA={actual.vehiculoUtilizado}
                serieB={comp?.vehiculoUtilizado}
                hayComparacion={Boolean(comp)}
                etiquetaA={rangosEfectivos.etiquetaA}
                etiquetaB={rangosEfectivos.etiquetaB}
                colorDefault="#D97706"
                valorFiltroActivo={cruzadoVehiculo}
                onSeleccionarFiltro={(et) => setCruzadoVehiculo((prev) => (prev === et ? '' : et))}
                onOcultar={() => toggleSeccion('VEHICULO')}
              />
            )}

            {/* 6. ELEMENTOS SUSTRAÍDOS */}
            {seccionesVisibles.SUSTRAIDOS && (
              <CuadroDinamico
                titulo="Elementos Sustraídos"
                subtitulo="Ganado, agroquímicos, herramientas y bienes denunciados"
                icono={<Package size={18} />}
                modoGlobal={modoVisual}
                serieA={actual.elementosSustraidos}
                serieB={comp?.elementosSustraidos}
                hayComparacion={Boolean(comp)}
                etiquetaA={rangosEfectivos.etiquetaA}
                etiquetaB={rangosEfectivos.etiquetaB}
                colorDefault="#BE123C"
                valorFiltroActivo={cruzadoSustraido}
                onSeleccionarFiltro={(et) => setCruzadoSustraido((prev) => (prev === et ? '' : et))}
                onOcultar={() => toggleSeccion('SUSTRAIDOS')}
              />
            )}

            {/* 7. ESTADÍSTICA DE MENCIONADOS */}
            {seccionesVisibles.MENCIONADOS_EST && (
              <div className="span-all" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div className="segmented" role="tablist" aria-label="Desglose estadístico de mencionados">
                    <button
                      type="button"
                      aria-pressed={subTabMencionados === 'SITUACION'}
                      onClick={() => setSubTabMencionados('SITUACION')}
                    >
                      Situación procesal
                    </button>
                    <button
                      type="button"
                      aria-pressed={subTabMencionados === 'SEXO'}
                      onClick={() => setSubTabMencionados('SEXO')}
                    >
                      Sexo
                    </button>
                    <button
                      type="button"
                      aria-pressed={subTabMencionados === 'EDAD'}
                      onClick={() => setSubTabMencionados('EDAD')}
                    >
                      Rango etario
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => toggleSeccion('MENCIONADOS_LISTA')}
                  >
                    {seccionesVisibles.MENCIONADOS_LISTA ? <EyeOff size={14} /> : <Eye size={14} />}
                    {seccionesVisibles.MENCIONADOS_LISTA
                      ? 'Ocultar listado nominal de mencionados'
                      : 'Mostrar listado nominal de mencionados'}
                  </button>
                </div>

                {subTabMencionados === 'SITUACION' && (
                  <CuadroDinamico
                    titulo="Datos del Mencionado — Situación Procesal"
                    subtitulo="Demorados, procesales, contravencionales y capturas"
                    icono={<UserCheck size={18} />}
                    modoGlobal={modoVisual}
                    serieA={actual.mencionados.porSituacion}
                    serieB={comp?.mencionados.porSituacion}
                    hayComparacion={Boolean(comp)}
                    etiquetaA={rangosEfectivos.etiquetaA}
                    etiquetaB={rangosEfectivos.etiquetaB}
                    colorDefault="#7C3AED"
                    onOcultar={() => toggleSeccion('MENCIONADOS_EST')}
                  />
                )}

                {subTabMencionados === 'SEXO' && (
                  <CuadroDinamico
                    titulo="Datos del Mencionado — Sexo"
                    subtitulo="Clasificación demográfica de personas registradas"
                    icono={<Users size={18} />}
                    modoGlobal={modoVisual}
                    serieA={actual.mencionados.porSexo}
                    serieB={comp?.mencionados.porSexo}
                    hayComparacion={Boolean(comp)}
                    etiquetaA={rangosEfectivos.etiquetaA}
                    etiquetaB={rangosEfectivos.etiquetaB}
                    colorDefault="#0D9488"
                    onOcultar={() => toggleSeccion('MENCIONADOS_EST')}
                  />
                )}

                {subTabMencionados === 'EDAD' && (
                  <CuadroDinamico
                    titulo="Datos del Mencionado — Rango Etario"
                    subtitulo="Distribución por franjas de edad"
                    icono={<Users size={18} />}
                    modoGlobal={modoVisual}
                    serieA={actual.mencionados.porRangoEdad}
                    serieB={comp?.mencionados.porRangoEdad}
                    hayComparacion={Boolean(comp)}
                    etiquetaA={rangosEfectivos.etiquetaA}
                    etiquetaB={rangosEfectivos.etiquetaB}
                    colorDefault="#2563EB"
                    onOcultar={() => toggleSeccion('MENCIONADOS_EST')}
                  />
                )}
              </div>
            )}

            {/* 8. LISTADO NOMINAL DE MENCIONADOS */}
            {seccionesVisibles.MENCIONADOS_LISTA && (
              <section className="panel flush span-all">
                <div className="panel-heading" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Users size={18} aria-hidden="true" />
                      <span>Listado nominal de mencionados cargados ({mencionadosFiltrados.length})</span>
                    </h2>
                    <p>Filiación, alias, DNI, situación procesal y hecho vinculado</p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div className="input-icon" style={{ width: 'min(260px, 60vw)' }}>
                      <Search size={15} aria-hidden="true" />
                      <input
                        type="search"
                        placeholder="Buscar nombre, alias, DNI o delito…"
                        value={busquedaMencionado}
                        onChange={(e) => setBusquedaMencionado(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => toggleSeccion('MENCIONADOS_LISTA')}
                    >
                      <EyeOff size={15} aria-hidden="true" />
                      Ocultar listado
                    </button>
                  </div>
                </div>

                {mencionadosFiltrados.length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-2)', fontSize: '0.85rem' }}>
                    No hay personas mencionadas registradas con los filtros actuales.
                  </div>
                ) : (
                  <div className="table-wrap" style={{ maxHeight: 340 }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Apellido y Nombre / Alias</th>
                          <th>DNI</th>
                          <th>Edad / Sexo</th>
                          <th>Situación Procesal</th>
                          <th>Domicilio</th>
                          <th>Delito y Jurisdicción</th>
                          <th>Fecha / Sumario</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mencionadosFiltrados.map((m) => (
                          <tr key={m.id}>
                            <td>
                              <span className="cell-strong">{m.apellido_nombre}</span>
                              {m.alias && <span className="cell-secondary">Alias: “{m.alias}”</span>}
                            </td>
                            <td>{m.dni || '—'}</td>
                            <td>
                              {m.edad ? `${m.edad} años` : 'S/E'} · {m.sexo}
                            </td>
                            <td>
                              <span className="tag accent">{m.situacion_procesal}</span>
                            </td>
                            <td>{m.direccion || '—'}</td>
                            <td>
                              <span className="cell-strong">{m.delito}</span>
                              <span className="cell-secondary">{m.jurisdiccion}</span>
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <span className="cell-strong">{formatFechaHoraAR(m.fecha_hora)}</span>
                              {m.nro_expediente_acta && (
                                <span className="cell-secondary">{m.nro_expediente_acta}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* 9. RESUMEN DE SECUESTROS OPERATIVOS */}
            {seccionesVisibles.MATRIZ_SECUESTROS && matriz && (
              <section className="panel flush span-all">
                <div className="panel-heading">
                  <div>
                    <h2>Consolidado operativo y elementos secuestrados ({matriz.etiquetaPeriodo})</h2>
                    <p>Cantidades totales secuestradas por rubro, origen y unidad de medida</p>
                  </div>
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => toggleSeccion('MATRIZ_SECUESTROS')}
                  >
                    <EyeOff size={15} aria-hidden="true" />
                    Ocultar cuadro
                  </button>
                </div>

                <div className="table-wrap" style={{ maxHeight: 320 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Bloque</th>
                        <th>Concepto / Rubro</th>
                        <th>Origen</th>
                        <th>Unidad</th>
                        <th className="num">Total Acumulado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {matriz.filas
                        .filter((f) => f.total > 0)
                        .map((f) => (
                          <tr key={f.id}>
                            <td>
                              <span className="tag">{f.bloque}</span>
                            </td>
                            <td>
                              <span className="cell-strong">{f.concepto}</span>
                              <span className="cell-secondary">{f.rubro}</span>
                            </td>
                            <td>{f.origen || '—'}</td>
                            <td>{f.unidad_codigo}</td>
                            <td className="num">
                              <strong>{formatNumberAR(f.total, f.tipo_dato)}</strong>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )
      )}
    </div>
  );
};
