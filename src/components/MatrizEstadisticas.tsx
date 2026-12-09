import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { FileSpreadsheet, Download, Search, AlertCircle, TableProperties, BarChart3 } from 'lucide-react';
import {
  CatalogosPayload,
  FilaMatrizMensual,
  MatrizMensualResponse,
} from '../types/domain';
import { api } from '../services/api';
import { formatNumberAR } from '../utils/formatters';
import { CountUp } from './Motion';
import {
  FiltrosInicialesEstadistica,
  TableroEstadisticaDelictual,
} from './TableroEstadisticaDelictual';

interface Props {
  catalogos: CatalogosPayload;
  refreshTrigger: number;
  filtrosIniciales?: FiltrosInicialesEstadistica;
}

export const MatrizEstadisticas: React.FC<Props> = ({
  catalogos,
  refreshTrigger,
  filtrosIniciales,
}) => {
  const [vistaModulo, setVistaModulo] = useState<'DELICTUAL' | 'PLANILLA'>('DELICTUAL');
  const [modoPeriodo, setModoPeriodo] = useState<'CICLO_NOV_OCT' | 'CALENDARIO'>('CICLO_NOV_OCT');
  const [anioBase, setAnioBase] = useState<number>(2025); // Ciclo Nov 2025 – Oct 2026 por defecto
  const [dependenciaId, setDependenciaId] = useState<string>('');
  const [alcanceVista, setAlcanceVista] = useState<'INTEGRAL' | 'SOLO_SECUESTROS'>('INTEGRAL');
  const [incluirSinMovimiento, setIncluirSinMovimiento] = useState<boolean>(false);
  const [filtroTexto, setFiltroTexto] = useState<string>('');

  const [matriz, setMatriz] = useState<MatrizMensualResponse | null>(null);
  const [cargando, setCargando] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const cargarMatriz = async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await api.obtenerMatrizMensual({
        modo: modoPeriodo,
        anio: anioBase,
        dependencia_id: dependenciaId || undefined,
        incluir_sin_movimiento: incluirSinMovimiento,
      });
      setMatriz(data);
    } catch (err: any) {
      setError(err.message || 'No se pudo obtener la matriz estadística.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarMatriz();
  }, [modoPeriodo, anioBase, dependenciaId, incluirSinMovimiento, refreshTrigger]);

  // Ajustar año sugerido al alternar modo
  const handleCambiarModo = (nuevoModo: 'CICLO_NOV_OCT' | 'CALENDARIO') => {
    setModoPeriodo(nuevoModo);
    if (nuevoModo === 'CALENDARIO' && anioBase === 2025) {
      setAnioBase(2026);
    } else if (nuevoModo === 'CICLO_NOV_OCT' && anioBase === 2026) {
      // Mantiene 2025 o 2026 según prefiera el usuario; dejamos 2025 si viene de calendario 2026? Mejor mantener elección explícita o 2025.
    }
  };

  const filasFiltradas = useMemo(() => {
    if (!matriz) return [];
    return matriz.filas.filter((f) => {
      if (alcanceVista === 'SOLO_SECUESTROS' && f.bloque !== 'SECUESTROS') return false;
      if (filtroTexto.trim()) {
        const q = filtroTexto.trim().toLowerCase();
        return (
          f.rubro.toLowerCase().includes(q) ||
          f.concepto.toLowerCase().includes(q) ||
          f.unidad_codigo.toLowerCase().includes(q) ||
          f.origen.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [matriz, alcanceVista, filtroTexto]);

  // Agrupar visualmente por Rubro manteniendo el orden
  const gruposPorRubro = useMemo(() => {
    const groups: Array<{ rubro: string; bloque: string; filas: FilaMatrizMensual[] }> = [];
    for (const fila of filasFiltradas) {
      const last = groups[groups.length - 1];
      if (last && last.rubro === fila.rubro) {
        last.filas.push(fila);
      } else {
        groups.push({ rubro: fila.rubro, bloque: fila.bloque, filas: [fila] });
      }
    }
    return groups;
  }, [filasFiltradas]);

  // Exportar a Excel (.xlsx)
  const exportarExcel = () => {
    if (!matriz) return;

    const aoa: Array<Array<string | number>> = [];
    aoa.push(['DIRECCIÓN GENERAL DE DELITOS RURALES Y AMBIENTALES (DGDRyA) - POLICÍA DE TUCUMÁN']);
    aoa.push(['MATRIZ ESTADÍSTICA MENSUAL OFICIAL (CÁLCULO EXCLUSIVO SOBRE PROCEDIMIENTOS REALIZADOS)']);
    aoa.push([`Período: ${matriz.etiquetaPeriodo}`, '', `Dependencia: ${matriz.dependenciaNombre}`]);
    aoa.push([]);

    const headerRow = [
      'BLOQUE',
      'RUBRO',
      'SUBCATEGORÍA / CONCEPTO',
      'ORIGEN',
      'UNIDAD',
      ...matriz.meses.map((m) => m.etiqueta),
      'TOTAL PERÍODO',
    ];
    aoa.push(headerRow);

    for (const fila of filasFiltradas) {
      aoa.push([
        fila.bloque,
        fila.rubro,
        fila.concepto,
        fila.origen,
        `${fila.unidad_codigo} (${fila.unidad_nombre})`,
        ...matriz.meses.map((m) => Number(fila.valoresMensuales[m.key] || 0)),
        Number(fila.total || 0),
      ]);
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 16 },
      { wch: 30 },
      { wch: 36 },
      { wch: 20 },
      { wch: 22 },
      ...matriz.meses.map(() => ({ wch: 10 })),
      { wch: 15 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Matriz Mensual DGDRyA');

    const slugPeriodo =
      modoPeriodo === 'CICLO_NOV_OCT' ? `Ciclo_${anioBase}_${anioBase + 1}` : `Calendario_${anioBase}`;
    XLSX.writeFile(wb, `DGDRyA_Estadisticas_${slugPeriodo}.xlsx`);
  };

  // Exportar a CSV (.csv con BOM UTF-8 compatible con Excel en Español Argentina)
  const exportarCSV = () => {
    if (!matriz) return;

    const escapeCsv = (val: string | number): string => {
      const s = String(val ?? '');
      if (s.includes(';') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const lines: string[] = [];
    lines.push(
      [
        'DIRECCION GENERAL DE DELITOS RURALES Y AMBIENTALES (DGDRyA)',
        matriz.etiquetaPeriodo,
        matriz.dependenciaNombre,
      ]
        .map(escapeCsv)
        .join(';')
    );

    const headers = [
      'BLOQUE',
      'RUBRO',
      'SUBCATEGORIA_CONCEPTO',
      'ORIGEN',
      'UNIDAD_CODIGO',
      'UNIDAD_NOMBRE',
      ...matriz.meses.map((m) => m.etiqueta),
      'TOTAL',
    ];
    lines.push(headers.map(escapeCsv).join(';'));

    for (const fila of filasFiltradas) {
      const row = [
        fila.bloque,
        fila.rubro,
        fila.concepto,
        fila.origen,
        fila.unidad_codigo,
        fila.unidad_nombre,
        ...matriz.meses.map((m) =>
          String(fila.valoresMensuales[m.key] || 0).replace('.', ',')
        ),
        String(fila.total || 0).replace('.', ','),
      ];
      lines.push(row.map(escapeCsv).join(';'));
    }

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slugPeriodo =
      modoPeriodo === 'CICLO_NOV_OCT' ? `Ciclo_${anioBase}_${anioBase + 1}` : `Calendario_${anioBase}`;
    link.href = url;
    link.setAttribute('download', `DGDRyA_Estadisticas_${slugPeriodo}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const sinFilas = !matriz || filasFiltradas.length === 0;
  const kpis = matriz
    ? [
        { label: 'Procedimientos', value: matriz.resumenTarjetas.totalProcedimientos },
        { label: 'Causas penales', value: matriz.resumenTarjetas.totalCausas },
        { label: 'Infracciones', value: matriz.resumenTarjetas.totalInfracciones },
        { label: 'Ley 26.735', value: matriz.resumenTarjetas.totalLey26735 },
        { label: 'Allanamientos positivos', value: matriz.resumenTarjetas.totalAllanamientosPositivos },
        { label: 'Personas', value: matriz.resumenTarjetas.totalPersonasAfectadas },
        { label: 'Vehículos', value: matriz.resumenTarjetas.totalVehiculosSecuestrados },
        { label: 'Animales secuestrados o rescatados', value: matriz.resumenTarjetas.totalAnimalesSecuestradosRescatados },
      ]
    : [];

  return (
    <div className="page-stack">
      <div className="page-title">
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <h1>Centro estadístico e informes</h1>
            {filtrosIniciales?.etiquetaZona && vistaModulo === 'DELICTUAL' && (
              <span className="tag ok">{filtrosIniciales.etiquetaZona}</span>
            )}
          </div>
          <p>
            {vistaModulo === 'DELICTUAL'
              ? 'Cuadros dinámicos interactivos, gráficos en barra, comparador de períodos e Informe Ejecutivo PDF alimentados por el Mapa Operativo.'
              : 'Planilla operativa oficial calculada sobre procedimientos realizados. Cada unidad de medida va en su propia fila sin mezclar magnitudes.'}
          </p>
        </div>
        <div className="actions">
          <div className="segmented" role="tablist" aria-label="Tipo de estadística">
            <button
              type="button"
              aria-pressed={vistaModulo === 'DELICTUAL'}
              onClick={() => setVistaModulo('DELICTUAL')}
            >
              <BarChart3 size={16} aria-hidden="true" />
              Estadística delictual e Informe PDF
            </button>
            <button
              type="button"
              aria-pressed={vistaModulo === 'PLANILLA'}
              onClick={() => setVistaModulo('PLANILLA')}
            >
              <FileSpreadsheet size={16} aria-hidden="true" />
              Planilla operativa (Excel)
            </button>
          </div>

          {vistaModulo === 'PLANILLA' && (
            <>
              <button type="button" className="btn" onClick={exportarExcel} disabled={sinFilas}>
                <FileSpreadsheet size={16} aria-hidden="true" />
                Exportar Excel
              </button>
              <button type="button" className="btn" onClick={exportarCSV} disabled={sinFilas}>
                <Download size={16} aria-hidden="true" />
                Exportar CSV
              </button>
            </>
          )}
        </div>
      </div>

      {vistaModulo === 'DELICTUAL' ? (
        <TableroEstadisticaDelictual
          catalogos={catalogos}
          refreshTrigger={refreshTrigger}
          filtrosIniciales={filtrosIniciales}
        />
      ) : (
        <>
      <div className="panel">
        <div className="matriz-filtros">
          <div className="field">
            <span className="field-label" id="periodo-label">
              Período
            </span>
            <div className="segmented" role="group" aria-labelledby="periodo-label">
              <button
                type="button"
                aria-pressed={modoPeriodo === 'CICLO_NOV_OCT'}
                onClick={() => handleCambiarModo('CICLO_NOV_OCT')}
              >
                Ciclo nov–oct
              </button>
              <button type="button" aria-pressed={modoPeriodo === 'CALENDARIO'} onClick={() => handleCambiarModo('CALENDARIO')}>
                Año calendario
              </button>
            </div>
          </div>
          <label className="field">
            <span className="field-label">{modoPeriodo === 'CICLO_NOV_OCT' ? 'Ciclo' : 'Año'}</span>
            <select value={anioBase} onChange={(e) => setAnioBase(Number(e.target.value))}>
              {modoPeriodo === 'CICLO_NOV_OCT' ? (
                <>
                  <option value={2026}>Nov 2026 – oct 2027 (en curso)</option>
                  <option value={2025}>Nov 2025 – oct 2026 (completo)</option>
                  <option value={2024}>Nov 2024 – oct 2025</option>
                  <option value={2023}>Nov 2023 – oct 2024</option>
                </>
              ) : (
                <>
                  <option value={2027}>2027</option>
                  <option value={2026}>2026</option>
                  <option value={2025}>2025</option>
                  <option value={2024}>2024</option>
                  <option value={2023}>2023</option>
                </>
              )}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Dependencia</span>
            <select value={dependenciaId} onChange={(e) => setDependenciaId(e.target.value)}>
              <option value="">Todas (total DGDRyA)</option>
              {catalogos.dependencias.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </label>
          <div className="field">
            <span className="field-label" id="vista-label">
              Vista
            </span>
            <div className="segmented" role="group" aria-labelledby="vista-label">
              <button type="button" aria-pressed={alcanceVista === 'INTEGRAL'} onClick={() => setAlcanceVista('INTEGRAL')}>
                Planilla integral
              </button>
              <button
                type="button"
                aria-pressed={alcanceVista === 'SOLO_SECUESTROS'}
                onClick={() => setAlcanceVista('SOLO_SECUESTROS')}
              >
                Solo secuestros
              </button>
            </div>
          </div>
          <label className="field">
            <span className="field-label">Filtrar rubro o unidad</span>
            <span className="input-icon">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                placeholder="Carne, KG, forestal"
                value={filtroTexto}
                onChange={(e) => setFiltroTexto(e.target.value)}
              />
            </span>
          </label>
        </div>
        <label className="check-field" style={{ marginTop: 12 }}>
          <input type="checkbox" checked={incluirSinMovimiento} onChange={(e) => setIncluirSinMovimiento(e.target.checked)} />
          Mostrar también las categorías sin movimiento en el período
        </label>
      </div>

      {error && (
        <div className="error-box" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
          <button type="button" className="btn sm" onClick={cargarMatriz}>
            Reintentar
          </button>
        </div>
      )}

      {!matriz ? (
        !error && (
          <>
            <span className="skeleton skeleton-band" aria-hidden="true" />
            <span className="skeleton skeleton-block" aria-busy="true" aria-label="Calculando la matriz" />
          </>
        )
      ) : (
        <>
          <div className="kpi-band matriz-kpis">
            {kpis.map((k) => (
              <div key={k.label} className="kpi">
                <span className="kpi-label">{k.label}</span>
                <span className="kpi-value">
                  <CountUp value={k.value} />
                </span>
              </div>
            ))}
          </div>

          <div className="panel flush">
            <div className="panel-heading">
              <div>
                <h2>{matriz.etiquetaPeriodo}</h2>
                <p>{matriz.dependenciaNombre}</p>
              </div>
              <span className="libro-count" aria-live="polite">
                {cargando ? 'Calculando…' : `${filasFiltradas.length} ${filasFiltradas.length === 1 ? 'fila' : 'filas'}`}
              </span>
            </div>

            {gruposPorRubro.length === 0 ? (
              <div className="empty-state" style={{ border: 0, borderRadius: 0 }}>
                <TableProperties size={28} aria-hidden="true" />
                <strong>Sin movimientos en el período</strong>
                <span>Elegí otro ciclo o mostrá también las categorías sin movimiento.</span>
              </div>
            ) : (
              <div className="table-wrap matriz-tabla">
                <table className="data-table matriz-table">
                  <thead>
                    <tr>
                      <th scope="col">Subcategoría o concepto</th>
                      <th scope="col">Origen</th>
                      <th scope="col">Unidad</th>
                      {matriz.meses.map((m) => (
                        <th key={m.key} scope="col" className="num" title={m.nombreLargo}>
                          {m.etiqueta}
                        </th>
                      ))}
                      <th scope="col" className="num total">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {gruposPorRubro.map((grupo) => (
                      <React.Fragment key={`${grupo.bloque}-${grupo.rubro}`}>
                        <tr className="group-row">
                          <th scope="colgroup" colSpan={matriz.meses.length + 4}>
                            {grupo.rubro}
                          </th>
                        </tr>
                        {grupo.filas.map((fila) => (
                          <tr key={fila.id}>
                            <th scope="row">{fila.concepto}</th>
                            <td style={{ whiteSpace: 'nowrap' }}>{fila.origen}</td>
                            <td>
                              <span className="tag" title={fila.unidad_nombre}>
                                {fila.unidad_codigo}
                              </span>
                            </td>
                            {matriz.meses.map((m) => {
                              const val = fila.valoresMensuales[m.key] || 0;
                              return (
                                <td key={m.key} className={`num${val > 0 ? ' con-valor' : ' cero'}`}>
                                  {val > 0 ? formatNumberAR(val, fila.tipo_dato) : '0'}
                                </td>
                              );
                            })}
                            <td className="num total">{formatNumberAR(fila.total, fila.tipo_dato)}</td>
                          </tr>
                        ))}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
};
