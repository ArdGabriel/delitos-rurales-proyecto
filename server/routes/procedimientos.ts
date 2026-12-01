import { Router } from 'express';
import { getDb, normalizeFechaHora } from '../db/connection.ts';

import { requireAdmin } from '../middleware/auth.ts';

export const procedimientosRouter = Router();

function etiquetaUsuario(req: any): string {
  const u = req.user;
  if (!u) return 'Sin identificar';
  return `${u.jerarquia_cargo ? u.jerarquia_cargo + ' ' : ''}${u.nombre_completo} (${u.username})`.slice(0, 80);
}

function parseCoord(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (Number.isNaN(num)) return null;
  return Number(num.toFixed(6));
}

function mapProcedimientoRow(row: any) {
  return {
    ...row,
    id: Number(row.id),
    anio_estadistico: Number(row.anio_estadistico),
    mes_estadistico: Number(row.mes_estadistico),
    dependencia_id: row.dependencia_id !== null ? Number(row.dependencia_id) : null,
    tipificacion_id: row.tipificacion_id !== null ? Number(row.tipificacion_id) : null,
    es_evasion_tributaria: Boolean(row.es_evasion_tributaria),
    latitud: row.latitud !== null ? Number(row.latitud) : null,
    longitud: row.longitud !== null ? Number(row.longitud) : null,
    total_allanamientos: Number(row.total_allanamientos || 0),
    total_personas: Number(row.total_personas || 0),
    total_vehiculos: Number(row.total_vehiculos || 0),
    total_animales: Number(row.total_animales || 0),
    total_secuestros: Number(row.total_secuestros || 0),
  };
}

