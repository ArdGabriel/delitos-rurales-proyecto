import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Download,
  Calendar,
  Building2,
  Info,
  Filter,
} from 'lucide-react';
import {
  CatalogosPayload,
  FilaMatrizMensual,
  MatrizMensualResponse,
} from '../types/domain';
import { api } from '../services/api';
import { formatNumberAR } from '../utils/formatters';

interface Props {
  catalogos: CatalogosPayload;
  refreshTrigger: number;
}

export const MatrizEstadisticas: React.FC<Props> = ({ catalogos, refreshTrigger }) => {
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

  return (
    <div className="h-full overflow-y-auto bg-slate-100 p-4 sm:p-6">
      <div className="max-w-[1440px] mx-auto space-y-4">
        {/* Cabecera y Botones de Exportación */}
        <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Planilla Matriz Estadística Mensual Oficial — DGDRyA
            </h1>
            <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              Calculada exclusivamente sobre <strong className="text-slate-800">Procedimientos Realizados</strong>, desglosando cada unidad de medida sin mezclar magnitudes (KG, CAJA, MEDIA_RES, M3, LT, UNID).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportarExcel}
              disabled={!matriz || filasFiltradas.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded shadow-sm disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Exportar Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={exportarCSV}
              disabled={!matriz || filasFiltradas.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded shadow-sm disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-slate-700" />
              Exportar CSV (.csv)
            </button>
          </div>
        </div>

        {/* Barra de Filtros de Período y Dependencia */}
        <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3.5 items-end">
          {/* Tipo de Período */}
          <div className="xl:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-blue-700" />
              Modalidad de Período Anual
            </label>
            <div className="grid grid-cols-2 rounded border border-slate-300 overflow-hidden">
              <button
                type="button"
                onClick={() => handleCambiarModo('CICLO_NOV_OCT')}
                className={`py-1.5 px-2 text-xs font-semibold ${
                  modoPeriodo === 'CICLO_NOV_OCT'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Ciclo Nov – Oct
              </button>
              <button
                type="button"
                onClick={() => handleCambiarModo('CALENDARIO')}
                className={`py-1.5 px-2 text-xs font-semibold border-l border-slate-300 ${
                  modoPeriodo === 'CALENDARIO'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Año Calendario
              </button>
            </div>
          </div>

          {/* Selector de Año / Ciclo */}
          <div className="xl:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {modoPeriodo === 'CICLO_NOV_OCT' ? 'Ciclo Estadístico' : 'Año'}
            </label>
            <select
              value={anioBase}
              onChange={(e) => setAnioBase(Number(e.target.value))}
              className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-semibold text-slate-900"
            >
              {modoPeriodo === 'CICLO_NOV_OCT' ? (
                <>
                  <option value={2026}>Nov 2026 – Oct 2027 (En curso)</option>
                  <option value={2025}>Nov 2025 – Oct 2026 (Completo)</option>
                  <option value={2024}>Nov 2024 – Oct 2025</option>
                  <option value={2023}>Nov 2023 – Oct 2024</option>
                </>
              ) : (
                <>
                  <option value={2027}>Año 2027</option>
                  <option value={2026}>Año 2026</option>
                  <option value={2025}>Año 2025</option>
                  <option value={2024}>Año 2024</option>
                  <option value={2023}>Año 2023</option>
                </>
              )}
            </select>
          </div>

          {/* Dependencia */}
          <div className="xl:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-blue-700" />
              Dependencia Policial
            </label>
            <select
              value={dependenciaId}
              onChange={(e) => setDependenciaId(e.target.value)}
              className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">Todas las Dependencias (Total DGDRyA)</option>
              {catalogos.dependencias.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Alcance de Bloques */}
          <div className="xl:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Vista de Matriz</label>
            <select
              value={alcanceVista}
              onChange={(e) => setAlcanceVista(e.target.value as 'INTEGRAL' | 'SOLO_SECUESTROS')}
              className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="INTEGRAL">Planilla Oficial Integral</option>
              <option value="SOLO_SECUESTROS">Solo Secuestros de Elementos</option>
            </select>
          </div>

          {/* Búsqueda rápida de rubro */}
          <div className="xl:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Filtrar Rubro / Unidad
            </label>
            <input
              type="text"
              placeholder="Ej: CARNE, KG, FORESTAL..."
              value={filtroTexto}
              onChange={(e) => setFiltroTexto(e.target.value)}
              className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            />
          </div>

          <div className="xl:col-span-12 pt-1 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={incluirSinMovimiento}
                onChange={(e) => setIncluirSinMovimiento(e.target.checked)}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Mostrar todas las categorías del catálogo aunque tengan total 0 en el período</span>
            </label>

            {matriz && (
              <span className="text-slate-500 font-medium">
                Período activo: <strong className="text-slate-800">{matriz.etiquetaPeriodo}</strong> •{' '}
                {filasFiltradas.length} filas en matriz
              </span>
            )}
          </div>
        </div>

        {/* Tarjetas KPI Resumen del Período */}
        {matriz && (
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
            <div className="bg-slate-900 text-white rounded-md p-3 shadow-sm">
              <div className="text-[11px] text-slate-300">Procedimientos</div>
              <div className="text-xl font-bold tabular-nums mt-0.5">
                {matriz.resumenTarjetas.totalProcedimientos}
              </div>
            </div>
            <div className="bg-white border border-slate-300 rounded-md p-3">
              <div className="text-[11px] text-slate-500 font-medium">Causas Penales</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                {matriz.resumenTarjetas.totalCausas}
              </div>
            </div>
            <div className="bg-white border border-slate-300 rounded-md p-3">
              <div className="text-[11px] text-slate-500 font-medium">Infracciones</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                {matriz.resumenTarjetas.totalInfracciones}
              </div>
            </div>
            <div className="bg-purple-50 border border-purple-200 rounded-md p-3">
              <div className="text-[11px] text-purple-800 font-semibold">Ley 26.735</div>
              <div className="text-xl font-bold text-purple-950 tabular-nums mt-0.5">
                {matriz.resumenTarjetas.totalLey26735}
              </div>
            </div>
            <div className="bg-white border border-slate-300 rounded-md p-3">
              <div className="text-[11px] text-slate-500 font-medium">Allanamientos (+)</div>
              <div className="text-xl font-bold text-emerald-700 tabular-nums mt-0.5">
                {matriz.resumenTarjetas.totalAllanamientosPositivos}
              </div>
            </div>
            <div className="bg-white border border-slate-300 rounded-md p-3">
              <div className="text-[11px] text-slate-500 font-medium">Personas Afect.</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                {matriz.resumenTarjetas.totalPersonasAfectadas}
              </div>
            </div>
            <div className="bg-white border border-slate-300 rounded-md p-3">
              <div className="text-[11px] text-slate-500 font-medium">Vehículos</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                {matriz.resumenTarjetas.totalVehiculosSecuestrados}
              </div>
            </div>
            <div className="bg-white border border-slate-300 rounded-md p-3">
              <div className="text-[11px] text-slate-500 font-medium">Animales Sec/Resc</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                {matriz.resumenTarjetas.totalAnimalesSecuestradosRescatados}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-300 text-red-800 p-4 rounded-md text-sm">
            {error}
          </div>
        )}

        {/* TABLA MATRIZ MENSUAL (12 Meses + TOTAL) */}
        <div className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
          <div className="overflow-x-auto max-h-[65vh]">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-20 bg-slate-900 text-white uppercase text-[11px] tracking-wider">
                <tr>
                  <th className="sticky left-0 z-30 bg-slate-900 text-left px-3 py-2.5 border-r border-slate-700 min-w-[230px]">
                    Subcategoría / Concepto
                  </th>
                  <th className="text-left px-2.5 py-2.5 border-r border-slate-700 whitespace-nowrap">
                    Origen
                  </th>
                  <th className="text-center px-2.5 py-2.5 border-r border-slate-700 whitespace-nowrap">
                    Unidad
                  </th>
                  {matriz?.meses.map((m) => (
                    <th
                      key={m.key}
                      title={m.nombreLargo}
                      className="text-right px-2.5 py-2.5 border-r border-slate-800 whitespace-nowrap min-w-[68px]"
                    >
                      {m.etiqueta}
                    </th>
                  ))}
                  <th className="text-right px-3 py-2.5 bg-blue-950 font-bold whitespace-nowrap min-w-[90px]">
                    TOTAL
                  </th>
                </tr>
              </thead>

              <tbody>
                {cargando ? (
                  <tr>
                    <td colSpan={16} className="text-center py-12 text-slate-500">
                      Calculando matriz mensual...
                    </td>
                  </tr>
                ) : gruposPorRubro.length === 0 ? (
                  <tr>
                    <td colSpan={16} className="text-center py-12 text-slate-500">
                      No se registran procedimientos con movimientos en el período seleccionado. Active &laquo;Mostrar todas las categorías del catálogo&raquo; o seleccione otro ciclo (ej. Nov 2025 – Oct 2026 o Nov 2026 – Oct 2027).
                    </td>
                  </tr>
                ) : (
                  gruposPorRubro.map((grupo) => (
                    <React.Fragment key={`${grupo.bloque}-${grupo.rubro}`}>
                      {/* Fila separadora de Rubro */}
                      <tr className="bg-slate-200/90 border-y border-slate-300">
                        <td
                          colSpan={16}
                          className="px-3 py-1.5 font-bold text-[11px] uppercase tracking-wider text-slate-800"
                        >
                          <span className="text-blue-800 mr-1.5">■</span>
                          {grupo.rubro}
                        </td>
                      </tr>

                      {grupo.filas.map((fila) => (
                        <tr
                          key={fila.id}
                          className="border-b border-slate-200 hover:bg-blue-50/40 transition-colors"
                        >
                          <td className="sticky left-0 z-10 bg-white hover:bg-blue-50/40 px-3 py-2 font-semibold text-slate-900 border-r border-slate-200">
                            {fila.concepto}
                          </td>
                          <td className="px-2.5 py-2 text-slate-600 border-r border-slate-200 whitespace-nowrap">
                            {fila.origen}
                          </td>
                          <td className="px-2.5 py-2 text-center border-r border-slate-200 whitespace-nowrap">
                            <span
                              title={fila.unidad_nombre}
                              className="inline-block font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-300"
                            >
                              {fila.unidad_codigo}
                            </span>
                          </td>
                          {matriz?.meses.map((m) => {
                            const val = fila.valoresMensuales[m.key] || 0;
                            return (
                              <td
                                key={m.key}
                                className={`px-2.5 py-2 text-right tabular-nums border-r border-slate-100 whitespace-nowrap ${
                                  val > 0 ? 'font-bold text-slate-900 bg-emerald-50/35' : 'text-slate-300'
                                }`}
                              >
                                {val > 0 ? formatNumberAR(val, fila.tipo_dato) : '0'}
                              </td>
                            );
                          })}
                          <td className="px-3 py-2 text-right font-bold tabular-nums bg-slate-50 text-blue-950 whitespace-nowrap border-l border-slate-300">
                            {formatNumberAR(fila.total, fila.tipo_dato)}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
