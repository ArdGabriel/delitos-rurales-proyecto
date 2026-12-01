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
