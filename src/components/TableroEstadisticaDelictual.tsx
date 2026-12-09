import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarRange,
  Check,
  Clock,
  Eye,
  EyeOff,
  FileDown,
  GitCompare,
  Layers,
  MapPin,
  Package,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  BloqueEstadisticaDelictual,
  CatalogosPayload,
  EstadisticaDelictualResponse,
  ItemEstadistico,
  MatrizMensualResponse,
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
  jurisdiccionIds?: string;
  delitoId?: string;
  claseRegistro?: string;
  etiquetaZona?: string;
}

interface Props {
  catalogos: CatalogosPayload;
  refreshTrigger?: number;
  filtrosIniciales?: FiltrosInicialesEstadistica;
  compacto?: boolean;
}

type ClaveSeccion =
  | 'DELITOS'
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
  { key: 'FRANJA', label: 'Franja Horaria' },
  { key: 'LUGAR', label: 'Lugar del Hecho' },
  { key: 'ARMA', label: 'Arma Utilizada' },
  { key: 'VEHICULO', label: 'Vehículo Utilizado' },
  { key: 'SUSTRAIDOS', label: 'Elementos Sustraídos' },
  { key: 'MENCIONADOS_EST', label: 'Estadística de Mencionados' },
  { key: 'MENCIONADOS_LISTA', label: 'Listado de Mencionados' },
  { key: 'MATRIZ_SECUESTROS', label: 'Secuestros Operativos' },
];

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
  // Formato YYYY-Www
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
  serieA: ItemEstadistico[],
  serieB: ItemEstadistico[] | undefined
): Array<{
  etiqueta: string;
  cantA: number;
  pctA: number;
  cantB: number;
  pctB: number;
  dif: number;
  varPct: number | null;
  color?: string;
}> {
  const mapB = new Map<string, ItemEstadistico>();
  for (const b of serieB || []) mapB.set(b.etiqueta, b);

  const vistos = new Set<string>();
  const resultado: Array<{
    etiqueta: string;
    cantA: number;
    pctA: number;
    cantB: number;
    pctB: number;
    dif: number;
    varPct: number | null;
    color?: string;
  }> = [];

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

  // Modo visual y secciones activas
  const [modoVisual, setModoVisual] = useState<ModoVisualEstadistica>('AMBOS');
  const [mostrarConfigSecciones, setMostrarConfigSecciones] = useState(false);
  const [mostrarConfigPdf, setMostrarConfigPdf] = useState(false);
  const [seccionesVisibles, setSeccionesVisibles] = useState<Record<ClaveSeccion, boolean>>({
    DELITOS: true,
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
  const [jurisdiccionId, setJurisdiccionId] = useState<string>('');
  const [jurisdiccionIdsMapa] = useState<string>(filtrosIniciales?.jurisdiccionIds || '');
  const [delitoId, setDelitoId] = useState<string>(filtrosIniciales?.delitoId || '');
  const [claseRegistro, setClaseRegistro] = useState<string>(filtrosIniciales?.claseRegistro || '');

  // Filtro temporal simple vs Comparador de períodos (Semanas, Meses, Años, Libre)
  const [modoComparar, setModoComparar] = useState<boolean>(false);
  const [escalaComp, setEscalaComp] = useState<EscalaComparacion>('MESES');

  // Fechas para modo simple
  const [fechaDesdeSimple, setFechaDesdeSimple] = useState<string>(filtrosIniciales?.fechaDesde || '');
  const [fechaHastaSimple, setFechaHastaSimple] = useState<string>(filtrosIniciales?.fechaHasta || '');

  // Selectores de comparación (Período A = actual/analizado, Período B = referencia/anterior)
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

  // Sub-vista de mencionados y buscador nominal
  const [subTabMencionados, setSubTabMencionados] = useState<'SITUACION' | 'SEXO' | 'EDAD'>('SITUACION');
  const [busquedaMencionado, setBusquedaMencionado] = useState<string>('');

  // Personalización del Informe PDF
  const [tituloPdf, setTituloPdf] = useState(
    'Informe Estadístico Delictual, Operativo y Comparativo'
  );
  const [destinatarioPdf, setDestinatarioPdf] = useState(
    'Jefatura — Dirección General de Delitos Rurales y Ambientales (DGDRyA)'
  );
  const [conclusionesPdf, setConclusionesPdf] = useState('');

  // Estado de datos de la API
  const [datos, setDatos] = useState<EstadisticaDelictualResponse | null>(null);
  const [matriz, setMatriz] = useState<MatrizMensualResponse | null>(null);
  const [cargando, setCargando] = useState<boolean>(false);

  // Resolver rangos efectivos de Período A y Período B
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
      return {
        desdeA: rA.desde,
        hastaA: rA.hasta,
        etiquetaA: rA.etiqueta,
        desdeB: rB.desde,
        hastaB: rB.hasta,
        etiquetaB: rB.etiqueta,
      };
    }

    if (escalaComp === 'SEMANAS') {
      const rA = rangoSemanaISO(semanaA);
      const rB = rangoSemanaISO(semanaB);
      return {
        desdeA: rA.desde,
        hastaA: rA.hasta,
        etiquetaA: rA.etiqueta,
        desdeB: rB.desde,
        hastaB: rB.hasta,
        etiquetaB: rB.etiqueta,
      };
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
    modoComparar,
    escalaComp,
    fechaDesdeSimple,
    fechaHastaSimple,
    mesA,
    mesB,
    semanaA,
    semanaB,
    anioA,
    anioB,
    libreDesdeA,
    libreHastaA,
    libreDesdeB,
    libreHastaB,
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
        jurisdiccion_ids: jurEfectiva,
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
    rangosEfectivos.desdeA,
    rangosEfectivos.hastaA,
    rangosEfectivos.desdeB,
    rangosEfectivos.hastaB,
    dependenciaId,
    delitoId,
    claseRegistro,
    jurEfectiva,
    refreshTrigger,
  ]);

  const toggleSeccion = (k: ClaveSeccion) => {
    setSeccionesVisibles((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const limpiarFiltros = () => {
    setDependenciaId('');
    setJurisdiccionId('');
    setDelitoId('');
    setClaseRegistro('');
    setFechaDesdeSimple('');
    setFechaHastaSimple('');
    setModoComparar(false);
  };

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

  // ============================================================================
  // RENDERIZADO DE BLOQUE HÍBRIDO (CUADRO + GRÁFICO EN BARRA + COMPARADOR)
  // ============================================================================
  const renderBloqueEstadistico = (opts: {
    titulo: string;
    subtitulo: string;
    icono: React.ReactNode;
    serieA: ItemEstadistico[];
    serieB?: ItemEstadistico[];
    colorDefault?: string;
    esDelito?: boolean;
  }) => {
    const verCuadro = modoVisual === 'AMBOS' || modoVisual === 'SOLO_CUADROS';
    const verGrafico = modoVisual === 'AMBOS' || modoVisual === 'SOLO_GRAFICOS';
    const combinada = combinarSeriesComparativas(opts.serieA, comp ? opts.serieB : undefined);
    const maxVal = Math.max(1, ...combinada.map((x) => Math.max(x.cantA, x.cantB)));
    const totalA = combinada.reduce((acc, x) => acc + x.cantA, 0);
    const totalB = combinada.reduce((acc, x) => acc + x.cantB, 0);

    return (
      <section
        className={`panel${modoVisual !== 'AMBOS' ? '' : ' span-all'}`}
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, minWidth: 0, overflow: 'hidden' }}
      >
        <div className="panel-heading" style={{ marginBottom: 0 }}>
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {opts.icono}
              <span>{opts.titulo}</span>
            </h2>
            <p>{opts.subtitulo}</p>
          </div>
          <span className="tag accent">{totalA} reg.</span>
        </div>

        {combinada.length === 0 || (totalA === 0 && totalB === 0) ? (
          <p className="field-hint" style={{ margin: 0 }}>
            Sin datos registrados para los criterios seleccionados.
          </p>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                verCuadro && verGrafico
                  ? 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))'
                  : 'minmax(0, 1fr)',
              gap: 18,
              alignItems: 'start',
              minWidth: 0,
            }}
          >
            {/* CUADRO ESTADÍSTICO */}
            {verCuadro && (
              <div className="table-wrap bordered" style={{ maxHeight: 310, minWidth: 0, maxWidth: '100%' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Categoría</th>
                      <th className="num">{comp ? rangosEfectivos.etiquetaA : 'Cant.'}</th>
                      {comp ? (
                        <>
                          <th className="num">{rangosEfectivos.etiquetaB}</th>
                          <th className="num">Var.</th>
                        </>
                      ) : (
                        <th className="num">%</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {combinada.map((row) => (
                      <tr key={row.etiqueta}>
                        <td>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600 }}>
                            {opts.esDelito && (
                              <DelitoIconSvg delitoNombre={row.etiqueta} colorPin={row.color} size={17} />
                            )}
                            <span>{row.etiqueta}</span>
                          </span>
                        </td>
                        <td className="num">
                          <strong>{row.cantA}</strong>
                        </td>
                        {comp ? (
                          <>
                            <td className="num">{row.cantB}</td>
                            <td className="num" style={{ whiteSpace: 'nowrap' }}>
                              <span
                                className={`tag ${
                                  row.dif > 0 ? 'danger' : row.dif < 0 ? 'accent' : ''
                                }`}
                              >
                                {row.dif > 0 ? `+${row.dif}` : row.dif}
                                {row.varPct !== null ? ` (${row.varPct > 0 ? '+' : ''}${row.varPct}%)` : ' (Nuevo)'}
                              </span>
                            </td>
                          </>
                        ) : (
                          <td className="num">{row.pctA}%</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: 'var(--surface-2)', fontWeight: 800 }}>
                      <td>TOTAL</td>
                      <td className="num">{totalA}</td>
                      {comp ? (
                        <>
                          <td className="num">{totalB}</td>
                          <td className="num">
                            {totalA - totalB > 0 ? `+${totalA - totalB}` : totalA - totalB}
                          </td>
                        </>
                      ) : (
                        <td className="num">100%</td>
                      )}
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {/* GRÁFICO DE BARRAS (SIMPLE O COMPARATIVO DOBLE) */}
            {verGrafico && (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 10, minWidth: 0 }}>
                {comp && (
                  <div style={{ display: 'flex', gap: 14, fontSize: '0.75rem', fontWeight: 700 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 3, background: opts.colorDefault || 'var(--accent)' }} />
                      {rangosEfectivos.etiquetaA}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 3, background: '#64748B' }} />
                      {rangosEfectivos.etiquetaB}
                    </span>
                  </div>
                )}

                {combinada.slice(0, 12).map((row) => {
                  const wA = row.cantA === 0 ? 2 : Math.max(5, Math.round((row.cantA / maxVal) * 100));
                  const wB = row.cantB === 0 ? 2 : Math.max(5, Math.round((row.cantB / maxVal) * 100));
                  const barColor = row.color || opts.colorDefault || 'var(--accent)';
                  return (
                    <div key={row.etiqueta} className="an-bar-item">
                      <div className="an-bar-top">
                        <span className="an-bar-name" title={row.etiqueta}>
                          {opts.esDelito && (
                            <DelitoIconSvg delitoNombre={row.etiqueta} colorPin={row.color} size={16} />
                          )}
                          <span>{row.etiqueta}</span>
                        </span>
                        <span className="an-bar-stat">
                          <strong>{row.cantA}</strong>
                          {comp ? (
                            <small> vs {row.cantB}</small>
                          ) : (
                            <small> ({row.pctA}%)</small>
                          )}
                        </span>
                      </div>
                      <div className="an-bar-track">
                        <div className="an-bar-fill" style={{ width: `${wA}%`, background: barColor }} />
                      </div>
                      {comp && (
                        <div className="an-bar-track" style={{ height: 7, opacity: 0.82 }}>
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
  // EMISIÓN DE INFORME PDF EJECUTIVO COMPLETO (RESPETA FILTROS, VISTAS Y COMPARACIÓN)
  // ============================================================================
  const emitirInformePdf = () => {
    if (!actual) return;
    const win = window.open('', '_blank', 'width=1050,height=840');
    if (!win) {
      alert('Habilitá las ventanas emergentes en el navegador para generar el Informe PDF.');
      return;
    }

    const verCuadro = modoVisual === 'AMBOS' || modoVisual === 'SOLO_CUADROS';
    const verGrafico = modoVisual === 'AMBOS' || modoVisual === 'SOLO_GRAFICOS';
    const fechaEmision = new Intl.DateTimeFormat('es-AR', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date());

    const construirSeccionPdf = (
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
          <table>
            <thead>
              <tr>
                <th>Categoría</th>
                <th style="text-align:right">${escaparHtml(comp ? rangosEfectivos.etiquetaA : 'Cantidad')}</th>
                ${
                  comp
                    ? `<th style="text-align:right">${escaparHtml(rangosEfectivos.etiquetaB)}</th><th style="text-align:right">Variación</th>`
                    : `<th style="text-align:right">%</th>`
                }
              </tr>
            </thead>
            <tbody>
              ${comb
                .map(
                  (r) => `
                <tr>
                  <td><strong>${escaparHtml(r.etiqueta)}</strong></td>
                  <td style="text-align:right;font-weight:700">${r.cantA}</td>
                  ${
                    comp
                      ? `<td style="text-align:right">${r.cantB}</td><td style="text-align:right">${r.dif > 0 ? `+${r.dif}` : r.dif}${r.varPct !== null ? ` (${r.varPct > 0 ? '+' : ''}${r.varPct}%)` : ''}</td>`
                      : `<td style="text-align:right">${r.pctA}%</td>`
                  }
                </tr>`
                )
                .join('')}
              <tr style="background:#F1F5F9;font-weight:800">
                <td>TOTAL</td>
                <td style="text-align:right">${tA}</td>
                ${
                  comp
                    ? `<td style="text-align:right">${tB}</td><td style="text-align:right">${tA - tB > 0 ? `+${tA - tB}` : tA - tB}</td>`
                    : `<td style="text-align:right">100%</td>`
                }
              </tr>
            </tbody>
          </table>
        `
        : '';

      const graficoHtml = verGrafico
        ? `
          <div class="chart-box">
            ${
              comp
                ? `<div style="font-size:9.5px;margin-bottom:6px;color:#475569"><strong>Barra color:</strong> ${escaparHtml(rangosEfectivos.etiquetaA)} &nbsp;|&nbsp; <strong>Barra gris:</strong> ${escaparHtml(rangosEfectivos.etiquetaB)}</div>`
                : ''
            }
            ${comb
              .slice(0, 14)
              .map((r) => {
                const wA = r.cantA === 0 ? 2 : Math.max(4, Math.round((r.cantA / maxV) * 100));
                const wB = r.cantB === 0 ? 2 : Math.max(4, Math.round((r.cantB / maxV) * 100));
                const c = r.color || colorBase;
                return `
                  <div class="bar-item">
                    <div class="bar-top">
                      <span title="${escaparHtml(r.etiqueta)}">${escaparHtml(r.etiqueta)}</span>
                      <span><strong>${r.cantA}</strong>${comp ? ` vs ${r.cantB}` : ` (${r.pctA}%)`}</span>
                    </div>
                    <div class="bar-track"><div class="bar-fill" style="width:${wA}%;background:${c}"></div></div>
                    ${comp ? `<div class="bar-track" style="height:6px;margin-top:2px"><div class="bar-fill" style="width:${wB}%;background:#64748B"></div></div>` : ''}
                  </div>
                `;
              })
              .join('')}
          </div>
        `
        : '';

      return `
        <section class="sec-block">
          <h2>${escaparHtml(titulo)}</h2>
          <div class="${verCuadro && verGrafico ? 'two-col' : 'one-col'}">
            ${tablaHtml}
            ${graficoHtml}
          </div>
        </section>
      `;
    };

    const bloquesHtml: string[] = [];

    if (seccionesVisibles.DELITOS) {
      bloquesHtml.push(
        construirSeccionPdf(
          '1. Delitos y Tipificaciones',
          actual.delitosAgrupados,
          comp?.delitosAgrupados,
          '#DC2626'
        )
      );
      bloquesHtml.push(
        construirSeccionPdf(
          '1.b Desglose por Delito y Modus Operandi',
          actual.delitoModus,
          comp?.delitoModus,
          '#B91C1C'
        )
      );
    }
    if (seccionesVisibles.FRANJA) {
      bloquesHtml.push(
        construirSeccionPdf('2. Franja Horaria de Ocurrencia', actual.franjaHoraria, comp?.franjaHoraria, '#0284C7')
      );
    }
    if (seccionesVisibles.LUGAR) {
      bloquesHtml.push(
        construirSeccionPdf('3. Lugar del Hecho (Ámbito Rural / Vía Pública)', actual.lugarHecho, comp?.lugarHecho, '#15803D')
      );
    }
    if (seccionesVisibles.ARMA) {
      bloquesHtml.push(
        construirSeccionPdf('4. Arma Utilizada', actual.armaUtilizada, comp?.armaUtilizada, '#4338CA')
      );
    }
    if (seccionesVisibles.VEHICULO) {
      bloquesHtml.push(
        construirSeccionPdf('5. Vehículo / Medio de Movilidad Utilizado', actual.vehiculoUtilizado, comp?.vehiculoUtilizado, '#D97706')
      );
    }
    if (seccionesVisibles.SUSTRAIDOS) {
      bloquesHtml.push(
        construirSeccionPdf('6. Elementos Sustraídos', actual.elementosSustraidos, comp?.elementosSustraidos, '#BE123C')
      );
    }
    if (seccionesVisibles.MENCIONADOS_EST) {
      bloquesHtml.push(
        construirSeccionPdf(
          '7. Estadística de Mencionados / Causantes (Situación Procesal)',
          actual.mencionados.porSituacion,
          comp?.mencionados.porSituacion,
          '#7C3AED'
        )
      );
    }

    const listadoMencionadosHtml =
      seccionesVisibles.MENCIONADOS_LISTA && mencionadosFiltrados.length > 0
        ? `
        <section class="sec-block">
          <h2>Nómina de Mencionados / Causantes Registrados (${mencionadosFiltrados.length})</h2>
          <table>
            <thead>
              <tr>
                <th>Apellido y Nombre / Alias</th>
                <th>DNI / Edad / Sexo</th>
                <th>Situación Procesal</th>
                <th>Domicilio</th>
                <th>Delito y Jurisdicción</th>
                <th>Fecha / Sumario</th>
              </tr>
            </thead>
            <tbody>
              ${mencionadosFiltrados
                .map(
                  (m) => `
                <tr>
                  <td><strong>${escaparHtml(m.apellido_nombre)}</strong>${m.alias ? `<br/><span style="color:#64748B">Alias: “${escaparHtml(m.alias)}”</span>` : ''}</td>
                  <td>${m.dni ? `DNI ${escaparHtml(m.dni)}` : 'S/DNI'} · ${m.edad ? `${m.edad} años` : 'S/E'} · ${escaparHtml(m.sexo)}</td>
                  <td><strong>${escaparHtml(m.situacion_procesal)}</strong></td>
                  <td>${escaparHtml(m.direccion || '—')}</td>
                  <td>${escaparHtml(m.delito)}<br/><span style="color:#64748B">${escaparHtml(m.jurisdiccion)}</span></td>
                  <td>${escaparHtml(formatFechaHoraAR(m.fecha_hora))}${m.nro_expediente_acta ? `<br/>${escaparHtml(m.nro_expediente_acta)}` : ''}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </section>
      `
        : '';

    const matrizSecuestrosHtml =
      seccionesVisibles.MATRIZ_SECUESTROS && matriz
        ? (() => {
            const conMov = matriz.filas.filter((f) => f.total > 0);
            if (conMov.length === 0) return '';
            return `
              <section class="sec-block">
                <h2>Resumen Operativo y Elementos Secuestrados (${escaparHtml(matriz.etiquetaPeriodo)})</h2>
                <table>
                  <thead>
                    <tr>
                      <th>Bloque</th>
                      <th>Concepto / Rubro</th>
                      <th>Origen</th>
                      <th>Unidad</th>
                      <th style="text-align:right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${conMov
                      .map(
                        (f) => `
                      <tr>
                        <td>${escaparHtml(f.bloque)}</td>
                        <td><strong>${escaparHtml(f.concepto)}</strong> <span style="color:#64748B">(${escaparHtml(f.rubro)})</span></td>
                        <td>${escaparHtml(f.origen || '—')}</td>
                        <td>${escaparHtml(f.unidad_codigo)}</td>
                        <td style="text-align:right;font-weight:700">${formatNumberAR(f.total, f.tipo_dato)}</td>
                      </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </section>
            `;
          })()
        : '';

    const depSelNombre = dependenciaId
      ? catalogos.dependencias.find((d) => String(d.id) === dependenciaId)?.nombre || 'Filtrada'
      : 'Todas las Dependencias';

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${escaparHtml(tituloPdf)}</title>
  <style>
    @page { size: A4 portrait; margin: 11mm 13mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: 'Segoe UI', system-ui, sans-serif; color: #0F172A; margin: 0; font-size: 10.5px; line-height: 1.38; background: #FFF; }
    .no-print { background: #14532D; color: #FFF; padding: 10px 16px; border-radius: 6px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; }
    .no-print button { background: #FFF; color: #14532D; border: 0; padding: 7px 14px; border-radius: 5px; font-weight: 700; cursor: pointer; }
    @media print { .no-print { display: none !important; } }
    .head { display: flex; justify-content: space-between; align-items: center; gap: 14px; padding-bottom: 10px; border-bottom: 2.5px solid #14532D; margin-bottom: 12px; }
    .head-left { display: flex; align-items: center; gap: 12px; }
    .head-left img { width: 52px; height: 52px; object-fit: contain; }
    .head-left small { display: block; font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #166534; letter-spacing: 0.05em; }
    .head-left h1 { margin: 2px 0 0; font-size: 15px; color: #0F172A; }
    .head-right { text-align: right; font-size: 9.5px; color: #475569; }
    .meta-band { background: #F1F5F9; border: 1px solid #CBD5E1; border-radius: 6px; padding: 7px 11px; margin-bottom: 12px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
    .kpi-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
    .kpi-box { min-width: 0; overflow-wrap: anywhere; }
    .kpi-box { border: 1px solid #CBD5E1; border-radius: 7px; padding: 8px 10px; background: #F8FAFC; }
    .kpi-box span { display: block; font-size: 9px; font-weight: 700; text-transform: uppercase; color: #64748B; }
    .kpi-box strong { display: block; font-size: 18px; font-weight: 800; margin-top: 2px; }
    .kpi-box small { font-size: 9px; color: #166534; font-weight: 600; }
    .sec-block { margin-bottom: 16px; page-break-inside: avoid; }
    h2 { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.04em; color: #14532D; border-bottom: 1px solid #CBD5E1; padding-bottom: 4px; margin: 0 0 9px; }
    html, body { width: 100%; max-width: 100%; overflow-x: hidden; }
    .two-col { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; align-items: start; }
    .two-col > * { min-width: 0; max-width: 100%; }
    .one-col { display: block; width: 100%; }
    table { width: 100%; max-width: 100%; border-collapse: collapse; font-size: 9.4px; table-layout: fixed; }
    th, td { border: 1px solid #CBD5E1; padding: 4px 5.5px; text-align: left; vertical-align: top; overflow-wrap: anywhere; word-break: break-word; }
    th { background: #F1F5F9; font-weight: 700; text-transform: uppercase; font-size: 9px; color: #1E293B; }
    .chart-box { border: 1px solid #E2E8F0; border-radius: 7px; padding: 8px 10px; background: #FFFFFF; min-width: 0; max-width: 100%; overflow: hidden; }
    .bar-item { margin-bottom: 7px; min-width: 0; }
    .bar-top { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; font-size: 9px; margin-bottom: 2px; min-width: 0; }
    .bar-top > span:first-child { flex: 1 1 0%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bar-top > span:last-child { flex-shrink: 0; white-space: nowrap; }
    .bar-track { width: 100%; height: 9px; background: #F1F5F9; border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; }
    .notes { border: 1px solid #CBD5E1; background: #F8FAFC; border-radius: 7px; padding: 9px 11px; white-space: pre-line; margin-bottom: 14px; }
    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 30px; page-break-inside: avoid; text-align: center; font-size: 9.5px; color: #475569; }
    .sig-ln { border-top: 1px solid #64748B; padding-top: 5px; margin-top: 32px; }
  </style>
</head>
<body>
  <div class="no-print">
    <span>Informe listo — elegí <strong>"Guardar como PDF"</strong> en el diálogo de impresión</span>
    <button onclick="window.print()">Guardar / Imprimir PDF</button>
  </div>

  <header class="head">
    <div class="head-left">
      <img src="/escudo-dgdrya.webp" alt="DGDRyA" />
      <div>
        <small>Policía de Tucumán · Dirección General de Delitos Rurales y Ambientales</small>
        <h1>${escaparHtml(tituloPdf)}</h1>
      </div>
    </div>
    <div class="head-right">
      <div><strong>Fecha de emisión:</strong> ${escaparHtml(fechaEmision)}</div>
      <div><strong>Destinatario:</strong> ${escaparHtml(destinatarioPdf)}</div>
    </div>
  </header>

  <div class="meta-band">
    <div><strong>Período analizado:</strong> ${escaparHtml(rangosEfectivos.etiquetaA)}${comp ? ` &nbsp;vs&nbsp; <strong>Comparado con:</strong> ${escaparHtml(rangosEfectivos.etiquetaB)}` : ''}</div>
    <div><strong>Dependencia:</strong> ${escaparHtml(depSelNombre)}${filtrosIniciales?.etiquetaZona ? ` · ${escaparHtml(filtrosIniciales.etiquetaZona)}` : ''}</div>
  </div>

  <div class="kpi-row">
    <div class="kpi-box">
      <span>Total registros</span>
      <strong>${actual.kpis.total}${comp ? ` (vs ${comp.kpis.total})` : ''}</strong>
      <small>${actual.kpis.procedimientos} proc. · ${actual.kpis.hechos} hechos</small>
    </div>
    <div class="kpi-box">
      <span>Esclarecimiento</span>
      <strong>${actual.kpis.tasaEsclarecimiento}%${comp ? ` (vs ${comp.kpis.tasaEsclarecimiento}%)` : ''}</strong>
      <small>${actual.kpis.esclarecidos} resueltos · ${actual.kpis.enInvestigacion} en inv.</small>
    </div>
    <div class="kpi-box">
      <span>Mencionados / Causantes</span>
      <strong>${actual.kpis.totalMencionados}${comp ? ` (vs ${comp.kpis.totalMencionados})` : ''}</strong>
      <small>Personas registradas en hechos</small>
    </div>
    <div class="kpi-box">
      <span>Ítems sustraídos</span>
      <strong>${actual.kpis.totalElementosSustraidos}${comp ? ` (vs ${comp.kpis.totalElementosSustraidos})` : ''}</strong>
      <small>Rubros denunciados como sustraídos</small>
    </div>
  </div>

  ${conclusionesPdf.trim() ? `<section class="sec-block"><h2>Conclusiones y Apreciación de Inteligencia</h2><div class="notes">${escaparHtml(conclusionesPdf.trim())}</div></section>` : ''}

  ${bloquesHtml.join('')}
  ${listadoMencionadosHtml}
  ${matrizSecuestrosHtml}

  <div class="sigs">
    <div><div class="sig-ln">Firma y Aclaración — Sección Análisis Estadístico DGDRyA</div></div>
    <div><div class="sig-ln">V° B° — Jefatura Dirección General</div></div>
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
    <div style={{ display: 'grid', gap: 16 }}>
      {/* BARRA SUPERIOR DE FILTROS, COMPARADOR DE PERÍODOS Y CONTROLES DE VISTA */}
      <div className="panel" style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          {/* SELECTOR: CUADROS + GRÁFICOS | SOLO CUADROS | SOLO GRÁFICOS */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <div className="segmented" role="group" aria-label="Formato de visualización">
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
              title="Comparar dos semanas, meses, años o rangos de fechas"
            >
              <GitCompare size={15} aria-hidden="true" />
              {modoComparar ? 'Comparando períodos' : 'Comparar períodos'}
            </button>

            <button
              type="button"
              className={`btn sm${mostrarConfigSecciones ? ' active' : ''}`}
              onClick={() => setMostrarConfigSecciones((v) => !v)}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Mostrar / ocultar cuadros
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn ghost sm"
              onClick={limpiarFiltros}
              title="Restablecer filtros"
            >
              <RotateCcw size={14} aria-hidden="true" />
              Limpiar
            </button>
            <button
              type="button"
              className="btn sm"
              onClick={() => setMostrarConfigPdf((v) => !v)}
            >
              Opciones PDF
            </button>
            <button
              type="button"
              className="btn primary sm"
              onClick={emitirInformePdf}
              disabled={!actual}
            >
              <FileDown size={15} aria-hidden="true" />
              Emitir Informe PDF
            </button>
          </div>
        </div>

        {/* PÍLDORAS PARA ENCENDER / APAGAR CUADROS Y LISTADO DE MENCIONADOS */}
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
              Elegí qué cuadros y listados mostrar en pantalla y en el Informe PDF:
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

        {/* PANEL OPCIONAL PARA TÍTULO Y CONCLUSIONES DEL INFORME PDF */}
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
                <input
                  type="text"
                  value={tituloPdf}
                  onChange={(e) => setTituloPdf(e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">Destinatario / Superioridad</span>
                <input
                  type="text"
                  value={destinatarioPdf}
                  onChange={(e) => setDestinatarioPdf(e.target.value)}
                />
              </label>
              <label className="field span-all">
                <span className="field-label">Conclusiones u observaciones para incluir en el PDF</span>
                <textarea
                  rows={2}
                  placeholder="Escribí apreciaciones operativas, variaciones relevantes o recomendaciones de patrullaje…"
                  value={conclusionesPdf}
                  onChange={(e) => setConclusionesPdf(e.target.value)}
                />
              </label>
            </div>
          </div>
        )}

        {/* FILTROS GENERALES */}
        <div className="form-grid cols-4">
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
            <span className="field-label">Jurisdicción / Comisaría</span>
            <select value={jurisdiccionId} onChange={(e) => setJurisdiccionId(e.target.value)}>
              <option value="">
                {jurisdiccionIdsMapa ? 'Zona filtrada desde el mapa' : 'Todas las jurisdicciones'}
              </option>
              {catalogos.jurisdicciones.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.nombre}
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

        {/* SELECTOR DE FECHAS O COMPARADOR DE SEMANAS / MESES / AÑOS */}
        {!modoComparar ? (
          <div className="form-grid cols-4" style={{ alignItems: 'end' }}>
            <label className="field">
              <span className="field-label">Fecha desde</span>
              <input
                type="date"
                value={fechaDesdeSimple}
                onChange={(e) => setFechaDesdeSimple(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field-label">Fecha hasta</span>
              <input
                type="date"
                value={fechaHastaSimple}
                onChange={(e) => setFechaHastaSimple(e.target.value)}
              />
            </label>
            <div className="field span-2">
              <span className="field-hint" style={{ margin: 0 }}>
                <CalendarRange size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 5 }} />
                Mostrando: <strong>{rangosEfectivos.etiquetaA}</strong>. Activá <strong>«Comparar períodos»</strong> para contrastar semanas, meses o años.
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
                Modo Comparativo: Período A vs Período B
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
                  <span className="field-label">Mes A (Principal)</span>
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
                  <span className="field-label">Semana A (Principal)</span>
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
                  <span className="field-label">Año A (Principal)</span>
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

      {/* INDICADORES CLAVE (CON COMPARACIÓN AUTOMÁTICA SI ESTÁ ACTIVA) */}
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

      {cargando && !actual ? (
        <div className="panel" style={{ textAlign: 'center', padding: 32, color: 'var(--text-2)' }}>
          Calculando cuadros estadísticos y gráficos…
        </div>
      ) : (
        actual && (
          <div className="form-grid">
            {/* 1. DELITO Y MODUS OPERANDI */}
            {seccionesVisibles.DELITOS && (
              <>
                {renderBloqueEstadistico({
                  titulo: 'Delito cometido / Tipificación',
                  subtitulo: 'Distribución de hechos y procedimientos según figura penal o contravencional',
                  icono: <ShieldAlert size={18} aria-hidden="true" />,
                  serieA: actual.delitosAgrupados,
                  serieB: comp?.delitosAgrupados,
                  colorDefault: '#DC2626',
                  esDelito: true,
                })}
                {renderBloqueEstadistico({
                  titulo: 'Delito y Modus Operandi',
                  subtitulo: 'Modalidad comisiva específica registrada al cargar en el mapa',
                  icono: <Layers size={18} aria-hidden="true" />,
                  serieA: actual.delitoModus,
                  serieB: comp?.delitoModus,
                  colorDefault: '#B91C1C',
                  esDelito: true,
                })}
              </>
            )}

            {/* 2. FRANJA HORARIA */}
            {seccionesVisibles.FRANJA &&
              renderBloqueEstadistico({
                titulo: 'Franja horaria del hecho',
                subtitulo: 'Concentración horaria (Madrugada, Mañana, Tarde y Noche)',
                icono: <Clock size={18} aria-hidden="true" />,
                serieA: actual.franjaHoraria,
                serieB: comp?.franjaHoraria,
                colorDefault: '#0284C7',
              })}

            {/* 3. LUGAR DEL HECHO */}
            {seccionesVisibles.LUGAR &&
              renderBloqueEstadistico({
                titulo: 'Lugar del hecho (Ámbito de ocurrencia)',
                subtitulo: 'Fincas, campo abierto, rutas, vía pública o establecimientos rurales',
                icono: <MapPin size={18} aria-hidden="true" />,
                serieA: actual.lugarHecho,
                serieB: comp?.lugarHecho,
                colorDefault: '#15803D',
              })}

            {/* 4. ARMA UTILIZADA */}
            {seccionesVisibles.ARMA &&
              renderBloqueEstadistico({
                titulo: 'Arma utilizada',
                subtitulo: 'Presencia y tipo de armamento empleado en los hechos registrados',
                icono: <ShieldAlert size={18} aria-hidden="true" />,
                serieA: actual.armaUtilizada,
                serieB: comp?.armaUtilizada,
                colorDefault: '#4338CA',
              })}

            {/* 5. VEHÍCULO UTILIZADO */}
            {seccionesVisibles.VEHICULO &&
              renderBloqueEstadistico({
                titulo: 'Vehículo o medio utilizado',
                subtitulo: 'Medios de movilidad empleados por los autores (automotor, moto, equino, a pie)',
                icono: <Truck size={18} aria-hidden="true" />,
                serieA: actual.vehiculoUtilizado,
                serieB: comp?.vehiculoUtilizado,
                colorDefault: '#D97706',
              })}

            {/* 6. ELEMENTOS SUSTRAÍDOS */}
            {seccionesVisibles.SUSTRAIDOS &&
              renderBloqueEstadistico({
                titulo: 'Elementos sustraídos',
                subtitulo: 'Ganado, agroquímicos, maquinaria, aberturas y bienes rurales denunciados',
                icono: <Package size={18} aria-hidden="true" />,
                serieA: actual.elementosSustraidos,
                serieB: comp?.elementosSustraidos,
                colorDefault: '#BE123C',
              })}

            {/* 7. ESTADÍSTICA DE MENCIONADOS (SITUACIÓN / SEXO / EDAD) */}
            {seccionesVisibles.MENCIONADOS_EST && (
              <div className="span-all" style={{ display: 'grid', gap: 10 }}>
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

                {subTabMencionados === 'SITUACION' &&
                  renderBloqueEstadistico({
                    titulo: 'Datos del mencionado — Situación procesal',
                    subtitulo: 'Demorados, procesales, contravencionales y pedidos de captura',
                    icono: <UserCheck size={18} aria-hidden="true" />,
                    serieA: actual.mencionados.porSituacion,
                    serieB: comp?.mencionados.porSituacion,
                    colorDefault: '#7C3AED',
                  })}

                {subTabMencionados === 'SEXO' &&
                  renderBloqueEstadistico({
                    titulo: 'Datos del mencionado — Distribución por sexo',
                    subtitulo: 'Clasificación demográfica de causantes e involucrados',
                    icono: <Users size={18} aria-hidden="true" />,
                    serieA: actual.mencionados.porSexo,
                    serieB: comp?.mencionados.porSexo,
                    colorDefault: '#0D9488',
                  })}

                {subTabMencionados === 'EDAD' &&
                  renderBloqueEstadistico({
                    titulo: 'Datos del mencionado — Rango etario',
                    subtitulo: 'Franjas de edad de las personas mencionadas',
                    icono: <Users size={18} aria-hidden="true" />,
                    serieA: actual.mencionados.porRangoEdad,
                    serieB: comp?.mencionados.porRangoEdad,
                    colorDefault: '#2563EB',
                  })}
              </div>
            )}

            {/* 8. LISTADO NOMINAL DE MENCIONADOS (OCULTABLE EN 1 CLIC) */}
            {seccionesVisibles.MENCIONADOS_LISTA && (
              <section className="panel flush span-all">
                <div className="panel-heading" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Users size={18} aria-hidden="true" />
                      <span>Listado de mencionados / causantes cargados ({mencionadosFiltrados.length})</span>
                    </h2>
                    <p>Datos filiatorios, alias, situación procesal y hecho vinculado</p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div className="input-icon" style={{ width: 'min(260px, 60vw)' }}>
                      <Search size={15} aria-hidden="true" />
                      <input
                        type="search"
                        placeholder="Buscar por nombre, alias, DNI o delito…"
                        value={busquedaMencionado}
                        onChange={(e) => setBusquedaMencionado(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => toggleSeccion('MENCIONADOS_LISTA')}
                      title="Ocultar este listado en pantalla y en el PDF"
                    >
                      <EyeOff size={15} aria-hidden="true" />
                      Ocultar listado
                    </button>
                  </div>
                </div>

                {mencionadosFiltrados.length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-2)', fontSize: '0.85rem' }}>
                    No hay personas mencionadas registradas para este período o filtro.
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

            {/* 9. RESUMEN DE SECUESTROS OPERATIVOS (MATRIZ DGDRyA) */}
            {seccionesVisibles.MATRIZ_SECUESTROS && matriz && (
              <section className="panel flush span-all">
                <div className="panel-heading">
                  <div>
                    <h2>Elementos secuestrados y operatividad ({matriz.etiquetaPeriodo})</h2>
                    <p>Consolidado cuantificado de secuestros, allanamientos, vehículos y animales</p>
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
