import { Router } from 'express';
import { getDb } from '../db/connection.ts';

export const estadisticasRouter = Router();

const MESES_CORTOS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const MESES_LARGOS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function buildMonthColumns(modo: 'CICLO_NOV_OCT' | 'CALENDARIO', anioBase: number) {
  const cols: Array<{ key: string; anio: number; mes: number; etiqueta: string; nombreLargo: string }> = [];
  if (modo === 'CICLO_NOV_OCT') {
    const pairs = [
      { anio: anioBase, mes: 11 },
      { anio: anioBase, mes: 12 },
      { anio: anioBase + 1, mes: 1 },
      { anio: anioBase + 1, mes: 2 },
      { anio: anioBase + 1, mes: 3 },
      { anio: anioBase + 1, mes: 4 },
      { anio: anioBase + 1, mes: 5 },
      { anio: anioBase + 1, mes: 6 },
      { anio: anioBase + 1, mes: 7 },
      { anio: anioBase + 1, mes: 8 },
      { anio: anioBase + 1, mes: 9 },
      { anio: anioBase + 1, mes: 10 },
    ];
    for (const { anio, mes } of pairs) {
      const key = `${anio}-${String(mes).padStart(2, '0')}`;
      const yy = String(anio).slice(-2);
      cols.push({
        key,
        anio,
        mes,
        etiqueta: `${MESES_CORTOS[mes - 1]} ${yy}`,
        nombreLargo: `${MESES_LARGOS[mes - 1]} ${anio}`,
      });
    }
  } else {
    for (let mes = 1; mes <= 12; mes++) {
      const key = `${anioBase}-${String(mes).padStart(2, '0')}`;
      cols.push({
        key,
        anio: anioBase,
        mes,
        etiqueta: MESES_CORTOS[mes - 1],
        nombreLargo: `${MESES_LARGOS[mes - 1]} ${anioBase}`,
      });
    }
  }
  return cols;
}

function formatOrigenLabel(origen: string | null): string {
  if (!origen || origen === 'NO_APLICA') return 'General / S/D';
  if (origen === 'PROCESAL_CAUSA' || origen === 'PROCESAL') return 'Causa / Procesal';
  if (origen === 'INFRACCION') return 'Infracción';
  return origen;
}

// Consulta directa a la vista SQL oficial vw_estadisticas_mensuales_secuestros
estadisticasRouter.get('/vista-secuestros', (_req, res) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM vw_estadisticas_mensuales_secuestros').all();
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error al consultar la vista estadística.' });
  }
});

