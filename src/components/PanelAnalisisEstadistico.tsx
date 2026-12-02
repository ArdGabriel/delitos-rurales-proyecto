import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  FileDown,
  FileSpreadsheet,
  Home,
  PawPrint,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  FilaMatrizMensual,
  MatrizMensualResponse,
  ProcedimientoResumen,
} from '../types/domain';
import { api } from '../services/api';
import { DelitoIconSvg, resolverIconoDelito } from '../utils/delitoIcons';
import { ESTADO_BADGE_STYLES, formatFechaHoraAR, formatNumberAR } from '../utils/formatters';
import { CountUp, Modal } from './Motion';

interface Props {
  registros: ProcedimientoResumen[];
  descripcionFiltro?: string;
  onClose: () => void;
}

type SubVista = 'GRAFICOS' | 'MATRIZ' | 'INFORME';

function escaparHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const PanelAnalisisEstadistico: React.FC<Props> = ({
  registros,
  descripcionFiltro = 'Provincia de Tucumán (Vista general)',
  onClose,
}) => {
  const anioActual = new Date().getFullYear();
  const [vista, setVista] = useState<SubVista>('GRAFICOS');
  const [modoPeriodo, setModoPeriodo] = useState<'CICLO_NOV_OCT' | 'CALENDARIO'>('CALENDARIO');
  const [anioMatriz, setAnioMatriz] = useState<number>(anioActual);
  const [matriz, setMatriz] = useState<MatrizMensualResponse | null>(null);
  const [cargandoMatriz, setCargandoMatriz] = useState<boolean>(false);
  const [bloqueFiltro, setBloqueFiltro] = useState<string>('TODOS');

  // Configuración personalizable del Informe PDF
  const [tituloInforme, setTituloInforme] = useState(
    'Informe Ejecutivo de Análisis Delictual y Estadística Operativa'
  );
  const [destinatarioInforme, setDestinatarioInforme] = useState(
    'Jefatura — Dirección General de Delitos Rurales y Ambientales (DGDRyA)'
  );
  const [notasAnalista, setNotasAnalista] = useState('');
  const [incluirGraficosPdf, setIncluirGraficosPdf] = useState(true);
  const [incluirMatrizPdf, setIncluirMatrizPdf] = useState(true);
  const [incluirNominaPdf, setIncluirNominaPdf] = useState(true);

  useEffect(() => {
    let cancelado = false;
    setCargandoMatriz(true);
    api
      .obtenerMatrizMensual({
        modo: modoPeriodo,
        anio: anioMatriz,
        incluir_sin_movimiento: false,
      })
      .then((res) => {
        if (!cancelado) setMatriz(res);
      })
      .catch((err) => console.warn('Error cargando matriz en análisis:', err))
      .finally(() => {
        if (!cancelado) setCargandoMatriz(false);
      });

    return () => {
      cancelado = true;
    };
  }, [modoPeriodo, anioMatriz]);

  // ============================================================================
  // CÁLCULOS ANALÍTICOS Y SERIES PARA GRÁFICOS DE BARRAS
  // ============================================================================
  const metricas = useMemo(() => {
    const total = registros.length;
    let procedimientos = 0;
    let hechos = 0;
    let esclarecidos = 0;
    let enInvestigacion = 0;
    let activos = 0;
    let archivados = 0;
    let totalAllanamientos = 0;
    let totalPersonas = 0;
    let totalSecuestros = 0;
    let totalAnimales = 0;

    const porDelito = new Map<string, { label: string; count: number; color: string }>();
    const porDependencia = new Map<string, number>();
    const porJurisdiccion = new Map<string, number>();
    const porFranja: Record<string, number> = {
      MADRUGADA: 0,
      MANANA: 0,
      TARDE: 0,
      NOCHE: 0,
      SIN_DATO: 0,
    };
    const porMes = new Map<string, { label: string; proc: number; hecho: number; total: number }>();

    const nombresMesCorto = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    for (const r of registros) {
      if (r.clase_registro === 'PROCEDIMIENTO') procedimientos++;
      else hechos++;

      if (r.estado_hecho === 'ESCLARECIDO' || r.resuelto) esclarecidos++;
      else if (r.estado_hecho === 'EN_INVESTIGACION') enInvestigacion++;
      else if (r.estado_hecho === 'ARCHIVADO') archivados++;
      else activos++;

      totalAllanamientos += Number(r.total_allanamientos || 0);
      totalPersonas += Number(r.total_personas || 0);
      totalSecuestros += Number(r.total_secuestros || 0);
      totalAnimales += Number(r.total_animales || 0);

      const nombreDel = r.delito_nombre || r.tipificacion_nombre || 'Sin tipificar';
      const spec = resolverIconoDelito({
        delitoNombre: r.delito_nombre,
        tipificacionNombre: r.tipificacion_nombre,
        colorPin: r.color_pin,
      });
      const prevDel = porDelito.get(nombreDel);
      if (prevDel) prevDel.count += 1;
      else porDelito.set(nombreDel, { label: nombreDel, count: 1, color: spec.color });

      const dep = r.dependencia_nombre || 'Sin dependencia';
      porDependencia.set(dep, (porDependencia.get(dep) || 0) + 1);

      if (r.jurisdiccion_nombre) {
        porJurisdiccion.set(r.jurisdiccion_nombre, (porJurisdiccion.get(r.jurisdiccion_nombre) || 0) + 1);
      }

      if (r.franja_horaria && r.franja_horaria in porFranja) {
        porFranja[r.franja_horaria] += 1;
      } else {
        const horaStr = (r.fecha_hora || '').split(/[T ]/)[1] || '';
        const hh = Number(horaStr.slice(0, 2));
        if (Number.isFinite(hh) && horaStr.length >= 2) {
          if (hh < 6) porFranja.MADRUGADA += 1;
          else if (hh < 12) porFranja.MANANA += 1;
          else if (hh < 19) porFranja.TARDE += 1;
          else porFranja.NOCHE += 1;
        } else {
          porFranja.SIN_DATO += 1;
        }
      }

      const ym = (r.fecha_hora || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) {
        const [yy, mm] = ym.split('-').map(Number);
        const lbl = `${nombresMesCorto[(mm - 1) % 12]} ${String(yy).slice(2)}`;
        const actual = porMes.get(ym) || { label: lbl, proc: 0, hecho: 0, total: 0 };
        if (r.clase_registro === 'PROCEDIMIENTO') actual.proc += 1;
        else actual.hecho += 1;
        actual.total += 1;
        porMes.set(ym, actual);
      }
    }

    const serieDelitos = Array.from(porDelito.values()).sort((a, b) => b.count - a.count);
    const maxDelito = Math.max(1, ...serieDelitos.map((d) => d.count));

    const serieDependencias = Array.from(porDependencia.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
    const maxDep = Math.max(1, ...serieDependencias.map((d) => d.count));

    const serieMeses = Array.from(porMes.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-12)
      .map(([, v]) => v);
    const maxMes = Math.max(1, ...serieMeses.map((m) => m.total));

    const serieFranjas = [
      { label: 'Madrugada (00–06)', count: porFranja.MADRUGADA, color: '#6366F1' },
      { label: 'Mañana (06–12)', count: porFranja.MANANA, color: '#0EA5E9' },
      { label: 'Tarde (12–19)', count: porFranja.TARDE, color: '#F59E0B' },
      { label: 'Noche (19–24)', count: porFranja.NOCHE, color: '#1E293B' },
    ];
    const maxFranja = Math.max(1, ...serieFranjas.map((f) => f.count));

    const tasaEsclarecimiento = total > 0 ? Math.round((esclarecidos / total) * 100) : 0;

    return {
      total,
      procedimientos,
      hechos,
      esclarecidos,
      enInvestigacion,
      activos,
      archivados,
      tasaEsclarecimiento,
      totalAllanamientos,
      totalPersonas,
      totalSecuestros,
      totalAnimales,
      serieDelitos,
      maxDelito,
      serieDependencias,
      maxDep,
      serieMeses,
      maxMes,
      serieFranjas,
      maxFranja,
    };
  }, [registros]);

  const filasMatrizFiltradas = useMemo(() => {
    if (!matriz) return [];
    if (bloqueFiltro === 'TODOS') return matriz.filas;
    return matriz.filas.filter((f) => f.bloque === bloqueFiltro);
  }, [matriz, bloqueFiltro]);

  // ============================================================================
  // GENERACIÓN DE INFORME EJECUTIVO EN PDF (ALTA RESOLUCIÓN VECTORIAL A4)
  // ============================================================================
  const emitirInformePdf = () => {
    const win = window.open('', '_blank', 'width=1024,height=820');
    if (!win) {
      alert('Habilitá las ventanas emergentes en el navegador para generar el Informe PDF.');
      return;
    }

    const fechaEmision = new Intl.DateTimeFormat('es-AR', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date());

    const barrasDelitosHtml = metricas.serieDelitos
      .map((d) => {
        const pct = metricas.total > 0 ? Math.round((d.count / metricas.total) * 100) : 0;
        const ancho = Math.max(4, Math.round((d.count / metricas.maxDelito) * 100));
        return `
          <div class="bar-row">
            <div class="bar-label">${escaparHtml(d.label)}</div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${ancho}%;background:${d.color}"></div>
            </div>
            <div class="bar-val"><strong>${d.count}</strong> (${pct}%)</div>
          </div>
        `;
      })
      .join('');

    const barrasDepHtml = metricas.serieDependencias
      .map((d) => {
        const ancho = Math.max(4, Math.round((d.count / metricas.maxDep) * 100));
        return `
          <div class="bar-row">
            <div class="bar-label">${escaparHtml(d.label)}</div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${ancho}%;background:#14532D"></div>
            </div>
            <div class="bar-val"><strong>${d.count}</strong></div>
          </div>
        `;
      })
      .join('');

    const columnasMesesHtml = metricas.serieMeses
      .map((m) => {
        const hPct = Math.max(8, Math.round((m.total / metricas.maxMes) * 100));
        return `
          <div class="vbar-col">
            <div class="vbar-num">${m.total}</div>
            <div class="vbar-wrap">
              <div class="vbar-bar" style="height:${hPct}%"></div>
            </div>
            <div class="vbar-lbl">${escaparHtml(m.label)}</div>
          </div>
        `;
      })
      .join('');

    const filasMatrizHtml = (matriz?.filas || [])
      .filter((f) => f.total > 0)
      .map(
        (f: FilaMatrizMensual) => `
          <tr>
            <td>${escaparHtml(f.bloque)}</td>
            <td><strong>${escaparHtml(f.concepto)}</strong><br/><span style="color:#64748B;font-size:10px">${escaparHtml(f.rubro)}</span></td>
            <td>${escaparHtml(f.origen || '—')}</td>
            <td>${escaparHtml(f.unidad_codigo)}</td>
            <td style="text-align:right;font-weight:700">${formatNumberAR(f.total, f.tipo_dato)}</td>
          </tr>
        `
      )
      .join('');

    const filasNominaHtml = registros
      .slice(0, 60)
      .map(
        (r) => `
          <tr>
            <td>#${r.id}${r.nro_expediente_acta ? `<br/><span style="color:#64748B;font-size:9.5px">${escaparHtml(r.nro_expediente_acta)}</span>` : ''}</td>
            <td>${escaparHtml(formatFechaHoraAR(r.fecha_hora))}</td>
            <td><strong>${escaparHtml(r.delito_nombre || r.tipificacion_nombre || '—')}</strong>${r.modus_operandi_nombre ? `<br/><span style="color:#64748B;font-size:9.5px">${escaparHtml(r.modus_operandi_nombre)}</span>` : ''}</td>
            <td>${escaparHtml(r.jurisdiccion_nombre || '—')}</td>
            <td>${escaparHtml(r.dependencia_nombre || '—')}</td>
            <td>${escaparHtml(r.direccion_hecho || r.localidad_paraje || '—')}</td>
            <td>${escaparHtml(ESTADO_BADGE_STYLES[r.estado_hecho]?.label || r.estado_hecho)}</td>
          </tr>
        `
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${escaparHtml(tituloInforme)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #0F172A; margin: 0; padding: 0; font-size: 11px; line-height: 1.4; background: #FFFFFF; }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 12px; border-bottom: 2.5px solid #14532D; margin-bottom: 14px; }
    .head-brand { display: flex; align-items: center; gap: 12px; }
    .head-brand img { width: 54px; height: 54px; object-fit: contain; }
    .head-brand small { display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #166534; }
    .head-brand h1 { margin: 2px 0 0; font-size: 16px; color: #0F172A; line-height: 1.2; }
    .head-meta { text-align: right; font-size: 10px; color: #475569; }
    .scope-bar { background: #F1F5F9; border: 1px solid #CBD5E1; border-radius: 6px; padding: 8px 12px; margin-bottom: 14px; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; font-size: 10.5px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
    .kpi-card { border: 1px solid #CBD5E1; border-radius: 8px; padding: 9px 11px; background: #F8FAFC; }
    .kpi-card span { display: block; font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #64748B; }
    .kpi-card strong { display: block; font-size: 20px; font-weight: 800; color: #0F172A; margin-top: 2px; }
    .kpi-card small { font-size: 9.5px; color: #166534; font-weight: 600; }
    h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #14532D; border-bottom: 1px solid #E2E8F0; padding-bottom: 4px; margin: 16px 0 10px; }
    .charts-two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 12px; page-break-inside: avoid; }
    .chart-box { border: 1px solid #E2E8F0; border-radius: 8px; padding: 10px 12px; background: #FFFFFF; }
    .chart-box h3 { margin: 0 0 8px; font-size: 11px; color: #1E293B; }
    .bar-row { display: grid; grid-template-columns: 135px 1fr 64px; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 10px; }
    .bar-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; color: #334155; }
    .bar-track { height: 10px; background: #F1F5F9; border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; }
    .bar-val { text-align: right; font-variant-numeric: tabular-nums; color: #334155; }
    .vbar-grid { display: flex; align-items: flex-end; gap: 8px; height: 115px; padding-top: 14px; }
    .vbar-col { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; }
    .vbar-num { font-size: 9.5px; font-weight: 700; color: #0F172A; margin-bottom: 3px; }
    .vbar-wrap { flex: 1; width: 100%; max-width: 28px; background: #F1F5F9; border-radius: 4px 4px 0 0; display: flex; align-items: flex-end; overflow: hidden; }
    .vbar-bar { width: 100%; background: #15803D; border-radius: 4px 4px 0 0; }
    .vbar-lbl { font-size: 9px; color: #475569; margin-top: 4px; white-space: nowrap; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 14px; }
    th, td { border: 1px solid #CBD5E1; padding: 5px 7px; text-align: left; vertical-align: top; }
    th { background: #F1F5F9; font-weight: 700; color: #1E293B; font-size: 9.5px; text-transform: uppercase; }
    .notes-box { border: 1px solid #CBD5E1; background: #F8FAFC; border-radius: 8px; padding: 10px 12px; white-space: pre-line; margin-bottom: 16px; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 34px; page-break-inside: avoid; text-align: center; font-size: 10px; color: #475569; }
    .sig-line { border-top: 1px solid #64748B; padding-top: 6px; margin-top: 34px; }
    .no-print { background: #14532D; color: #FFF; padding: 10px 18px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; border-radius: 6px; }
    .no-print button { background: #FFF; color: #14532D; border: 0; padding: 7px 14px; border-radius: 5px; font-weight: 700; cursor: pointer; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>
  <div class="no-print">
    <span>Vista previa lista para guardar como PDF (seleccioná <strong>"Guardar como PDF"</strong> en Destino)</span>
    <button onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>

  <header class="head">
    <div class="head-brand">
      <img src="/escudo-dgdrya.webp" alt="DGDRyA" />
      <div>
        <small>Policía de Tucumán · Dirección General de Delitos Rurales y Ambientales</small>
        <h1>${escaparHtml(tituloInforme)}</h1>
      </div>
    </div>
    <div class="head-meta">
      <div><strong>Emisión:</strong> ${escaparHtml(fechaEmision)}</div>
      <div><strong>Destinatario:</strong> ${escaparHtml(destinatarioInforme)}</div>
    </div>
  </header>

  <div class="scope-bar">
    <div><strong>Alcance geográfico / filtro:</strong> ${escaparHtml(descripcionFiltro)}</div>
    <div><strong>Período Matriz:</strong> ${escaparHtml(matriz?.etiquetaPeriodo || String(anioMatriz))}</div>
  </div>

  <div class="kpi-grid">
    <div class="kpi-card">
      <span>Total hechos y proc.</span>
      <strong>${metricas.total}</strong>
      <small>${metricas.procedimientos} proc. · ${metricas.hechos} hechos</small>
    </div>
    <div class="kpi-card">
      <span>Esclarecimiento</span>
      <strong>${metricas.tasaEsclarecimiento}%</strong>
      <small>${metricas.esclarecidos} esclarecidos · ${metricas.enInvestigacion} en inv.</small>
    </div>
    <div class="kpi-card">
      <span>Allanamientos</span>
      <strong>${matriz?.resumenTarjetas.totalAllanamientosPositivos ?? metricas.totalAllanamientos}</strong>
      <small>Medidas positivas registradas</small>
    </div>
    <div class="kpi-card">
      <span>Personas / Animales</span>
      <strong>${metricas.totalPersonas} / ${metricas.totalAnimales}</strong>
      <small>${metricas.totalSecuestros} ítems secuestrados</small>
    </div>
  </div>

  ${
    notasAnalista.trim()
      ? `<h2>Conclusiones y observaciones del análisis</h2><div class="notes-box">${escaparHtml(notasAnalista.trim())}</div>`
      : ''
  }

  ${
    incluirGraficosPdf
      ? `
    <h2>Análisis gráfico comparativo</h2>
    <div class="charts-two">
      <div class="chart-box">
        <h3>Distribución por Delito / Tipificación</h3>
        ${barrasDelitosHtml || '<p>Sin datos</p>'}
      </div>
      <div class="chart-box">
        <h3>Actividad por Dependencia Interviniente</h3>
        ${barrasDepHtml || '<p>Sin datos</p>'}
      </div>
    </div>
    ${
      metricas.serieMeses.length > 0
        ? `<div class="chart-box" style="margin-bottom:14px;page-break-inside:avoid">
            <h3>Evolución mensual de registros</h3>
            <div class="vbar-grid">${columnasMesesHtml}</div>
          </div>`
        : ''
    }
  `
      : ''
  }

  ${
    incluirMatrizPdf && filasMatrizHtml
      ? `
    <h2>Carga estadística consolidada (${escaparHtml(matriz?.etiquetaPeriodo || String(anioMatriz))})</h2>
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
      <tbody>${filasMatrizHtml}</tbody>
    </table>
  `
      : ''
  }

  ${
    incluirNominaPdf && filasNominaHtml
      ? `
    <h2>Nómina de hechos y procedimientos analizados (${registros.length})</h2>
    <table>
      <thead>
        <tr>
          <th>ID / Sumario</th>
          <th>Fecha y hora</th>
          <th>Delito / Modus</th>
          <th>Jurisdicción</th>
          <th>Dependencia</th>
          <th>Ubicación</th>
          <th>Estado</th>
        </tr>
      </thead>
      <tbody>${filasNominaHtml}</tbody>
    </table>
  `
      : ''
  }

  <div class="signatures">
    <div>
      <div class="sig-line">Firma y sello — Analista / Operador DGDRyA</div>
    </div>
    <div>
      <div class="sig-line">V° B° — Jefatura / Dirección General</div>
    </div>
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 350);
    };
  </script>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <Modal onClose={onClose} labelledBy="analisis-titulo" maxWidth={1180}>
      <div className="wizard-shell" style={{ maxHeight: 'calc(100dvh - 36px)' }}>
        {/* CABECERA MODERNA */}
        <div className="wizard-head">
          <div className="wizard-head-main" style={{ paddingBottom: 12 }}>
            <div className="wizard-head-title">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="tag accent">
                  <Sparkles size={13} aria-hidden="true" />
                  Inteligencia Operativa
                </span>
                <span className="tag">{descripcionFiltro}</span>
              </div>
              <h2 id="analisis-titulo" style={{ marginTop: 6 }}>
                Análisis integral, gráficos y carga estadística
              </h2>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn primary" onClick={emitirInformePdf}>
                <FileDown size={16} aria-hidden="true" />
                Descargar Informe PDF
              </button>
              <button
                type="button"
                className="btn ghost icon"
                onClick={onClose}
                aria-label="Cerrar análisis"
              >
                <X size={19} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* PESTAÑAS DE NAVEGACIÓN DEL ANÁLISIS */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '8px 24px 10px',
              background: 'var(--surface-2)',
              borderTop: '1px solid var(--line)',
              flexWrap: 'wrap',
            }}
          >
            <div className="segmented" role="tablist" aria-label="Secciones del análisis">
              <button
                type="button"
                aria-pressed={vista === 'GRAFICOS'}
                onClick={() => setVista('GRAFICOS')}
              >
                <BarChart3 size={15} aria-hidden="true" />
                Gráficos e indicadores
              </button>
              <button
                type="button"
                aria-pressed={vista === 'MATRIZ'}
                onClick={() => setVista('MATRIZ')}
              >
                <FileSpreadsheet size={15} aria-hidden="true" />
                Carga estadística completa ({matriz?.filas.filter((f) => f.total > 0).length || 0})
              </button>
              <button
                type="button"
                aria-pressed={vista === 'INFORME'}
                onClick={() => setVista('INFORME')}
              >
                <FileDown size={15} aria-hidden="true" />
                Personalizar Informe PDF
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <select
                aria-label="Modo período estadístico"
                value={modoPeriodo}
                onChange={(e) => setModoPeriodo(e.target.value as 'CICLO_NOV_OCT' | 'CALENDARIO')}
                style={{ height: 34, minHeight: 34, fontSize: '0.78rem' }}
              >
                <option value="CALENDARIO">Año calendario</option>
                <option value="CICLO_NOV_OCT">Ciclo anual (Nov–Oct)</option>
              </select>
              <select
                aria-label="Año estadístico"
                value={anioMatriz}
                onChange={(e) => setAnioMatriz(Number(e.target.value))}
                style={{ height: 34, minHeight: 34, fontSize: '0.78rem', width: 92 }}
              >
                {[anioActual - 1, anioActual, anioActual + 1].map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* CUERPO CON SCROLL INTERNO */}
        <div className="wizard-body">
          <div style={{ maxWidth: 1100, margin: '0 auto', display: 'grid', gap: 18 }}>
            {/* BANDA EJECUTIVA DE INDICADORES */}
            <div className="kpi-band" style={{ '--kpi-cols': 4 } as React.CSSProperties}>
              <div className="kpi">
                <span className="kpi-label">
                  <ShieldCheck size={16} aria-hidden="true" />
                  Registros analizados
                </span>
                <span className="kpi-value">
                  <CountUp value={metricas.total} />
                </span>
                <span className="kpi-note">
                  {metricas.procedimientos} procedimientos · {metricas.hechos} hechos
                </span>
              </div>

              <div className="kpi">
                <span className="kpi-label">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  Tasa de esclarecimiento
                </span>
                <span className="kpi-value">{metricas.tasaEsclarecimiento}%</span>
                <span className="kpi-note">
                  {metricas.esclarecidos} resueltos · {metricas.enInvestigacion} en investigación
                </span>
              </div>

              <div className="kpi">
                <span className="kpi-label">
                  <Home size={16} aria-hidden="true" />
                  Allanamientos positivos
                </span>
                <span className="kpi-value">
                  <CountUp
                    value={
                      matriz?.resumenTarjetas.totalAllanamientosPositivos ??
                      metricas.totalAllanamientos
                    }
                  />
                </span>
                <span className="kpi-note">
                  {matriz?.resumenTarjetas.totalCausas ?? 0} causas ·{' '}
                  {matriz?.resumenTarjetas.totalInfracciones ?? 0} infracciones
                </span>
              </div>

              <div className="kpi">
                <span className="kpi-label">
                  <Users size={16} aria-hidden="true" />
                  Personas y secuestros
                </span>
                <span className="kpi-value">
                  {metricas.totalPersonas} / {metricas.totalSecuestros}
                </span>
                <span className="kpi-note">
                  <PawPrint size={12} style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
                  {metricas.totalAnimales} animales involucrados
                </span>
              </div>
            </div>

            {/* PESTAÑA 1: GRÁFICOS DE BARRA MODERNOS */}
            {vista === 'GRAFICOS' && (
              <div className="form-grid">
                {/* GRÁFICO 1: DELITOS / TIPIFICACIONES */}
                <div className="panel" style={{ display: 'grid', gap: 12 }}>
                  <div className="panel-heading" style={{ marginBottom: 0 }}>
                    <div>
                      <h2>Hechos y procedimientos por Delito</h2>
                      <p>Incidencia comparativa según tipificación delictual</p>
                    </div>
                  </div>

                  {metricas.serieDelitos.length === 0 ? (
                    <p className="field-hint">Sin datos para graficar.</p>
                  ) : (
                    <div style={{ display: 'grid', gap: 9 }}>
                      {metricas.serieDelitos.map((item) => {
                        const pct =
                          metricas.total > 0 ? Math.round((item.count / metricas.total) * 100) : 0;
                        const widthPct = Math.max(5, Math.round((item.count / metricas.maxDelito) * 100));
                        return (
                          <div key={item.label} className="an-bar-item">
                            <div className="an-bar-top">
                              <span className="an-bar-name">
                                <DelitoIconSvg delitoNombre={item.label} colorPin={item.color} size={18} />
                                <span>{item.label}</span>
                              </span>
                              <span className="an-bar-stat">
                                <strong>{item.count}</strong> <small>({pct}%)</small>
                              </span>
                            </div>
                            <div className="an-bar-track">
                              <div
                                className="an-bar-fill"
                                style={{ width: `${widthPct}%`, background: item.color }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* GRÁFICO 2: DEPENDENCIAS INTERVINIENTES */}
                <div className="panel" style={{ display: 'grid', gap: 12 }}>
                  <div className="panel-heading" style={{ marginBottom: 0 }}>
                    <div>
                      <h2>Operatividad por Dependencia</h2>
                      <p>Unidades con mayor volumen de intervenciones registradas</p>
                    </div>
                  </div>

                  {metricas.serieDependencias.length === 0 ? (
                    <p className="field-hint">Sin dependencias registradas.</p>
                  ) : (
                    <div style={{ display: 'grid', gap: 9 }}>
                      {metricas.serieDependencias.map((dep) => {
                        const widthPct = Math.max(5, Math.round((dep.count / metricas.maxDep) * 100));
                        return (
                          <div key={dep.label} className="an-bar-item">
                            <div className="an-bar-top">
                              <span className="an-bar-name">{dep.label}</span>
                              <span className="an-bar-stat">
                                <strong>{dep.count}</strong>
                              </span>
                            </div>
                            <div className="an-bar-track">
                              <div
                                className="an-bar-fill"
                                style={{ width: `${widthPct}%`, background: 'var(--accent)' }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* GRÁFICO 3: EVOLUCIÓN MENSUAL (COLUMNAS VERTICALES) */}
                <div className="panel" style={{ display: 'grid', gap: 12 }}>
                  <div className="panel-heading" style={{ marginBottom: 0 }}>
                    <div>
                      <h2 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <TrendingUp size={17} aria-hidden="true" />
                        Evolución mensual
                      </h2>
                      <p>Comparativa de procedimientos y hechos por mes</p>
                    </div>
                  </div>

                  {metricas.serieMeses.length === 0 ? (
                    <p className="field-hint">Sin serie temporal disponible.</p>
                  ) : (
                    <div className="an-vchart">
                      {metricas.serieMeses.map((m) => {
                        const hPct = Math.max(10, Math.round((m.total / metricas.maxMes) * 100));
                        return (
                          <div key={m.label} className="an-vcol" title={`${m.label}: ${m.proc} proc. / ${m.hecho} hechos`}>
                            <span className="an-vval">{m.total}</span>
                            <div className="an-vtrack">
                              <div className="an-vfill" style={{ height: `${hPct}%` }} />
                            </div>
                            <span className="an-vlbl">{m.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* GRÁFICO 4: FRANJA HORARIA */}
                <div className="panel" style={{ display: 'grid', gap: 12 }}>
                  <div className="panel-heading" style={{ marginBottom: 0 }}>
                    <div>
                      <h2 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <Clock size={17} aria-hidden="true" />
                        Distribución por franja horaria
                      </h2>
                      <p>Horarios críticos de ocurrencia delictual e intervención</p>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gap: 10 }}>
                    {metricas.serieFranjas.map((f) => {
                      const widthPct =
                        f.count === 0 ? 2 : Math.max(6, Math.round((f.count / metricas.maxFranja) * 100));
                      return (
                        <div key={f.label} className="an-bar-item">
                          <div className="an-bar-top">
                            <span className="an-bar-name">{f.label}</span>
                            <span className="an-bar-stat">
                              <strong>{f.count}</strong>
                            </span>
                          </div>
                          <div className="an-bar-track">
                            <div
                              className="an-bar-fill"
                              style={{ width: `${widthPct}%`, background: f.color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* PESTAÑA 2: CARGA ESTADÍSTICA COMPLETA (MATRIZ DGDRyA) */}
            {vista === 'MATRIZ' && (
              <div className="panel flush">
                <div className="panel-heading" style={{ flexWrap: 'wrap' }}>
                  <div>
                    <h2>Matriz Estadística Consolidada — {matriz?.etiquetaPeriodo || anioMatriz}</h2>
                    <p>Todos los rubros operativos, personas, vehículos, animales y elementos secuestrados</p>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {(['TODOS', 'OPERATIVIDAD', 'ALLANAMIENTOS', 'PERSONAS', 'VEHICULOS', 'ANIMALES', 'SECUESTROS'] as const).map(
                      (b) => (
                        <button
                          key={b}
                          type="button"
                          className={`rubro-pill${bloqueFiltro === b ? ' active' : ''}`}
                          onClick={() => setBloqueFiltro(b)}
                        >
                          {b === 'TODOS' ? 'Todos los bloques' : b}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {cargandoMatriz ? (
                  <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-2)' }}>
                    Consultando carga estadística…
                  </div>
                ) : filasMatrizFiltradas.length === 0 ? (
                  <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-2)' }}>
                    Sin movimientos registrados para el período seleccionado.
                  </div>
                ) : (
                  <div className="table-wrap" style={{ maxHeight: 420 }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Bloque</th>
                          <th>Rubro / Concepto</th>
                          <th>Origen</th>
                          <th>Unidad</th>
                          {matriz?.meses.map((m) => (
                            <th key={m.key} className="num">
                              {m.etiqueta}
                            </th>
                          ))}
                          <th className="num">TOTAL</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filasMatrizFiltradas.map((f) => (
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
                            {matriz?.meses.map((m) => {
                              const val = f.valoresMensuales[m.key] || 0;
                              return (
                                <td key={m.key} className="num" style={{ opacity: val === 0 ? 0.35 : 1 }}>
                                  {formatNumberAR(val, f.tipo_dato)}
                                </td>
                              );
                            })}
                            <td className="num">
                              <strong>{formatNumberAR(f.total, f.tipo_dato)}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* PESTAÑA 3: CONFIGURACIÓN Y NOTAS PARA EMITIR EL INFORME PDF */}
            {vista === 'INFORME' && (
              <div className="panel" style={{ display: 'grid', gap: 16 }}>
                <div className="panel-heading" style={{ marginBottom: 0 }}>
                  <div>
                    <h2>Emisión de Informe Ejecutivo en PDF</h2>
                    <p>
                      Personalizá el encabezado, las conclusiones del analista y las secciones que se incluirán en el documento A4 oficial.
                    </p>
                  </div>
                </div>

                <div className="form-grid">
                  <label className="field">
                    <span className="field-label">Título del documento</span>
                    <input
                      type="text"
                      value={tituloInforme}
                      onChange={(e) => setTituloInforme(e.target.value)}
                    />
                  </label>

                  <label className="field">
                    <span className="field-label">Destinatario / Superioridad</span>
                    <input
                      type="text"
                      value={destinatarioInforme}
                      onChange={(e) => setDestinatarioInforme(e.target.value)}
                    />
                  </label>

                  <label className="field span-all">
                    <span className="field-label">
                      Conclusiones / apreciación de situación delictual (aparece destacado en el PDF)
                    </span>
                    <textarea
                      rows={4}
                      placeholder="Escribí aquí las conclusiones operativas, zonas calientes detectadas, recomendaciones de patrullaje rural o resultados relevantes…"
                      value={notasAnalista}
                      onChange={(e) => setNotasAnalista(e.target.value)}
                    />
                  </label>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <label className="filter-chip">
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={incluirGraficosPdf}
                      onChange={(e) => setIncluirGraficosPdf(e.target.checked)}
                    />
                    <span className="check-box" aria-hidden="true">✓</span>
                    Incluir gráficos de barras comparativos
                  </label>

                  <label className="filter-chip">
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={incluirMatrizPdf}
                      onChange={(e) => setIncluirMatrizPdf(e.target.checked)}
                    />
                    <span className="check-box" aria-hidden="true">✓</span>
                    Incluir tabla de carga estadística consolidada
                  </label>

                  <label className="filter-chip">
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={incluirNominaPdf}
                      onChange={(e) => setIncluirNominaPdf(e.target.checked)}
                    />
                    <span className="check-box" aria-hidden="true">✓</span>
                    Incluir nómina detallada de hechos ({registros.length})
                  </label>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn primary" onClick={emitirInformePdf}>
                    <FileDown size={16} aria-hidden="true" />
                    Generar e Imprimir Informe PDF
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