procedimientosRouter.get('/', (req, res) => {
  try {
    const db = getDb();
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (req.query.fecha_desde) {
      conditions.push('substr(p.fecha_hora, 1, 10) >= ?');
      params.push(String(req.query.fecha_desde).slice(0, 10));
    }
    if (req.query.fecha_hasta) {
      conditions.push('substr(p.fecha_hora, 1, 10) <= ?');
      params.push(String(req.query.fecha_hasta).slice(0, 10));
    }
    if (req.query.dependencia_id) {
      conditions.push('p.dependencia_id = ?');
      params.push(Number(req.query.dependencia_id));
    }
    if (req.query.tipificacion_id) {
      conditions.push('p.tipificacion_id = ?');
      params.push(Number(req.query.tipificacion_id));
    }
    if (req.query.clase_registro) {
      conditions.push('p.clase_registro = ?');
      params.push(String(req.query.clase_registro));
    }
    if (req.query.tipo_procedimiento) {
      conditions.push('p.tipo_procedimiento = ?');
      params.push(String(req.query.tipo_procedimiento));
    }
    if (req.query.es_evasion_tributaria === 'true') {
      conditions.push('p.es_evasion_tributaria = 1');
    }
    if (req.query.estado_hecho) {
      const estados = String(req.query.estado_hecho)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (estados.length === 1) {
        conditions.push('p.estado_hecho = ?');
        params.push(estados[0]);
      } else if (estados.length > 1) {
        conditions.push(`p.estado_hecho IN (${estados.map(() => '?').join(',')})`);
        params.push(...estados);
      }
    }
    if (req.query.q) {
      const term = `%${String(req.query.q).trim()}%`;
      conditions.push(
        '(p.nro_expediente_acta LIKE ? OR p.localidad_paraje LIKE ? OR p.observaciones LIKE ? OR p.usuario_carga LIKE ? OR p.ley_aplicada LIKE ?)'
      );
      params.push(term, term, term, term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT
        p.*,
        d.nombre AS dependencia_nombre,
        d.zona AS dependencia_zona,
        t.nombre AS tipificacion_nombre,
        t.color_pin,
        t.icono,
        (SELECT COUNT(*) FROM allanamientos a WHERE a.procedimiento_id = p.id) AS total_allanamientos,
        (SELECT COALESCE(SUM(pe.cantidad), 0) FROM personas_involucradas pe WHERE pe.procedimiento_id = p.id) AS total_personas,
        (SELECT COALESCE(SUM(v.cantidad), 0) FROM vehiculos_secuestrados v WHERE v.procedimiento_id = p.id) AS total_vehiculos,
        (SELECT COALESCE(SUM(an.cantidad), 0) FROM animales_involucrados an WHERE an.procedimiento_id = p.id) AS total_animales,
        (SELECT COUNT(*) FROM secuestros_elementos s WHERE s.procedimiento_id = p.id) AS total_secuestros
      FROM procedimientos p
      LEFT JOIN cat_dependencias d ON d.id = p.dependencia_id
      LEFT JOIN cat_tipificaciones_mapa t ON t.id = p.tipificacion_id
      ${whereClause}
      ORDER BY p.fecha_hora DESC, p.id DESC
    `;

    const rows = db.prepare(sql).all(...params);
    res.json(rows.map(mapProcedimientoRow));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error al listar procedimientos.' });
  }
});

function getDetalleById(id: number) {
  const db = getDb();
  const proc = db
    .prepare(
      `
      SELECT
        p.*,
        d.nombre AS dependencia_nombre,
        d.zona AS dependencia_zona,
        t.nombre AS tipificacion_nombre,
        t.color_pin,
        t.icono
      FROM procedimientos p
      LEFT JOIN cat_dependencias d ON d.id = p.dependencia_id
      LEFT JOIN cat_tipificaciones_mapa t ON t.id = p.tipificacion_id
      WHERE p.id = ?
    `
    )
    .get(id) as any;

  if (!proc) return null;

  const allanamientos = db
    .prepare('SELECT * FROM allanamientos WHERE procedimiento_id = ? ORDER BY id ASC')
    .all(id)
    .map((a: any) => ({
      ...a,
      id: Number(a.id),
      procedimiento_id: Number(a.procedimiento_id),
      latitud: a.latitud !== null ? Number(a.latitud) : null,
      longitud: a.longitud !== null ? Number(a.longitud) : null,
    }));

  const personas = db
    .prepare('SELECT * FROM personas_involucradas WHERE procedimiento_id = ? ORDER BY id ASC')
    .all(id)
    .map((pe: any) => ({
      ...pe,
      id: Number(pe.id),
      procedimiento_id: Number(pe.procedimiento_id),
      cantidad: Number(pe.cantidad),
      edad: pe.edad !== null ? Number(pe.edad) : null,
    }));

  const vehiculos = db
    .prepare('SELECT * FROM vehiculos_secuestrados WHERE procedimiento_id = ? ORDER BY id ASC')
    .all(id)
    .map((v: any) => ({
      ...v,
      id: Number(v.id),
      procedimiento_id: Number(v.procedimiento_id),
      cantidad: Number(v.cantidad),
    }));

  const animales = db
    .prepare('SELECT * FROM animales_involucrados WHERE procedimiento_id = ? ORDER BY id ASC')
    .all(id)
    .map((an: any) => ({
      ...an,
      id: Number(an.id),
      procedimiento_id: Number(an.procedimiento_id),
      cantidad: Number(an.cantidad),
    }));

  const secuestros = db
    .prepare(
      `
      SELECT
        s.*,
        c.rubro,
        c.subcategoria,
        u.nombre AS unidad_nombre
      FROM secuestros_elementos s
      JOIN cat_categorias_secuestro c ON c.id = s.categoria_id
      JOIN cat_unidades_medida u ON u.codigo = s.unidad_codigo
      WHERE s.procedimiento_id = ?
      ORDER BY s.id ASC
    `
    )
    .all(id)
    .map((s: any) => ({
      ...s,
      id: Number(s.id),
      procedimiento_id: Number(s.procedimiento_id),
      categoria_id: Number(s.categoria_id),
      cantidad: Number(s.cantidad),
      valor_estimado_ars: s.valor_estimado_ars !== null ? Number(s.valor_estimado_ars) : null,
    }));

  return {
    ...mapProcedimientoRow({
      ...proc,
      total_allanamientos: allanamientos.length,
      total_personas: personas.reduce((acc, x) => acc + x.cantidad, 0),
      total_vehiculos: vehiculos.reduce((acc, x) => acc + x.cantidad, 0),
      total_animales: animales.reduce((acc, x) => acc + x.cantidad, 0),
      total_secuestros: secuestros.length,
    }),
    allanamientos,
    personas,
    vehiculos,
    animales,
    secuestros,
  };
}

procedimientosRouter.get('/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const detalle = getDetalleById(id);
    if (!detalle) {
      res.status(404).json({ error: 'Registro no encontrado.' });
      return;
    }
    res.json(detalle);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error al obtener el detalle del procedimiento.' });
  }
});

function saveChildBlocks(db: ReturnType<typeof getDb>, procedimientoId: number, body: any) {
  if (Array.isArray(body.allanamientos)) {
    const stmt = db.prepare(`
      INSERT INTO allanamientos (procedimiento_id, resultado, domicilio_zona, latitud, longitud, juzgado_interviniente, observaciones)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of body.allanamientos) {
      stmt.run(
        procedimientoId,
        a.resultado,
        a.domicilio_zona ? String(a.domicilio_zona).trim() : null,
        parseCoord(a.latitud),
        parseCoord(a.longitud),
        a.juzgado_interviniente ? String(a.juzgado_interviniente).trim() : null,
        a.observaciones ? String(a.observaciones).trim() : null
      );
    }
  }

  if (Array.isArray(body.personas)) {
    const stmt = db.prepare(`
      INSERT INTO personas_involucradas (procedimiento_id, situacion, cantidad, apellido_nombre, dni, edad, observaciones)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const pe of body.personas) {
      const cantidad = Math.max(1, Math.round(Number(pe.cantidad || 1)));
      const edad = pe.edad !== null && pe.edad !== undefined && pe.edad !== '' ? Number(pe.edad) : null;
      stmt.run(
        procedimientoId,
        pe.situacion,
        cantidad,
        pe.apellido_nombre ? String(pe.apellido_nombre).trim() : null,
        pe.dni ? String(pe.dni).trim() : null,
        edad,
        pe.observaciones ? String(pe.observaciones).trim() : null
      );
    }
  }

  if (Array.isArray(body.vehiculos)) {
    const stmt = db.prepare(`
      INSERT INTO vehiculos_secuestrados (procedimiento_id, tipo_vehiculo, motivo, cantidad, marca_modelo, dominio_patente, observaciones)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const v of body.vehiculos) {
      const cantidad = Math.max(1, Math.round(Number(v.cantidad || 1)));
      stmt.run(
        procedimientoId,
        v.tipo_vehiculo,
        v.motivo,
        cantidad,
        v.marca_modelo ? String(v.marca_modelo).trim() : null,
        v.dominio_patente ? String(v.dominio_patente).trim().toUpperCase() : null,
        v.observaciones ? String(v.observaciones).trim() : null
      );
    }
  }

  if (Array.isArray(body.animales)) {
    const stmt = db.prepare(`
      INSERT INTO animales_involucrados (procedimiento_id, accion, origen, especie, cantidad, detalle_especie)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const an of body.animales) {
      const cantidad = Math.max(1, Math.round(Number(an.cantidad || 1)));
      const origen = an.origen === 'PROCESAL' || an.origen === 'INFRACCION' ? an.origen : null;
      stmt.run(
        procedimientoId,
        an.accion,
        origen,
        an.especie,
        cantidad,
        an.detalle_especie ? String(an.detalle_especie).trim() : null
      );
    }
  }

  if (Array.isArray(body.secuestros)) {
    const stmt = db.prepare(`
      INSERT INTO secuestros_elementos (procedimiento_id, categoria_id, origen, cantidad, unidad_codigo, valor_estimado_ars, descripcion_detalle)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const getCat = db.prepare('SELECT permite_origen FROM cat_categorias_secuestro WHERE id = ?');
    const getUnidad = db.prepare('SELECT tipo_dato FROM cat_unidades_medida WHERE codigo = ?');

    for (const s of body.secuestros) {
      const categoriaId = Number(s.categoria_id);
      const catInfo = getCat.get(categoriaId) as { permite_origen: number } | undefined;
      if (!catInfo) {
        throw new Error(`Categoría de secuestro inválida (ID ${categoriaId}).`);
      }

      const unidadCodigo = String(s.unidad_codigo || '').trim().toUpperCase();
      const unidadInfo = getUnidad.get(unidadCodigo) as { tipo_dato: string } | undefined;
      if (!unidadInfo) {
        throw new Error(`Unidad de medida inválida (${unidadCodigo}).`);
      }

      const rawCantidad = Number(s.cantidad);
      if (Number.isNaN(rawCantidad) || rawCantidad < 0) {
        throw new Error('La cantidad del elemento secuestrado debe ser un número mayor o igual a 0.');
      }

      const cantidad =
        unidadInfo.tipo_dato === 'ENTERO' ? Math.round(rawCantidad) : Number(rawCantidad.toFixed(3));

      const origen = catInfo.permite_origen
        ? s.origen === 'PROCESAL_CAUSA' || s.origen === 'INFRACCION'
          ? s.origen
          : 'NO_APLICA'
        : 'NO_APLICA';

      const valorEstimado =
        s.valor_estimado_ars !== null && s.valor_estimado_ars !== undefined && s.valor_estimado_ars !== ''
          ? Number(Number(s.valor_estimado_ars).toFixed(2))
          : null;

      stmt.run(
        procedimientoId,
        categoriaId,
        origen,
        cantidad,
        unidadCodigo,
        valorEstimado,
        s.descripcion_detalle ? String(s.descripcion_detalle).trim() : null
      );
    }
  }
}

procedimientosRouter.post('/', (req, res) => {
  const db = getDb();
  try {
    const body = req.body || {};
    const clase_registro = body.clase_registro === 'HECHO_DENUNCIADO' ? 'HECHO_DENUNCIADO' : 'PROCEDIMIENTO';
    const fecha_hora = normalizeFechaHora(body.fecha_hora);
    const nro_expediente_acta = body.nro_expediente_acta ? String(body.nro_expediente_acta).trim() : null;
    const dependencia_id = body.dependencia_id ? Number(body.dependencia_id) : null;
    const tipo_procedimiento = body.tipo_procedimiento === 'INFRACCION' ? 'INFRACCION' : 'CAUSA';
    const tipificacion_id = body.tipificacion_id ? Number(body.tipificacion_id) : null;
    const es_evasion_tributaria = body.es_evasion_tributaria ? 1 : 0;
    const ley_aplicada = body.ley_aplicada
      ? String(body.ley_aplicada).trim()
      : es_evasion_tributaria
        ? 'Ley 26.735 - Régimen Penal Tributario'
        : null;
    const localidad_paraje = body.localidad_paraje ? String(body.localidad_paraje).trim() : null;
    const latitud = parseCoord(body.latitud);
    const longitud = parseCoord(body.longitud);
    const estado_hecho = ['ACTIVO', 'EN_INVESTIGACION', 'ESCLARECIDO', 'ARCHIVADO'].includes(body.estado_hecho)
      ? body.estado_hecho
      : 'ACTIVO';
    const observaciones = body.observaciones ? String(body.observaciones).trim() : null;
    const usuario_carga = etiquetaUsuario(req);

    db.exec('BEGIN IMMEDIATE;');
    try {
      const insertResult = db
        .prepare(
          `
          INSERT INTO procedimientos (
            clase_registro, fecha_hora, nro_expediente_acta, dependencia_id,
            tipo_procedimiento, tipificacion_id, ley_aplicada, es_evasion_tributaria,
            localidad_paraje, latitud, longitud, estado_hecho, observaciones, usuario_carga
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `
        )
        .run(
          clase_registro,
          fecha_hora,
          nro_expediente_acta,
          dependencia_id,
          tipo_procedimiento,
          tipificacion_id,
          ley_aplicada,
          es_evasion_tributaria,
          localidad_paraje,
          latitud,
          longitud,
          estado_hecho,
          observaciones,
          usuario_carga
        );

      const newId = Number(insertResult.lastInsertRowid);
      saveChildBlocks(db, newId, body);
      db.exec('COMMIT;');

      res.status(201).json(getDetalleById(newId));
    } catch (innerErr) {
      db.exec('ROLLBACK;');
      throw innerErr;
    }
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'No se pudo guardar el registro.' });
  }
});

procedimientosRouter.put('/:id', requireAdmin, (req, res) => {
  const db = getDb();
  try {
    const id = Number(req.params.id);
    const exists = db.prepare('SELECT id, usuario_carga FROM procedimientos WHERE id = ?').get(id);
    if (!exists) {
      res.status(404).json({ error: 'Registro no encontrado.' });
      return;
    }

    const body = req.body || {};
    const clase_registro = body.clase_registro === 'HECHO_DENUNCIADO' ? 'HECHO_DENUNCIADO' : 'PROCEDIMIENTO';
    const fecha_hora = normalizeFechaHora(body.fecha_hora);
    const nro_expediente_acta = body.nro_expediente_acta ? String(body.nro_expediente_acta).trim() : null;
    const dependencia_id = body.dependencia_id ? Number(body.dependencia_id) : null;
    const tipo_procedimiento = body.tipo_procedimiento === 'INFRACCION' ? 'INFRACCION' : 'CAUSA';
    const tipificacion_id = body.tipificacion_id ? Number(body.tipificacion_id) : null;
    const es_evasion_tributaria = body.es_evasion_tributaria ? 1 : 0;
    const ley_aplicada = body.ley_aplicada
      ? String(body.ley_aplicada).trim()
      : es_evasion_tributaria
        ? 'Ley 26.735 - Régimen Penal Tributario'
        : null;
    const localidad_paraje = body.localidad_paraje ? String(body.localidad_paraje).trim() : null;
    const latitud = parseCoord(body.latitud);
    const longitud = parseCoord(body.longitud);
    const estado_hecho = ['ACTIVO', 'EN_INVESTIGACION', 'ESCLARECIDO', 'ARCHIVADO'].includes(body.estado_hecho)
      ? body.estado_hecho
      : 'ACTIVO';
    const observaciones = body.observaciones ? String(body.observaciones).trim() : null;
    const usuario_carga = etiquetaUsuario(req);

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        `
        UPDATE procedimientos SET
          clase_registro = ?,
          fecha_hora = ?,
          nro_expediente_acta = ?,
          dependencia_id = ?,
          tipo_procedimiento = ?,
          tipificacion_id = ?,
          ley_aplicada = ?,
          es_evasion_tributaria = ?,
          localidad_paraje = ?,
          latitud = ?,
          longitud = ?,
          estado_hecho = ?,
          observaciones = ?,
          usuario_carga = ?
        WHERE id = ?
      `
      ).run(
        clase_registro,
        fecha_hora,
        nro_expediente_acta,
        dependencia_id,
        tipo_procedimiento,
        tipificacion_id,
        ley_aplicada,
        es_evasion_tributaria,
        localidad_paraje,
        latitud,
        longitud,
        estado_hecho,
        observaciones,
        (exists as any).usuario_carga ?? usuario_carga,
        id
      );

      db.prepare('DELETE FROM allanamientos WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM personas_involucradas WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM vehiculos_secuestrados WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM animales_involucrados WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM secuestros_elementos WHERE procedimiento_id = ?').run(id);

      saveChildBlocks(db, id, body);
      db.exec('COMMIT;');

      res.json(getDetalleById(id));
    } catch (innerErr) {
      db.exec('ROLLBACK;');
      throw innerErr;
    }
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'No se pudo actualizar el registro.' });
  }
});

procedimientosRouter.patch('/:id/estado', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const estado = String(req.body.estado_hecho || '').trim();
    if (!['ACTIVO', 'EN_INVESTIGACION', 'ESCLARECIDO', 'ARCHIVADO'].includes(estado)) {
      res.status(400).json({ error: 'Estado inválido.' });
      return;
    }

    const result = db.prepare('UPDATE procedimientos SET estado_hecho = ? WHERE id = ?').run(estado, id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Registro no encontrado.' });
      return;
    }
    res.json(getDetalleById(id));
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'No se pudo actualizar el estado.' });
  }
});

procedimientosRouter.delete('/:id', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM procedimientos WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Registro no encontrado.' });
      return;
    }
    res.json({ ok: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'No se pudo eliminar el registro.' });
  }
});