estadisticasRouter.get('/matriz', (req, res) => {
  try {
    const db = getDb();
    const modo: 'CICLO_NOV_OCT' | 'CALENDARIO' =
      req.query.modo === 'CALENDARIO' ? 'CALENDARIO' : 'CICLO_NOV_OCT';

    // Por defecto para diciembre 2026: Ciclo Nov 2025 - Oct 2026 tiene 12 meses completos históricos, o el indicado por parámetro
    const defaultYear = modo === 'CICLO_NOV_OCT' ? 2025 : 2026;
    const anioBase = req.query.anio ? Number(req.query.anio) : defaultYear;
    const dependenciaId = req.query.dependencia_id ? Number(req.query.dependencia_id) : null;
    const incluirSinMovimiento = req.query.incluir_sin_movimiento === 'true';

    const meses = buildMonthColumns(modo, anioBase);
    const emptyMonthMap = (): Record<string, number> => {
      const m: Record<string, number> = {};
      for (const c of meses) m[c.key] = 0;
      return m;
    };

    let depNombre = 'Todas las Dependencias (Total DGDRyA)';
    if (dependenciaId) {
      const depRow = db.prepare('SELECT nombre FROM cat_dependencias WHERE id = ?').get(dependenciaId) as
        | { nombre: string }
        | undefined;
      if (depRow) depNombre = depRow.nombre;
    }

    const periodWhereP =
      modo === 'CICLO_NOV_OCT'
        ? '((p.anio_estadistico = ? AND p.mes_estadistico IN (11, 12)) OR (p.anio_estadistico = ? AND p.mes_estadistico BETWEEN 1 AND 10))'
        : '(p.anio_estadistico = ?)';

    const baseParams: Array<number> =
      modo === 'CICLO_NOV_OCT' ? [anioBase, anioBase + 1] : [anioBase];

    const depConditionP = dependenciaId ? ' AND p.dependencia_id = ?' : '';
    const queryParams = dependenciaId ? [...baseParams, dependenciaId] : [...baseParams];

    // Unidades diccionario
    const unidadesMap = new Map<string, { nombre: string; tipo_dato: 'ENTERO' | 'DECIMAL' }>();
    const unidadesRows = db.prepare('SELECT codigo, nombre, tipo_dato FROM cat_unidades_medida').all() as Array<{
      codigo: string;
      nombre: string;
      tipo_dato: 'ENTERO' | 'DECIMAL';
    }>;
    for (const u of unidadesRows) {
      unidadesMap.set(u.codigo, { nombre: u.nombre, tipo_dato: u.tipo_dato });
    }

    type Fila = {
      id: string;
      bloque: 'OPERATIVIDAD' | 'ALLANAMIENTOS' | 'PERSONAS' | 'VEHICULOS' | 'ANIMALES' | 'SECUESTROS';
      rubro: string;
      concepto: string;
      origen: string;
      unidad_codigo: string;
      unidad_nombre: string;
      tipo_dato: 'ENTERO' | 'DECIMAL';
      valoresMensuales: Record<string, number>;
      total: number;
      procedimientosAsociados?: number;
    };

    const filas: Fila[] = [];

    // ------------------------------------------------------------------------
    // 1. BLOQUE OPERATIVIDAD GENERAL (solo clase_registro = 'PROCEDIMIENTO')
    // ------------------------------------------------------------------------
    const procRows = db
      .prepare(
        `
        SELECT
          p.anio_estadistico AS anio,
          p.mes_estadistico AS mes,
          p.tipo_procedimiento,
          SUM(CASE WHEN p.es_evasion_tributaria = 1 THEN 1 ELSE 0 END) AS cant_ley26735,
          COUNT(*) AS total
        FROM procedimientos p
        WHERE p.clase_registro = 'PROCEDIMIENTO' AND ${periodWhereP}${depConditionP}
        GROUP BY p.anio_estadistico, p.mes_estadistico, p.tipo_procedimiento
      `
      )
      .all(...queryParams) as Array<{
      anio: number;
      mes: number;
      tipo_procedimiento: string;
      cant_ley26735: number;
      total: number;
    }>;

    const mapCausas = emptyMonthMap();
    const mapInfracciones = emptyMonthMap();
    const mapLey26735 = emptyMonthMap();

    let totalCausas = 0;
    let totalInfracciones = 0;
    let totalLey26735 = 0;

    for (const r of procRows) {
      const k = `${r.anio}-${String(r.mes).padStart(2, '0')}`;
      if (!(k in mapCausas)) continue;
      if (r.tipo_procedimiento === 'CAUSA') {
        mapCausas[k] += Number(r.total);
        totalCausas += Number(r.total);
      } else if (r.tipo_procedimiento === 'INFRACCION') {
        mapInfracciones[k] += Number(r.total);
        totalInfracciones += Number(r.total);
      }
      mapLey26735[k] += Number(r.cant_ley26735);
      totalLey26735 += Number(r.cant_ley26735);
    }

    const pushOperativaRow = (id: string, concepto: string, origen: string, mapVals: Record<string, number>, tot: number) => {
      if (tot > 0 || incluirSinMovimiento) {
        filas.push({
          id,
          bloque: 'OPERATIVIDAD',
          rubro: 'PROCEDIMIENTOS REALIZADOS',
          concepto,
          origen,
          unidad_codigo: 'UNID',
          unidad_nombre: 'Procedimientos',
          tipo_dato: 'ENTERO',
          valoresMensuales: mapVals,
          total: tot,
        });
      }
    };

    pushOperativaRow('op-causas', 'CAUSAS JUDICIALES / PENALES', 'Causa / Procesal', mapCausas, totalCausas);
    pushOperativaRow('op-infracciones', 'ACTAS DE INFRACCIÓN (LEYES ESPECIALES)', 'Infracción', mapInfracciones, totalInfracciones);
    pushOperativaRow('op-ley26735', 'OPERATIVOS LEY 26.735 (EVASIÓN TRIBUTARIA)', 'Régimen Penal Tributario', mapLey26735, totalLey26735);

    // ------------------------------------------------------------------------
    // 2. BLOQUE ALLANAMIENTOS
    // ------------------------------------------------------------------------
    const allanRows = db
      .prepare(
        `
        SELECT
          p.anio_estadistico AS anio,
          p.mes_estadistico AS mes,
          a.resultado,
          COUNT(*) AS total
        FROM allanamientos a
        JOIN procedimientos p ON p.id = a.procedimiento_id
        WHERE p.clase_registro = 'PROCEDIMIENTO' AND ${periodWhereP}${depConditionP}
        GROUP BY p.anio_estadistico, p.mes_estadistico, a.resultado
      `
      )
      .all(...queryParams) as Array<{ anio: number; mes: number; resultado: string; total: number }>;

    const mapAllPos = emptyMonthMap();
    const mapAllNeg = emptyMonthMap();
    let totAllPos = 0;
    let totAllNeg = 0;

    for (const r of allanRows) {
      const k = `${r.anio}-${String(r.mes).padStart(2, '0')}`;
      if (!(k in mapAllPos)) continue;
      if (r.resultado === 'POSITIVO') {
        mapAllPos[k] += Number(r.total);
        totAllPos += Number(r.total);
      } else {
        mapAllNeg[k] += Number(r.total);
        totAllNeg += Number(r.total);
      }
    }

    if (totAllPos > 0 || incluirSinMovimiento) {
      filas.push({
        id: 'all-pos',
        bloque: 'ALLANAMIENTOS',
        rubro: 'MEDIDAS JUDICIALES (ALLANAMIENTOS)',
        concepto: 'ALLANAMIENTOS POSITIVOS',
        origen: 'Orden Judicial',
        unidad_codigo: 'UNID',
        unidad_nombre: 'Unidades',
        tipo_dato: 'ENTERO',
        valoresMensuales: mapAllPos,
        total: totAllPos,
      });
    }
    if (totAllNeg > 0 || incluirSinMovimiento) {
      filas.push({
        id: 'all-neg',
        bloque: 'ALLANAMIENTOS',
        rubro: 'MEDIDAS JUDICIALES (ALLANAMIENTOS)',
        concepto: 'ALLANAMIENTOS NEGATIVOS',
        origen: 'Orden Judicial',
        unidad_codigo: 'UNID',
        unidad_nombre: 'Unidades',
        tipo_dato: 'ENTERO',
        valoresMensuales: mapAllNeg,
        total: totAllNeg,
      });
    }

    // ------------------------------------------------------------------------
    // 3. BLOQUE PERSONAS INVOLUCRADAS
    // ------------------------------------------------------------------------
    const persRows = db
      .prepare(
        `
        SELECT
          p.anio_estadistico AS anio,
          p.mes_estadistico AS mes,
          pe.situacion,
          SUM(pe.cantidad) AS total
        FROM personas_involucradas pe
        JOIN procedimientos p ON p.id = pe.procedimiento_id
        WHERE p.clase_registro = 'PROCEDIMIENTO' AND ${periodWhereP}${depConditionP}
        GROUP BY p.anio_estadistico, p.mes_estadistico, pe.situacion
      `
      )
      .all(...queryParams) as Array<{ anio: number; mes: number; situacion: string; total: number }>;

    const situacionesOrden = [
      { code: 'PROCESAL', label: 'APREHENDIDOS / DETENIDOS PROCESALES' },
      { code: 'CONTRAVENCIONAL', label: 'INFRACTORES / CONTRAVENCIONALES' },
      { code: 'DEMORADO', label: 'DEMORADOS (AVERIGUACIÓN / IDENTIFICACIÓN)' },
      { code: 'CAPTURA', label: 'PEDIDOS DE CAPTURA / PARADERO' },
    ];
    let totalPersonasAfectadas = 0;
    for (const sit of situacionesOrden) {
      const m = emptyMonthMap();
      let tot = 0;
      for (const r of persRows) {
        if (r.situacion === sit.code) {
          const k = `${r.anio}-${String(r.mes).padStart(2, '0')}`;
          if (k in m) {
            m[k] += Number(r.total);
            tot += Number(r.total);
          }
        }
      }
      totalPersonasAfectadas += tot;
      if (tot > 0 || incluirSinMovimiento) {
        filas.push({
          id: `pers-${sit.code}`,
          bloque: 'PERSONAS',
          rubro: 'PERSONAS INVOLUCRADAS',
          concepto: sit.label,
          origen: sit.code,
          unidad_codigo: 'UNID',
          unidad_nombre: 'Personas',
          tipo_dato: 'ENTERO',
          valoresMensuales: m,
          total: tot,
        });
      }
    }

    // ------------------------------------------------------------------------
    // 4. BLOQUE VEHÍCULOS SECUESTRADOS / DEPOSITADOS
    // ------------------------------------------------------------------------
    const vehRows = db
      .prepare(
        `
        SELECT
          p.anio_estadistico AS anio,
          p.mes_estadistico AS mes,
          v.tipo_vehiculo,
          v.motivo,
          SUM(v.cantidad) AS total
        FROM vehiculos_secuestrados v
        JOIN procedimientos p ON p.id = v.procedimiento_id
        WHERE p.clase_registro = 'PROCEDIMIENTO' AND ${periodWhereP}${depConditionP}
        GROUP BY p.anio_estadistico, p.mes_estadistico, v.tipo_vehiculo, v.motivo
        ORDER BY v.tipo_vehiculo ASC, v.motivo ASC
      `
      )
      .all(...queryParams) as Array<{
      anio: number;
      mes: number;
      tipo_vehiculo: string;
      motivo: string;
      total: number;
    }>;

    const vehGroups = new Map<string, { tipo: string; motivo: string; vals: Record<string, number>; total: number }>();
    let totalVehiculosSecuestrados = 0;
    for (const r of vehRows) {
      const gk = `${r.tipo_vehiculo}__${r.motivo}`;
      if (!vehGroups.has(gk)) {
        vehGroups.set(gk, {
          tipo: r.tipo_vehiculo,
          motivo: r.motivo,
          vals: emptyMonthMap(),
          total: 0,
        });
      }
      const g = vehGroups.get(gk)!;
      const mk = `${r.anio}-${String(r.mes).padStart(2, '0')}`;
      if (mk in g.vals) {
        g.vals[mk] += Number(r.total);
        g.total += Number(r.total);
        totalVehiculosSecuestrados += Number(r.total);
      }
    }

    const motivoLabels: Record<string, string> = {
      PROCESAL: 'Causa / Procesal',
      PEDIDO_SECUESTRO_ART_289: 'Pedido Secuestro / Art. 289 C.P.',
      DEPOSITO: 'En Calidad de Depósito',
      INFRACCION: 'Infracción',
    };

    for (const [gk, g] of vehGroups.entries()) {
      filas.push({
        id: `veh-${gk}`,
        bloque: 'VEHICULOS',
        rubro: 'VEHÍCULOS SECUESTRADOS / RETENIDOS',
        concepto: g.tipo.replace(/_/g, ' '),
        origen: motivoLabels[g.motivo] || g.motivo,
        unidad_codigo: 'UNID',
        unidad_nombre: 'Unidades',
        tipo_dato: 'ENTERO',
        valoresMensuales: g.vals,
        total: g.total,
      });
    }

    // ------------------------------------------------------------------------
    // 5. BLOQUE ANIMALES (SECUESTRADOS / RESCATADOS)
    // ------------------------------------------------------------------------
    const animRows = db
      .prepare(
        `
        SELECT
          p.anio_estadistico AS anio,
          p.mes_estadistico AS mes,
          an.accion,
          COALESCE(an.origen, 'NO_APLICA') AS origen,
          an.especie,
          SUM(an.cantidad) AS total
        FROM animales_involucrados an
        JOIN procedimientos p ON p.id = an.procedimiento_id
        WHERE p.clase_registro = 'PROCEDIMIENTO' AND ${periodWhereP}${depConditionP}
        GROUP BY p.anio_estadistico, p.mes_estadistico, an.accion, COALESCE(an.origen, 'NO_APLICA'), an.especie
        ORDER BY an.accion ASC, an.especie ASC
      `
      )
      .all(...queryParams) as Array<{
      anio: number;
      mes: number;
      accion: string;
      origen: string;
      especie: string;
      total: number;
    }>;

    const animGroups = new Map<
      string,
      { accion: string; especie: string; origen: string; vals: Record<string, number>; total: number }
    >();
    let totalAnimales = 0;

    for (const r of animRows) {
      const gk = `${r.accion}__${r.especie}__${r.origen}`;
      if (!animGroups.has(gk)) {
        animGroups.set(gk, {
          accion: r.accion,
          especie: r.especie,
          origen: r.origen,
          vals: emptyMonthMap(),
          total: 0,
        });
      }
      const g = animGroups.get(gk)!;
      const mk = `${r.anio}-${String(r.mes).padStart(2, '0')}`;
      if (mk in g.vals) {
        g.vals[mk] += Number(r.total);
        g.total += Number(r.total);
        totalAnimales += Number(r.total);
      }
    }

    for (const [gk, g] of animGroups.entries()) {
      filas.push({
        id: `anim-${gk}`,
        bloque: 'ANIMALES',
        rubro: `ANIMALES (${g.accion}S)`,
        concepto: g.especie,
        origen: formatOrigenLabel(g.origen),
        unidad_codigo: 'UNID',
        unidad_nombre: 'Cabezas / Ejemplares',
        tipo_dato: 'ENTERO',
        valoresMensuales: g.vals,
        total: g.total,
      });
    }

    // ------------------------------------------------------------------------
    // 6. BLOQUE SECUESTROS DE ELEMENTOS (Separando estrictamente cada UNIDAD DE MEDIDA y ORIGEN)
    // Si no hay filtro por dependencia, se apoya directamente en vw_estadisticas_mensuales_secuestros
    // ------------------------------------------------------------------------
    let secRows: Array<{
      anio: number;
      mes: number;
      rubro: string;
      subcategoria: string;
      origen: string;
      unidad_codigo: string;
      total_cantidad: number;
      cantidad_procedimientos: number;
    }>;

    if (!dependenciaId) {
      const viewWhere =
        modo === 'CICLO_NOV_OCT'
          ? '((v.anio = ? AND v.mes IN (11, 12)) OR (v.anio = ? AND v.mes BETWEEN 1 AND 10))'
          : '(v.anio = ?)';
      secRows = db
        .prepare(
          `
          SELECT
            v.anio,
            v.mes,
            v.rubro,
            v.subcategoria,
            v.origen,
            v.unidad_codigo,
            v.total_cantidad,
            v.cantidad_procedimientos
          FROM vw_estadisticas_mensuales_secuestros v
          WHERE ${viewWhere}
          ORDER BY v.rubro ASC, v.subcategoria ASC, v.unidad_codigo ASC, v.origen ASC
        `
        )
        .all(...baseParams) as any;
    } else {
      secRows = db
        .prepare(
          `
          SELECT
            p.anio_estadistico AS anio,
            p.mes_estadistico AS mes,
            c.rubro,
            c.subcategoria,
            s.origen,
            s.unidad_codigo,
            SUM(s.cantidad) AS total_cantidad,
            COUNT(DISTINCT p.id) AS cantidad_procedimientos
          FROM secuestros_elementos s
          JOIN procedimientos p ON p.id = s.procedimiento_id
          JOIN cat_categorias_secuestro c ON c.id = s.categoria_id
          WHERE p.clase_registro = 'PROCEDIMIENTO' AND ${periodWhereP}${depConditionP}
          GROUP BY
            p.anio_estadistico,
            p.mes_estadistico,
            c.rubro,
            c.subcategoria,
            s.origen,
            s.unidad_codigo
          ORDER BY c.rubro ASC, c.subcategoria ASC, s.unidad_codigo ASC, s.origen ASC
        `
        )
        .all(...queryParams) as any;
    }

    const secGroups = new Map<
      string,
      {
        rubro: string;
        subcategoria: string;
        origen: string;
        unidad_codigo: string;
        vals: Record<string, number>;
        total: number;
        procs: number;
      }
    >();

    // Registrar qué categorías del catálogo ya tienen movimiento
    const categoriasConMovimiento = new Set<string>();

    for (const r of secRows) {
      const gk = `${r.rubro}__${r.subcategoria}__${r.origen}__${r.unidad_codigo}`;
      categoriasConMovimiento.add(`${r.rubro}__${r.subcategoria}`);
      if (!secGroups.has(gk)) {
        secGroups.set(gk, {
          rubro: r.rubro,
          subcategoria: r.subcategoria,
          origen: r.origen,
          unidad_codigo: r.unidad_codigo,
          vals: emptyMonthMap(),
          total: 0,
          procs: 0,
        });
      }
      const g = secGroups.get(gk)!;
      const mk = `${r.anio}-${String(r.mes).padStart(2, '0')}`;
      if (mk in g.vals) {
        const cant = Number(r.total_cantidad);
        g.vals[mk] = Number((g.vals[mk] + cant).toFixed(3));
        g.total = Number((g.total + cant).toFixed(3));
        g.procs += Number(r.cantidad_procedimientos || 0);
      }
    }

    // Si incluirSinMovimiento está activo, agregar las subcategorías activas del catálogo que tuvieron 0
    if (incluirSinMovimiento) {
      const allCats = db
        .prepare(
          'SELECT rubro, subcategoria, permite_origen, unidad_defecto FROM cat_categorias_secuestro WHERE activo = 1 ORDER BY rubro ASC, subcategoria ASC'
        )
        .all() as Array<{
        rubro: string;
        subcategoria: string;
        permite_origen: number;
        unidad_defecto: string | null;
      }>;

      for (const cat of allCats) {
        const ck = `${cat.rubro}__${cat.subcategoria}`;
        if (!categoriasConMovimiento.has(ck)) {
          const unidad = cat.unidad_defecto || 'UNID';
          const origenDef = cat.permite_origen ? 'PROCESAL_CAUSA' : 'NO_APLICA';
          const gk = `${cat.rubro}__${cat.subcategoria}__${origenDef}__${unidad}`;
          secGroups.set(gk, {
            rubro: cat.rubro,
            subcategoria: cat.subcategoria,
            origen: origenDef,
            unidad_codigo: unidad,
            vals: emptyMonthMap(),
            total: 0,
            procs: 0,
          });
        }
      }
    }

    const sortedSecEntries = Array.from(secGroups.entries()).sort((a, b) => {
      const ga = a[1];
      const gb = b[1];
      return (
        ga.rubro.localeCompare(gb.rubro, 'es') ||
        ga.subcategoria.localeCompare(gb.subcategoria, 'es') ||
        ga.unidad_codigo.localeCompare(gb.unidad_codigo, 'es') ||
        ga.origen.localeCompare(gb.origen, 'es')
      );
    });

    for (const [gk, g] of sortedSecEntries) {
      const uInfo = unidadesMap.get(g.unidad_codigo) || {
        nombre: g.unidad_codigo,
        tipo_dato: 'DECIMAL' as const,
      };
      filas.push({
        id: `sec-${gk}`,
        bloque: 'SECUESTROS',
        rubro: g.rubro,
        concepto: g.subcategoria,
        origen: formatOrigenLabel(g.origen),
        unidad_codigo: g.unidad_codigo,
        unidad_nombre: uInfo.nombre,
        tipo_dato: uInfo.tipo_dato,
        valoresMensuales: g.vals,
        total: g.total,
        procedimientosAsociados: g.procs,
      });
    }

    const etiquetaPeriodo =
      modo === 'CICLO_NOV_OCT'
        ? `Ciclo Operativo Noviembre ${anioBase} – Octubre ${anioBase + 1}`
        : `Año Calendario ${anioBase} (Enero – Diciembre)`;

    res.json({
      modoPeriodo: modo,
      anioBase,
      etiquetaPeriodo,
      dependenciaId,
      dependenciaNombre: depNombre,
      meses,
      resumenTarjetas: {
        totalProcedimientos: totalCausas + totalInfracciones,
        totalCausas,
        totalInfracciones,
        totalLey26735,
        totalAllanamientosPositivos: totAllPos,
        totalPersonasAfectadas,
        totalVehiculosSecuestrados,
        totalAnimalesSecuestradosRescatados: totalAnimales,
      },
      filas,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error al calcular la matriz estadística mensual.' });
  }
});


// ============================================================================
// ESTADÍSTICA DELICTUAL INTEGRAL Y COMPARATIVA (ALIMENTADA POR EL MAPA / WIZARD)
// Dimensiones: Franja Horaria, Lugar del Hecho, Delito y Modus Operandi,
// Arma Utilizada, Vehículo Utilizado, Elementos Sustraídos y Datos del Mencionado.
// Soporta comparación directa entre Período A y Período B (Semanas, Meses, Años).
// ============================================================================

interface ItemConteo {
  etiqueta: string;
  cantidad: number;
  porcentaje: number;
  color?: string;
}

function parseArrayJsonSafe(val: unknown): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(String).filter(Boolean);
  try {
    const parsed = JSON.parse(String(val));
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function ordenarConteo(mapa: Map<string, { count: number; color?: string }>, baseTotal: number): ItemConteo[] {
  const denom = Math.max(1, baseTotal);
  return Array.from(mapa.entries())
    .map(([etiqueta, info]) => ({
      etiqueta,
      cantidad: info.count,
      porcentaje: Math.round((info.count / denom) * 1000) / 10,
      ...(info.color ? { color: info.color } : {}),
    }))
    .sort((a, b) => b.cantidad - a.cantidad || a.etiqueta.localeCompare(b.etiqueta, 'es'));
}

const ETIQUETA_SITUACION: Record<string, string> = {
  DEMORADO: 'Demorado / Aprehendido',
  PROCESAL: 'Procesal (Causa judicial)',
  CONTRAVENCIONAL: 'Contravencional / Infracción',
  CAPTURA: 'Pedido de captura / Detención',
  APREHENDIDO: 'Demorado / Aprehendido',
  DETENIDO: 'Detenido judicial',
  IDENTIFICADO: 'Identificado en control',
  NO_CONSTA: 'No consta situación',
};

const ETIQUETA_SEXO: Record<string, string> = {
  MASCULINO: 'Masculino',
  FEMENINO: 'Femenino',
  OTRO: 'Otro',
  NO_CONSTA: 'No consta',
};

interface FiltrosCruzados {
  delitoLabel?: string;
  franjaLabel?: string;
  lugarLabel?: string;
  armaLabel?: string;
  vehiculoLabel?: string;
  regionalLabel?: string;
}

const ETIQUETA_REGIONAL_MAP: Record<string, { label: string; color: string }> = {
  'UNIDAD REGIONAL CAPITAL': { label: 'Regional Capital', color: '#E11D48' },
  'UNIDAD REGIONAL NORTE': { label: 'Regional Norte', color: '#2563EB' },
  'UNIDAD REGIONAL SUR': { label: 'Regional Sur', color: '#D97706' },
  'UNIDAD REGIONAL OESTE': { label: 'Regional Oeste', color: '#9333EA' },
  'UNIDAD REGIONAL ESTE': { label: 'Regional Este', color: '#059669' },
};

function resolverEtiquetaRegional(urRaw: unknown): { label: string; color: string } {
  const ur = String(urRaw || '').trim();
  if (ur && ETIQUETA_REGIONAL_MAP[ur]) return ETIQUETA_REGIONAL_MAP[ur];
  return { label: ur ? ur.replace(/^UNIDAD\s+/i, '') : 'Sin regional asignada', color: '#64748B' };
}

type ClaveFranja = 'MADRUGADA' | 'MANANA' | 'VESPERTINA' | 'SIESTA' | 'TARDE' | 'NOCHE' | 'SIN_DATO';

function resolverFranjaKey(franjaRaw: unknown, fechaHoraRaw: unknown): ClaveFranja {
  const fh = String(franjaRaw || '');
  if (
    fh === 'MADRUGADA' ||
    fh === 'MANANA' ||
    fh === 'VESPERTINA' ||
    fh === 'SIESTA' ||
    fh === 'TARDE' ||
    fh === 'NOCHE'
  ) {
    return fh;
  }
  const timePart = String(fechaHoraRaw || '').split(/[T ]/)[1] || '';
  const hh = Number(timePart.slice(0, 2));
  if (timePart.length >= 2 && Number.isFinite(hh)) {
    if (hh <= 4) return 'MADRUGADA';
    if (hh <= 8) return 'MANANA';
    if (hh <= 12) return 'VESPERTINA';
    if (hh <= 16) return 'SIESTA';
    if (hh <= 19) return 'TARDE';
    return 'NOCHE';
  }
  return 'SIN_DATO';
}

const ETIQUETA_FRANJA_MAP: Record<ClaveFranja, string> = {
  MADRUGADA: 'Madrugada (00:00-04:59)',
  MANANA: 'Mañana (05:00-08:59)',
  VESPERTINA: 'Vespertina (09:00-12:59)',
  SIESTA: 'Siesta (13:00-16:59)',
  TARDE: 'Tarde (17:00-19:59)',
  NOCHE: 'Noche (20:00-23:59)',
  SIN_DATO: 'Sin hora especificada',
};

function normalizarArmasEstadistica(raw: unknown): string[] {
  const armas = parseArrayJsonSafe(raw)
    .map((a) => String(a || '').trim())
    .filter((a) => Boolean(a) && a.toLowerCase() !== 'no consta' && a.toLowerCase() !== 'ninguna / no consta');
  return armas.length === 0 ? ['Ninguna'] : armas;
}

function calcularEstadisticaPeriodo(
  db: ReturnType<typeof getDb>,
  baseConds: string[],
  baseParams: Array<string | number>,
  fechaDesde?: string,
  fechaHasta?: string,
  cruzados?: FiltrosCruzados
) {
  const conds = [...baseConds];
  const params = [...baseParams];

  if (fechaDesde) {
    conds.push('substr(p.fecha_hora, 1, 10) >= ?');
    params.push(fechaDesde.slice(0, 10));
  }
  if (fechaHasta) {
    conds.push('substr(p.fecha_hora, 1, 10) <= ?');
    params.push(fechaHasta.slice(0, 10));
  }

  const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `
      SELECT
        p.id,
        p.clase_registro,
        p.fecha_hora,
        p.nro_expediente_acta,
        p.estado_hecho,
        p.resuelto,
        p.franja_horaria,
        p.armas_utilizadas,
        p.vehiculos_utilizados,
        p.localidad_paraje,
        p.direccion_hecho,
        d.nombre AS dependencia_nombre,
        j.nombre AS jurisdiccion_nombre,
        j.unidad_regional AS unidad_regional,
        lh.nombre AS lugar_hecho_nombre,
        dl.nombre AS detalle_lugar_nombre,
        del.nombre AS delito_nombre,
        t.nombre AS tipificacion_nombre,
        t.color_pin,
        mo.nombre AS modus_operandi_nombre
      FROM procedimientos p
      LEFT JOIN cat_dependencias d ON d.id = p.dependencia_id
      LEFT JOIN cat_jurisdicciones j ON j.id = p.jurisdiccion_id
      LEFT JOIN cat_lugares_hecho lh ON lh.id = p.lugar_hecho_id
      LEFT JOIN cat_detalles_lugar dl ON dl.id = p.detalle_lugar_id
      LEFT JOIN cat_delitos del ON del.id = p.delito_id
      LEFT JOIN cat_tipificaciones_mapa t ON t.id = p.tipificacion_id
      LEFT JOIN cat_modus_operandi mo ON mo.id = p.modus_operandi_id
      ${whereSql}
      ORDER BY p.fecha_hora DESC, p.id DESC
    `
    )
    .all(...params) as Array<Record<string, any>>;

  const rowsFiltradas = rows.filter((r) => {
    if (cruzados?.delitoLabel) {
      const dl = String(r.delito_nombre || r.tipificacion_nombre || 'Sin tipificar');
      const ml = String(r.modus_operandi_nombre || 'Sin modus especificado');
      if (dl !== cruzados.delitoLabel && `${dl} — ${ml}` !== cruzados.delitoLabel) return false;
    }
    if (cruzados?.franjaLabel) {
      const fk = resolverFranjaKey(r.franja_horaria, r.fecha_hora);
      if (ETIQUETA_FRANJA_MAP[fk] !== cruzados.franjaLabel) return false;
    }
    if (cruzados?.lugarLabel) {
      const lug = String(r.lugar_hecho_nombre || 'Ámbito rural / Sin especificar');
      if (lug !== cruzados.lugarLabel) return false;
    }
    if (cruzados?.armaLabel) {
      const lista = normalizarArmasEstadistica(r.armas_utilizadas);
      if (!lista.includes(cruzados.armaLabel)) return false;
    }
    if (cruzados?.vehiculoLabel) {
      const vehs = parseArrayJsonSafe(r.vehiculos_utilizados);
      const lista = vehs.length === 0 ? ['No consta'] : vehs;
      if (!lista.includes(cruzados.vehiculoLabel)) return false;
    }
    if (cruzados?.regionalLabel) {
      const reg = resolverEtiquetaRegional(r.unidad_regional).label;
      if (reg !== cruzados.regionalLabel) return false;
    }
    return true;
  });

  const total = rowsFiltradas.length;
  let procedimientos = 0;
  let hechos = 0;
  let esclarecidos = 0;
  let enInvestigacion = 0;
  let activos = 0;
  let archivados = 0;

  const franjaCounts: Record<ClaveFranja, number> = {
    MADRUGADA: 0,
    MANANA: 0,
    VESPERTINA: 0,
    SIESTA: 0,
    TARDE: 0,
    NOCHE: 0,
    SIN_DATO: 0,
  };

  const lugarMap = new Map<string, { count: number }>();
  const detalleLugarMap = new Map<string, { count: number }>();
  const delitoGroupMap = new Map<
    string,
    { count: number; color: string; modusMap: Map<string, number> }
  >();
  const delitoModusFlatMap = new Map<string, { count: number; color?: string }>();
  const armaMap = new Map<string, { count: number }>();
  const vehiculoMap = new Map<string, { count: number }>();
  const dependenciaMap = new Map<string, { count: number }>();
  const regionalMap = new Map<string, { count: number; color?: string }>();
  const jurisdiccionMap = new Map<string, { count: number }>();
  const evolucionMap = new Map<string, { label: string; proc: number; hecho: number; total: number }>();

  const procIds: number[] = [];
  const procIndex = new Map<
    number,
    { fecha_hora: string; nro_expediente_acta: string | null; delito: string; jurisdiccion: string }
  >();

  for (const r of rowsFiltradas) {
    const id = Number(r.id);
    procIds.push(id);

    const delitoLabel = String(r.delito_nombre || r.tipificacion_nombre || 'Sin tipificar');
    const modusLabel = String(r.modus_operandi_nombre || 'Sin modus especificado');
    const colorPin = String(r.color_pin || '#15803D');

    procIndex.set(id, {
      fecha_hora: String(r.fecha_hora || ''),
      nro_expediente_acta: r.nro_expediente_acta ? String(r.nro_expediente_acta) : null,
      delito: delitoLabel,
      jurisdiccion: String(r.jurisdiccion_nombre || r.dependencia_nombre || '—'),
    });

    if (r.clase_registro === 'PROCEDIMIENTO') procedimientos++;
    else hechos++;

    if (r.estado_hecho === 'ESCLARECIDO' || Boolean(r.resuelto)) esclarecidos++;
    else if (r.estado_hecho === 'EN_INVESTIGACION') enInvestigacion++;
    else if (r.estado_hecho === 'ARCHIVADO') archivados++;
    else activos++;

    // 1. Franja Horaria (6 franjas oficiales con inferencia automática desde la hora)
    const fKey = resolverFranjaKey(r.franja_horaria, r.fecha_hora);
    franjaCounts[fKey] += 1;

    // 2. Lugar del hecho y Detalle
    const lug = String(r.lugar_hecho_nombre || 'Ámbito rural / Sin especificar');
    lugarMap.set(lug, { count: (lugarMap.get(lug)?.count || 0) + 1 });
    if (r.detalle_lugar_nombre) {
      const det = `${lug} · ${r.detalle_lugar_nombre}`;
      detalleLugarMap.set(det, { count: (detalleLugarMap.get(det)?.count || 0) + 1 });
    }

    // 3. Delito y Modus Operandi
    const dPrev = delitoGroupMap.get(delitoLabel) || {
      count: 0,
      color: colorPin,
      modusMap: new Map<string, number>(),
    };
    dPrev.count += 1;
    dPrev.modusMap.set(modusLabel, (dPrev.modusMap.get(modusLabel) || 0) + 1);
    delitoGroupMap.set(delitoLabel, dPrev);

    const dmKey = `${delitoLabel} — ${modusLabel}`;
    delitoModusFlatMap.set(dmKey, {
      count: (delitoModusFlatMap.get(dmKey)?.count || 0) + 1,
      color: colorPin,
    });

    // 4. Arma utilizada (sin "No consta")
    const armas = normalizarArmasEstadistica(r.armas_utilizadas);
    for (const a of armas) {
      armaMap.set(a, { count: (armaMap.get(a)?.count || 0) + 1 });
    }

    // 5. Vehículo utilizado
    const vehs = parseArrayJsonSafe(r.vehiculos_utilizados);
    if (vehs.length === 0) {
      vehiculoMap.set('No consta', { count: (vehiculoMap.get('No consta')?.count || 0) + 1 });
    } else {
      for (const v of vehs) {
        vehiculoMap.set(v, { count: (vehiculoMap.get(v)?.count || 0) + 1 });
      }
    }

    // Dependencia, Regional y Jurisdicción
    const depNombre = String(r.dependencia_nombre || 'Sin dependencia');
    dependenciaMap.set(depNombre, { count: (dependenciaMap.get(depNombre)?.count || 0) + 1 });
    const regInfo = resolverEtiquetaRegional(r.unidad_regional);
    regionalMap.set(regInfo.label, {
      count: (regionalMap.get(regInfo.label)?.count || 0) + 1,
      color: regInfo.color,
    });
    if (r.jurisdiccion_nombre) {
      const jn = String(r.jurisdiccion_nombre);
      jurisdiccionMap.set(jn, { count: (jurisdiccionMap.get(jn)?.count || 0) + 1 });
    }

    // Evolución mensual
    const ym = String(r.fecha_hora || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) {
      const [yy, mm] = ym.split('-').map(Number);
      const lbl = `${MESES_CORTOS[(mm - 1) % 12]} ${String(yy).slice(-2)}`;
      const ev = evolucionMap.get(ym) || { label: lbl, proc: 0, hecho: 0, total: 0 };
      if (r.clase_registro === 'PROCEDIMIENTO') ev.proc += 1;
      else ev.hecho += 1;
      ev.total += 1;
      evolucionMap.set(ym, ev);
    }
  }

  // 6. Elementos sustraídos y 7. Datos del mencionado (Causantes + Personas involucradas)
  const sustraidosMap = new Map<string, { count: number }>();
  const situacionMencMap = new Map<string, { count: number }>();
  const sexoMencMap = new Map<string, { count: number }>();
  const edadMencMap = new Map<string, { count: number }>();
  const listadoMencionados: Array<{
    id: string;
    procedimiento_id: number;
    nro_expediente_acta: string | null;
    fecha_hora: string;
    delito: string;
    jurisdiccion: string;
    apellido_nombre: string;
    alias: string;
    dni: string;
    edad: number | null;
    sexo: string;
    situacion_procesal: string;
    direccion: string;
    descripcion: string;
  }> = [];

  if (procIds.length > 0) {
    // Consultar en lotes seguros de 400 IDs para SQLite
    for (let offset = 0; offset < procIds.length; offset += 400) {
      const chunk = procIds.slice(offset, offset + 400);
      const placeholders = chunk.map(() => '?').join(',');

      const elemRows = db
        .prepare(
          `SELECT procedimiento_id, elemento FROM elementos_sustraidos WHERE procedimiento_id IN (${placeholders})`
        )
        .all(...chunk) as Array<{ procedimiento_id: number; elemento: string }>;

      for (const er of elemRows) {
        const nom = String(er.elemento || '').trim();
        if (!nom) continue;
        sustraidosMap.set(nom, { count: (sustraidosMap.get(nom)?.count || 0) + 1 });
      }

      const causantesRows = db
        .prepare(
          `SELECT * FROM causantes_hecho WHERE procedimiento_id IN (${placeholders}) ORDER BY id DESC`
        )
        .all(...chunk) as Array<Record<string, any>>;

      const procsConCausante = new Set<number>();

      for (const c of causantesRows) {
        const pid = Number(c.procedimiento_id);
        procsConCausante.add(pid);
        const meta = procIndex.get(pid);
        const sitKey = String(c.situacion_procesal || 'NO_CONSTA');
        const sitLabel = ETIQUETA_SITUACION[sitKey] || sitKey;
        const sexoKey = String(c.sexo || 'NO_CONSTA');
        const sexoLabel = ETIQUETA_SEXO[sexoKey] || sexoKey;
        const edadNum = c.edad !== null && c.edad !== undefined && c.edad !== '' ? Number(c.edad) : null;

        let rangoEdad = 'Edad no consta';
        if (edadNum !== null && Number.isFinite(edadNum)) {
          if (edadNum < 18) rangoEdad = 'Menor (< 18 años)';
          else if (edadNum <= 25) rangoEdad = '18 a 25 años';
          else if (edadNum <= 35) rangoEdad = '26 a 35 años';
          else if (edadNum <= 50) rangoEdad = '36 a 50 años';
          else rangoEdad = 'Más de 50 años';
        }

        situacionMencMap.set(sitLabel, { count: (situacionMencMap.get(sitLabel)?.count || 0) + 1 });
        sexoMencMap.set(sexoLabel, { count: (sexoMencMap.get(sexoLabel)?.count || 0) + 1 });
        edadMencMap.set(rangoEdad, { count: (edadMencMap.get(rangoEdad)?.count || 0) + 1 });

        listadoMencionados.push({
          id: `caus-${c.id}`,
          procedimiento_id: pid,
          nro_expediente_acta: meta?.nro_expediente_acta || null,
          fecha_hora: meta?.fecha_hora || '',
          delito: meta?.delito || '—',
          jurisdiccion: meta?.jurisdiccion || '—',
          apellido_nombre: String(c.apellido_nombre || 'Sin identificar'),
          alias: String(c.alias || ''),
          dni: String(c.dni || ''),
          edad: edadNum,
          sexo: sexoLabel,
          situacion_procesal: sitLabel,
          direccion: String(c.direccion || ''),
          descripcion: String(c.descripcion || ''),
        });
      }

      // Sumar personas_involucradas de registros previos al wizard que no tengan fila en causantes_hecho
      const persRows = db
        .prepare(
          `SELECT * FROM personas_involucradas WHERE procedimiento_id IN (${placeholders}) ORDER BY id DESC`
        )
        .all(...chunk) as Array<Record<string, any>>;

      for (const pe of persRows) {
        const pid = Number(pe.procedimiento_id);
        if (procsConCausante.has(pid)) continue;
        const meta = procIndex.get(pid);
        const cant = Math.max(1, Number(pe.cantidad || 1));
        const sitKey = String(pe.situacion || 'NO_CONSTA');
        const sitLabel = ETIQUETA_SITUACION[sitKey] || sitKey;
        const edadNum = pe.edad !== null && pe.edad !== undefined && pe.edad !== '' ? Number(pe.edad) : null;

        situacionMencMap.set(sitLabel, { count: (situacionMencMap.get(sitLabel)?.count || 0) + cant });

        if (pe.apellido_nombre || pe.dni || cant > 0) {
          listadoMencionados.push({
            id: `pers-${pe.id}`,
            procedimiento_id: pid,
            nro_expediente_acta: meta?.nro_expediente_acta || null,
            fecha_hora: meta?.fecha_hora || '',
            delito: meta?.delito || '—',
            jurisdiccion: meta?.jurisdiccion || '—',
            apellido_nombre: String(pe.apellido_nombre || `${cant} persona(s) registrada(s)`),
            alias: '',
            dni: String(pe.dni || ''),
            edad: edadNum,
            sexo: 'No consta',
            situacion_procesal: sitLabel,
            direccion: '',
            descripcion: String(pe.observaciones || ''),
          });
        }
      }
    }
  }

  const denom = Math.max(1, total);
  const franjaHoraria: ItemConteo[] = [
    { etiqueta: 'Madrugada (00:00-04:59)', cantidad: franjaCounts.MADRUGADA, porcentaje: Math.round((franjaCounts.MADRUGADA / denom) * 1000) / 10, color: '#6366F1' },
    { etiqueta: 'Mañana (05:00-08:59)', cantidad: franjaCounts.MANANA, porcentaje: Math.round((franjaCounts.MANANA / denom) * 1000) / 10, color: '#0EA5E9' },
    { etiqueta: 'Vespertina (09:00-12:59)', cantidad: franjaCounts.VESPERTINA, porcentaje: Math.round((franjaCounts.VESPERTINA / denom) * 1000) / 10, color: '#14B8A6' },
    { etiqueta: 'Siesta (13:00-16:59)', cantidad: franjaCounts.SIESTA, porcentaje: Math.round((franjaCounts.SIESTA / denom) * 1000) / 10, color: '#EAB308' },
    { etiqueta: 'Tarde (17:00-19:59)', cantidad: franjaCounts.TARDE, porcentaje: Math.round((franjaCounts.TARDE / denom) * 1000) / 10, color: '#F97316' },
    { etiqueta: 'Noche (20:00-23:59)', cantidad: franjaCounts.NOCHE, porcentaje: Math.round((franjaCounts.NOCHE / denom) * 1000) / 10, color: '#1E293B' },
    ...(franjaCounts.SIN_DATO > 0
      ? [{ etiqueta: 'Sin hora especificada', cantidad: franjaCounts.SIN_DATO, porcentaje: Math.round((franjaCounts.SIN_DATO / denom) * 1000) / 10, color: '#94A3B8' }]
      : []),
  ];

  const delitosAgrupados = Array.from(delitoGroupMap.entries())
    .map(([delito, info]) => ({
      etiqueta: delito,
      cantidad: info.count,
      porcentaje: Math.round((info.count / denom) * 1000) / 10,
      color: info.color,
      modus: Array.from(info.modusMap.entries())
        .map(([m, c]) => ({ etiqueta: m, cantidad: c, porcentaje: Math.round((c / Math.max(1, info.count)) * 1000) / 10 }))
        .sort((a, b) => b.cantidad - a.cantidad),
    }))
    .sort((a, b) => b.cantidad - a.cantidad);

  const totalMenc = Array.from(situacionMencMap.values()).reduce((acc, v) => acc + v.count, 0);
  const totalSust = Array.from(sustraidosMap.values()).reduce((acc, v) => acc + v.count, 0);

  return {
    kpis: {
      total,
      procedimientos,
      hechos,
      esclarecidos,
      enInvestigacion,
      activos,
      archivados,
      tasaEsclarecimiento: total > 0 ? Math.round((esclarecidos / total) * 100) : 0,
      totalMencionados: totalMenc,
      totalElementosSustraidos: totalSust,
    },
    franjaHoraria,
    lugarHecho: ordenarConteo(lugarMap, total),
    detalleLugar: ordenarConteo(detalleLugarMap, total),
    delitosAgrupados,
    delitoModus: ordenarConteo(delitoModusFlatMap, total),
    armaUtilizada: ordenarConteo(armaMap, total),
    vehiculoUtilizado: ordenarConteo(vehiculoMap, total),
    elementosSustraidos: ordenarConteo(sustraidosMap, Math.max(1, totalSust)),
    dependencias: ordenarConteo(dependenciaMap, total),
    regionales: ordenarConteo(regionalMap, total),
    jurisdicciones: ordenarConteo(jurisdiccionMap, total),
    mencionados: {
      total: totalMenc,
      porSituacion: ordenarConteo(situacionMencMap, Math.max(1, totalMenc)),
      porSexo: ordenarConteo(sexoMencMap, Math.max(1, totalMenc)),
      porRangoEdad: ordenarConteo(edadMencMap, Math.max(1, totalMenc)),
      listado: listadoMencionados,
    },
    evolucionMensual: Array.from(evolucionMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ym, v]) => ({ clave: ym, ...v })),
  };
}

estadisticasRouter.get('/delictual', (req, res) => {
  try {
    const db = getDb();
    const baseConds: string[] = [];
    const baseParams: Array<string | number> = [];

    if (req.query.dependencia_id) {
      baseConds.push('p.dependencia_id = ?');
      baseParams.push(Number(req.query.dependencia_id));
    }
    if (req.query.delito_id) {
      baseConds.push('p.delito_id = ?');
      baseParams.push(Number(req.query.delito_id));
    }
    if (req.query.clase_registro) {
      baseConds.push('p.clase_registro = ?');
      baseParams.push(String(req.query.clase_registro));
    }
    if (req.query.unidad_regional) {
      baseConds.push(
        'EXISTS (SELECT 1 FROM cat_jurisdicciones j2 WHERE j2.id = p.jurisdiccion_id AND j2.unidad_regional = ?)'
      );
      baseParams.push(String(req.query.unidad_regional));
    }
    if (req.query.jurisdiccion_ids) {
      const jurIds = String(req.query.jurisdiccion_ids)
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (jurIds.length === 1) {
        baseConds.push('p.jurisdiccion_id = ?');
        baseParams.push(jurIds[0]);
      } else if (jurIds.length > 1) {
        baseConds.push(`p.jurisdiccion_id IN (${jurIds.map(() => '?').join(',')})`);
        baseParams.push(...jurIds);
      }
    }

    if (req.query.sustraido_label) {
      baseConds.push(
        'EXISTS (SELECT 1 FROM elementos_sustraidos es WHERE es.procedimiento_id = p.id AND es.elemento = ?)'
      );
      baseParams.push(String(req.query.sustraido_label));
    }

    const cruzados: FiltrosCruzados = {
      delitoLabel: req.query.delito_label ? String(req.query.delito_label) : undefined,
      franjaLabel: req.query.franja_label ? String(req.query.franja_label) : undefined,
      lugarLabel: req.query.lugar_label ? String(req.query.lugar_label) : undefined,
      armaLabel: req.query.arma_label ? String(req.query.arma_label) : undefined,
      vehiculoLabel: req.query.vehiculo_label ? String(req.query.vehiculo_label) : undefined,
      regionalLabel: req.query.regional_label ? String(req.query.regional_label) : undefined,
    };

    const fechaDesde = req.query.fecha_desde ? String(req.query.fecha_desde) : undefined;
    const fechaHasta = req.query.fecha_hasta ? String(req.query.fecha_hasta) : undefined;
    const compDesde = req.query.comp_desde ? String(req.query.comp_desde) : undefined;
    const compHasta = req.query.comp_hasta ? String(req.query.comp_hasta) : undefined;

    const actual = calcularEstadisticaPeriodo(db, baseConds, baseParams, fechaDesde, fechaHasta, cruzados);
    const comparacion =
      compDesde || compHasta
        ? calcularEstadisticaPeriodo(db, baseConds, baseParams, compDesde, compHasta, cruzados)
        : null;

    res.json({
      actual,
      comparacion,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error al calcular la estadística delictual.' });
  }
});
