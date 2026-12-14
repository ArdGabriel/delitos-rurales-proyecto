import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getDb, getPdfDir, normalizeFechaHora } from '../db/connection.ts';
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

function parseJsonArray(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((x) => String(x));
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw);
      return Array.isArray(p) ? p.map((x) => String(x)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapProcedimientoRow(row: any) {
  return {
    ...row,
    id: Number(row.id),
    anio_estadistico: Number(row.anio_estadistico),
    mes_estadistico: Number(row.mes_estadistico),
    dependencia_id: row.dependencia_id !== null && row.dependencia_id !== undefined ? Number(row.dependencia_id) : null,
    tipificacion_id: row.tipificacion_id !== null && row.tipificacion_id !== undefined ? Number(row.tipificacion_id) : null,
    jurisdiccion_id: row.jurisdiccion_id !== null && row.jurisdiccion_id !== undefined ? Number(row.jurisdiccion_id) : null,
    lugar_hecho_id: row.lugar_hecho_id !== null && row.lugar_hecho_id !== undefined ? Number(row.lugar_hecho_id) : null,
    detalle_lugar_id: row.detalle_lugar_id !== null && row.detalle_lugar_id !== undefined ? Number(row.detalle_lugar_id) : null,
    delito_id: row.delito_id !== null && row.delito_id !== undefined ? Number(row.delito_id) : null,
    modus_operandi_id: row.modus_operandi_id !== null && row.modus_operandi_id !== undefined ? Number(row.modus_operandi_id) : null,
    es_evasion_tributaria: Boolean(row.es_evasion_tributaria),
    es_procedimiento_denuncia: Boolean(row.es_procedimiento_denuncia),
    resuelto: row.resuelto === null || row.resuelto === undefined ? null : Boolean(row.resuelto),
    resuelto_por: parseJsonArray(row.resuelto_por),
    vehiculos_utilizados: parseJsonArray(row.vehiculos_utilizados),
    armas_utilizadas: parseJsonArray(row.armas_utilizadas),
    latitud: row.latitud !== null && row.latitud !== undefined ? Number(row.latitud) : null,
    longitud: row.longitud !== null && row.longitud !== undefined ? Number(row.longitud) : null,
    tiene_pdf: Boolean(row.pdf_archivo),
    total_allanamientos: Number(row.total_allanamientos || 0),
    total_personas: Number(row.total_personas || 0),
    total_vehiculos: Number(row.total_vehiculos || 0),
    total_animales: Number(row.total_animales || 0),
    total_secuestros: Number(row.total_secuestros || 0),
  };
}

procedimientosRouter.post('/pdf', (req, res) => {
  try {
    const pdfDir = getPdfDir();
    const nombreOriginal = String(req.body?.nombre || 'denuncia.pdf')
      .replace(/[^\w.\- ()áéíóúÁÉÍÓÚñÑ]/g, '_')
      .slice(0, 180);
    const rawBase64 = String(req.body?.base64 || '');
    if (!rawBase64) {
      res.status(400).json({ error: 'No se recibió contenido del archivo PDF.' });
      return;
    }
    const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length < 8 || buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
      res.status(400).json({ error: 'El archivo seleccionado no es un documento PDF válido.' });
      return;
    }
    if (buffer.length > 20 * 1024 * 1024) {
      res.status(400).json({ error: 'El PDF supera el tamaño máximo permitido (20 MB).' });
      return;
    }

    const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.pdf`;
    fs.writeFileSync(path.join(pdfDir, filename), buffer);

    res.status(201).json({
      pdf_nombre: nombreOriginal.toLowerCase().endsWith('.pdf') ? nombreOriginal : `${nombreOriginal}.pdf`,
      pdf_archivo: filename,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'No se pudo almacenar el PDF.' });
  }
});

procedimientosRouter.get('/:id/pdf', (req, res) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const row = db
      .prepare('SELECT pdf_nombre, pdf_archivo FROM procedimientos WHERE id = ?')
      .get(id) as { pdf_nombre: string | null; pdf_archivo: string | null } | undefined;

    if (!row || !row.pdf_archivo) {
      res.status(404).json({ error: 'Este registro no posee un PDF adjunto.' });
      return;
    }

    const safeFile = path.basename(row.pdf_archivo);
    const fullPath = path.join(getPdfDir(), safeFile);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Archivo PDF no encontrado en el servidor.' });
      return;
    }

    const displayName = (row.pdf_nombre || `denuncia-${id}.pdf`).replace(/"/g, '');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${displayName}"`);
    fs.createReadStream(fullPath).pipe(res);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error al abrir el PDF.' });
  }
});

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
    if (req.query.delito_id) {
      conditions.push('p.delito_id = ?');
      params.push(Number(req.query.delito_id));
    }
    if (req.query.lugar_hecho_id) {
      conditions.push('p.lugar_hecho_id = ?');
      params.push(Number(req.query.lugar_hecho_id));
    }
    if (req.query.elemento_sustraido) {
      conditions.push(
        'EXISTS (SELECT 1 FROM elementos_sustraidos es WHERE es.procedimiento_id = p.id AND es.elemento = ?)'
      );
      params.push(String(req.query.elemento_sustraido));
    }
    if (req.query.unidad_regional) {
      conditions.push('j.unidad_regional = ?');
      params.push(String(req.query.unidad_regional));
    }
    if (req.query.jurisdiccion_id) {
      conditions.push('p.jurisdiccion_id = ?');
      params.push(Number(req.query.jurisdiccion_id));
    }
    if (req.query.jurisdiccion_ids) {
      const jurIds = String(req.query.jurisdiccion_ids)
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (jurIds.length === 1) {
        conditions.push('p.jurisdiccion_id = ?');
        params.push(jurIds[0]);
      } else if (jurIds.length > 1) {
        conditions.push(`p.jurisdiccion_id IN (${jurIds.map(() => '?').join(',')})`);
        params.push(...jurIds);
      }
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
        '(p.nro_expediente_acta LIKE ? OR p.localidad_paraje LIKE ? OR p.direccion_hecho LIKE ? OR p.observaciones LIKE ? OR p.usuario_carga LIKE ? OR p.ley_aplicada LIKE ?)'
      );
      params.push(term, term, term, term, term, term);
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
        j.nombre AS jurisdiccion_nombre,
        j.unidad_regional AS unidad_regional,
        del.nombre AS delito_nombre,
        mo.nombre AS modus_operandi_nombre,
        (SELECT COUNT(*) FROM allanamientos a WHERE a.procedimiento_id = p.id) AS total_allanamientos,
        (SELECT COALESCE(SUM(pe.cantidad), 0) FROM personas_involucradas pe WHERE pe.procedimiento_id = p.id) AS total_personas,
        (SELECT COALESCE(SUM(v.cantidad), 0) FROM vehiculos_secuestrados v WHERE v.procedimiento_id = p.id) AS total_vehiculos,
        (SELECT COALESCE(SUM(an.cantidad), 0) FROM animales_involucrados an WHERE an.procedimiento_id = p.id) AS total_animales,
        (SELECT COUNT(*) FROM secuestros_elementos s WHERE s.procedimiento_id = p.id) AS total_secuestros
      FROM procedimientos p
      LEFT JOIN cat_dependencias d ON d.id = p.dependencia_id
      LEFT JOIN cat_tipificaciones_mapa t ON t.id = p.tipificacion_id
      LEFT JOIN cat_jurisdicciones j ON j.id = p.jurisdiccion_id
      LEFT JOIN cat_delitos del ON del.id = p.delito_id
      LEFT JOIN cat_modus_operandi mo ON mo.id = p.modus_operandi_id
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
        t.icono,
        j.nombre AS jurisdiccion_nombre,
        j.unidad_regional AS unidad_regional,
        lh.nombre AS lugar_hecho_nombre,
        dl.nombre AS detalle_lugar_nombre,
        del.nombre AS delito_nombre,
        mo.nombre AS modus_operandi_nombre
      FROM procedimientos p
      LEFT JOIN cat_dependencias d ON d.id = p.dependencia_id
      LEFT JOIN cat_tipificaciones_mapa t ON t.id = p.tipificacion_id
      LEFT JOIN cat_jurisdicciones j ON j.id = p.jurisdiccion_id
      LEFT JOIN cat_lugares_hecho lh ON lh.id = p.lugar_hecho_id
      LEFT JOIN cat_detalles_lugar dl ON dl.id = p.detalle_lugar_id
      LEFT JOIN cat_delitos del ON del.id = p.delito_id
      LEFT JOIN cat_modus_operandi mo ON mo.id = p.modus_operandi_id
      WHERE p.id = ?
    `
    )
    .get(id) as any;

  if (!proc) return null;

  const allanamientos = db
    .prepare(
      `
      SELECT a.*,
             j.nombre AS jurisdiccion_nombre,
             j.unidad_regional AS jurisdiccion_regional,
             d.nombre AS dependencia_nombre,
             lh.nombre AS lugar_hecho_nombre,
             dl.nombre AS detalle_lugar_nombre
      FROM allanamientos a
      LEFT JOIN cat_jurisdicciones j ON j.id = a.jurisdiccion_id
      LEFT JOIN cat_dependencias d ON d.id = a.dependencia_id
      LEFT JOIN cat_lugares_hecho lh ON lh.id = a.lugar_hecho_id
      LEFT JOIN cat_detalles_lugar dl ON dl.id = a.detalle_lugar_id
      WHERE a.procedimiento_id = ?
      ORDER BY a.id ASC
    `
    )
    .all(id)
    .map((a: any) => ({
      ...a,
      id: Number(a.id),
      procedimiento_id: Number(a.procedimiento_id),
      jurisdiccion_id: a.jurisdiccion_id !== null && a.jurisdiccion_id !== undefined ? Number(a.jurisdiccion_id) : null,
      dependencia_id: a.dependencia_id !== null && a.dependencia_id !== undefined ? Number(a.dependencia_id) : null,
      lugar_hecho_id: a.lugar_hecho_id !== null && a.lugar_hecho_id !== undefined ? Number(a.lugar_hecho_id) : null,
      detalle_lugar_id: a.detalle_lugar_id !== null && a.detalle_lugar_id !== undefined ? Number(a.detalle_lugar_id) : null,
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

  const elementos_sustraidos = db
    .prepare('SELECT elemento FROM elementos_sustraidos WHERE procedimiento_id = ? ORDER BY id ASC')
    .all(id)
    .map((e: any) => String(e.elemento));

  const victimas = db
    .prepare('SELECT * FROM victimas_hecho WHERE procedimiento_id = ? ORDER BY id ASC')
    .all(id)
    .map((v: any) => ({
      id: Number(v.id),
      apellido_nombre: v.apellido_nombre || '',
      sexo: v.sexo || 'NO_CONSTA',
      edad: v.edad !== null ? Number(v.edad) : null,
      dni: v.dni || '',
      direccion: v.direccion || '',
    }));

  const denunciantes = db
    .prepare('SELECT * FROM denunciantes_hecho WHERE procedimiento_id = ? ORDER BY id ASC')
    .all(id)
    .map((dn: any) => ({
      id: Number(dn.id),
      apellido_nombre: dn.apellido_nombre || '',
      sexo: dn.sexo || 'NO_CONSTA',
      edad: dn.edad !== null ? Number(dn.edad) : null,
      dni: dn.dni || '',
      direccion: dn.direccion || '',
    }));

  const causantes = db
    .prepare('SELECT * FROM causantes_hecho WHERE procedimiento_id = ? ORDER BY id ASC')
    .all(id)
    .map((c: any) => ({
      id: Number(c.id),
      apellido_nombre: c.apellido_nombre || '',
      alias: c.alias || '',
      sexo: c.sexo || 'NO_CONSTA',
      edad: c.edad !== null ? Number(c.edad) : null,
      dni: c.dni || '',
      direccion: c.direccion || '',
      situacion_procesal: c.situacion_procesal || 'NO_CONSTA',
      descripcion: c.descripcion || '',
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
    elementos_sustraidos,
    victimas,
    denunciantes,
    causantes,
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

const SEXOS_VALIDOS = new Set(['MASCULINO', 'FEMENINO', 'OTRO', 'NO_CONSTA']);
const SITUACIONES_CAUSANTE = new Set(['NO_CONSTA', 'PROCESAL', 'CONTRAVENCIONAL', 'DEMORADO', 'CAPTURA']);

function saveChildBlocks(db: ReturnType<typeof getDb>, procedimientoId: number, body: any) {
  if (Array.isArray(body.allanamientos)) {
    const stmt = db.prepare(`
      INSERT INTO allanamientos (
        procedimiento_id, resultado, domicilio_zona, latitud, longitud,
        juzgado_interviniente, observaciones, jurisdiccion_id, dependencia_id,
        id_allanamiento, fecha_allanamiento, hora_allanamiento, lugar_hecho_id, detalle_lugar_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of body.allanamientos) {
      stmt.run(
        procedimientoId,
        a.resultado === 'NEGATIVO' ? 'NEGATIVO' : 'POSITIVO',
        a.domicilio_zona ? String(a.domicilio_zona).trim() : null,
        parseCoord(a.latitud),
        parseCoord(a.longitud),
        a.juzgado_interviniente ? String(a.juzgado_interviniente).trim() : null,
        a.observaciones ? String(a.observaciones).trim() : null,
        a.jurisdiccion_id ? Number(a.jurisdiccion_id) : null,
        a.dependencia_id ? Number(a.dependencia_id) : null,
        a.id_allanamiento ? String(a.id_allanamiento).trim() : null,
        a.fecha_allanamiento ? String(a.fecha_allanamiento).slice(0, 10) : null,
        a.hora_allanamiento ? String(a.hora_allanamiento).slice(0, 5) : null,
        a.lugar_hecho_id ? Number(a.lugar_hecho_id) : null,
        a.detalle_lugar_id ? Number(a.detalle_lugar_id) : null
      );
    }
  }

  if (Array.isArray(body.elementos_sustraidos)) {
    const stmt = db.prepare('INSERT INTO elementos_sustraidos (procedimiento_id, elemento) VALUES (?, ?)');
    for (const el of body.elementos_sustraidos) {
      const txt = String(el || '').trim();
      if (txt) stmt.run(procedimientoId, txt);
    }
  }

  if (Array.isArray(body.victimas)) {
    const stmt = db.prepare(`
      INSERT INTO victimas_hecho (procedimiento_id, apellido_nombre, sexo, edad, dni, direccion)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const v of body.victimas) {
      const nombre = v.apellido_nombre ? String(v.apellido_nombre).trim() : null;
      const dni = v.dni ? String(v.dni).trim() : null;
      const dir = v.direccion ? String(v.direccion).trim() : null;
      if (!nombre && !dni && !dir) continue;
      const sexo = SEXOS_VALIDOS.has(v.sexo) ? v.sexo : 'NO_CONSTA';
      const edad = v.edad !== null && v.edad !== undefined && v.edad !== '' ? Number(v.edad) : null;
      stmt.run(procedimientoId, nombre, sexo, edad, dni, dir);
    }
  }

  if (Array.isArray(body.denunciantes)) {
    const stmt = db.prepare(`
      INSERT INTO denunciantes_hecho (procedimiento_id, apellido_nombre, sexo, edad, dni, direccion)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const dn of body.denunciantes) {
      const nombre = dn.apellido_nombre ? String(dn.apellido_nombre).trim() : null;
      const dni = dn.dni ? String(dn.dni).trim() : null;
      const dir = dn.direccion ? String(dn.direccion).trim() : null;
      if (!nombre && !dni && !dir) continue;
      const sexo = SEXOS_VALIDOS.has(dn.sexo) ? dn.sexo : 'NO_CONSTA';
      const edad = dn.edad !== null && dn.edad !== undefined && dn.edad !== '' ? Number(dn.edad) : null;
      stmt.run(procedimientoId, nombre, sexo, edad, dni, dir);
    }
  }

  const personasDesdeCausantes: Array<any> = [];
  if (Array.isArray(body.causantes)) {
    const stmt = db.prepare(`
      INSERT INTO causantes_hecho (
        procedimiento_id, apellido_nombre, alias, sexo, edad, dni, direccion, situacion_procesal, descripcion
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of body.causantes) {
      const nombre = c.apellido_nombre ? String(c.apellido_nombre).trim() : null;
      const alias = c.alias ? String(c.alias).trim() : null;
      const dni = c.dni ? String(c.dni).trim() : null;
      const dir = c.direccion ? String(c.direccion).trim() : null;
      const desc = c.descripcion ? String(c.descripcion).trim() : null;
      const sit = SITUACIONES_CAUSANTE.has(c.situacion_procesal) ? c.situacion_procesal : 'NO_CONSTA';
      const sexo = SEXOS_VALIDOS.has(c.sexo) ? c.sexo : 'NO_CONSTA';
      const edad = c.edad !== null && c.edad !== undefined && c.edad !== '' ? Number(c.edad) : null;

      if (!nombre && !alias && !dni && !desc && sit === 'NO_CONSTA') continue;

      stmt.run(procedimientoId, nombre, alias, sexo, edad, dni, dir, sit, desc);

      if (sit !== 'NO_CONSTA') {
        personasDesdeCausantes.push({
          situacion: sit,
          cantidad: 1,
          apellido_nombre: [nombre, alias ? `(${alias})` : ''].filter(Boolean).join(' ') || null,
          dni,
          edad,
          observaciones: desc,
        });
      }
    }
  }

  const personasAGuardar = Array.isArray(body.personas) && body.personas.length > 0
    ? body.personas
    : personasDesdeCausantes;

  if (personasAGuardar.length > 0) {
    const stmt = db.prepare(`
      INSERT INTO personas_involucradas (procedimiento_id, situacion, cantidad, apellido_nombre, dni, edad, observaciones)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const pe of personasAGuardar) {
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

function buildHeaderData(db: ReturnType<typeof getDb>, body: any) {
  const tipo_alta = ['HECHO_GENERAL', 'DENUNCIA', 'PROCEDIMIENTO', 'OPERATIVO'].includes(body.tipo_alta)
    ? body.tipo_alta
    : null;

  const es_procedimiento_denuncia = body.es_procedimiento_denuncia ? 1 : 0;

  let clase_registro: 'PROCEDIMIENTO' | 'HECHO_DENUNCIADO';
  if (body.clase_registro === 'PROCEDIMIENTO' || body.clase_registro === 'HECHO_DENUNCIADO') {
    clase_registro = body.clase_registro;
  } else if (es_procedimiento_denuncia || tipo_alta === 'PROCEDIMIENTO' || tipo_alta === 'OPERATIVO') {
    clase_registro = 'PROCEDIMIENTO';
  } else {
    clase_registro = 'HECHO_DENUNCIADO';
  }

  const fecha_hora = normalizeFechaHora(body.fecha_hora);
  const nro_expediente_acta = body.nro_expediente_acta ? String(body.nro_expediente_acta).trim() : null;
  const dependencia_id = body.dependencia_id ? Number(body.dependencia_id) : null;
  const jurisdiccion_id = body.jurisdiccion_id ? Number(body.jurisdiccion_id) : null;
  const delito_id = body.delito_id ? Number(body.delito_id) : null;
  const modus_operandi_id = body.modus_operandi_id ? Number(body.modus_operandi_id) : null;

  let tipificacion_id = body.tipificacion_id ? Number(body.tipificacion_id) : null;
  if (!tipificacion_id && delito_id) {
    const delRow = db
      .prepare('SELECT tipificacion_id FROM cat_delitos WHERE id = ?')
      .get(delito_id) as { tipificacion_id: number | null } | undefined;
    if (delRow?.tipificacion_id) {
      tipificacion_id = Number(delRow.tipificacion_id);
    }
  }

  const es_evasion_tributaria = body.es_evasion_tributaria ? 1 : 0;
  const tipo_procedimiento = body.tipo_procedimiento === 'INFRACCION' ? 'INFRACCION' : 'CAUSA';
  const ley_aplicada = body.ley_aplicada
    ? String(body.ley_aplicada).trim()
    : es_evasion_tributaria
      ? 'Ley 26.735 - Régimen Penal Tributario'
      : null;

  const direccion_hecho = body.direccion_hecho ? String(body.direccion_hecho).trim() : null;
  let localidad_paraje = body.localidad_paraje ? String(body.localidad_paraje).trim() : null;
  if (!localidad_paraje && (direccion_hecho || jurisdiccion_id)) {
    const jurRow = jurisdiccion_id
      ? (db.prepare('SELECT nombre FROM cat_jurisdicciones WHERE id = ?').get(jurisdiccion_id) as
          | { nombre: string }
          | undefined)
      : undefined;
    localidad_paraje = [direccion_hecho, jurRow?.nombre].filter(Boolean).join(' - ') || null;
  }

  const dia_semana = body.dia_semana ? String(body.dia_semana).trim() : null;
  const FRANJAS_VALIDAS = ['MADRUGADA', 'MANANA', 'VESPERTINA', 'SIESTA', 'TARDE', 'NOCHE'];
  let franja_horaria: string | null = FRANJAS_VALIDAS.includes(body.franja_horaria)
    ? body.franja_horaria
    : null;
  if (!franja_horaria && fecha_hora) {
    const timePart = String(fecha_hora).split(/[T ]/)[1] || '';
    const hh = Number(timePart.slice(0, 2));
    if (timePart.length >= 2 && Number.isFinite(hh)) {
      if (hh <= 4) franja_horaria = 'MADRUGADA';
      else if (hh <= 8) franja_horaria = 'MANANA';
      else if (hh <= 12) franja_horaria = 'VESPERTINA';
      else if (hh <= 16) franja_horaria = 'SIESTA';
      else if (hh <= 19) franja_horaria = 'TARDE';
      else franja_horaria = 'NOCHE';
    }
  }
  const lugar_hecho_id = body.lugar_hecho_id ? Number(body.lugar_hecho_id) : null;
  const detalle_lugar_id = body.detalle_lugar_id ? Number(body.detalle_lugar_id) : null;

  const resuelto =
    body.resuelto === true || body.resuelto === 1 || body.resuelto === 'SI'
      ? 1
      : body.resuelto === false || body.resuelto === 0 || body.resuelto === 'NO'
        ? 0
        : null;

  const resuelto_por = Array.isArray(body.resuelto_por) ? JSON.stringify(body.resuelto_por) : null;
  const vehiculos_utilizados = Array.isArray(body.vehiculos_utilizados)
    ? JSON.stringify(body.vehiculos_utilizados)
    : null;
  const desc_vehiculos_utilizados = body.desc_vehiculos_utilizados
    ? String(body.desc_vehiculos_utilizados).trim()
    : null;
  const armasLimpias = Array.isArray(body.armas_utilizadas)
    ? body.armas_utilizadas
        .map((a: unknown) => String(a || '').trim())
        .filter((a: string) => Boolean(a) && a.toLowerCase() !== 'no consta')
    : null;
  const armas_utilizadas = armasLimpias ? JSON.stringify(armasLimpias) : null;
  const detalle_arma = body.detalle_arma ? String(body.detalle_arma).trim() : null;
  const detalle_elementos_sustraidos = body.detalle_elementos_sustraidos
    ? String(body.detalle_elementos_sustraidos).trim()
    : null;
  const detalle_elementos_secuestrados = body.detalle_elementos_secuestrados
    ? String(body.detalle_elementos_secuestrados).trim()
    : null;

  const latitud = parseCoord(body.latitud);
  const longitud = parseCoord(body.longitud);

  let estado_hecho: string;
  if (['ACTIVO', 'EN_INVESTIGACION', 'ESCLARECIDO', 'ARCHIVADO'].includes(body.estado_hecho)) {
    estado_hecho = body.estado_hecho;
  } else if (resuelto === 1) {
    estado_hecho = 'ESCLARECIDO';
  } else {
    estado_hecho = 'ACTIVO';
  }

  const observaciones = body.observaciones ? String(body.observaciones).trim() : null;
  const pdf_nombre = body.pdf_nombre ? String(body.pdf_nombre).trim() : null;
  const pdf_archivo = body.pdf_archivo ? path.basename(String(body.pdf_archivo).trim()) : null;

  return {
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
    tipo_alta,
    es_procedimiento_denuncia,
    jurisdiccion_id,
    direccion_hecho,
    dia_semana,
    franja_horaria,
    lugar_hecho_id,
    detalle_lugar_id,
    resuelto,
    resuelto_por,
    delito_id,
    modus_operandi_id,
    vehiculos_utilizados,
    desc_vehiculos_utilizados,
    armas_utilizadas,
    detalle_arma,
    detalle_elementos_sustraidos,
    detalle_elementos_secuestrados,
    pdf_nombre,
    pdf_archivo,
  };
}

procedimientosRouter.post('/', (req, res) => {
  const db = getDb();
  try {
    const body = req.body || {};
    const h = buildHeaderData(db, body);
    const usuario_carga = etiquetaUsuario(req);

    db.exec('BEGIN IMMEDIATE;');
    try {
      const insertResult = db
        .prepare(
          `
          INSERT INTO procedimientos (
            clase_registro, fecha_hora, nro_expediente_acta, dependencia_id,
            tipo_procedimiento, tipificacion_id, ley_aplicada, es_evasion_tributaria,
            localidad_paraje, latitud, longitud, estado_hecho, observaciones, usuario_carga,
            tipo_alta, es_procedimiento_denuncia, jurisdiccion_id, direccion_hecho,
            dia_semana, franja_horaria, lugar_hecho_id, detalle_lugar_id,
            resuelto, resuelto_por, delito_id, modus_operandi_id,
            vehiculos_utilizados, desc_vehiculos_utilizados, armas_utilizadas, detalle_arma,
            detalle_elementos_sustraidos, detalle_elementos_secuestrados, pdf_nombre, pdf_archivo
          ) VALUES (
            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
          )
        `
        )
        .run(
          h.clase_registro,
          h.fecha_hora,
          h.nro_expediente_acta,
          h.dependencia_id,
          h.tipo_procedimiento,
          h.tipificacion_id,
          h.ley_aplicada,
          h.es_evasion_tributaria,
          h.localidad_paraje,
          h.latitud,
          h.longitud,
          h.estado_hecho,
          h.observaciones,
          usuario_carga,
          h.tipo_alta,
          h.es_procedimiento_denuncia,
          h.jurisdiccion_id,
          h.direccion_hecho,
          h.dia_semana,
          h.franja_horaria,
          h.lugar_hecho_id,
          h.detalle_lugar_id,
          h.resuelto,
          h.resuelto_por,
          h.delito_id,
          h.modus_operandi_id,
          h.vehiculos_utilizados,
          h.desc_vehiculos_utilizados,
          h.armas_utilizadas,
          h.detalle_arma,
          h.detalle_elementos_sustraidos,
          h.detalle_elementos_secuestrados,
          h.pdf_nombre,
          h.pdf_archivo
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
    const exists = db
      .prepare('SELECT id, usuario_carga, pdf_nombre, pdf_archivo FROM procedimientos WHERE id = ?')
      .get(id) as any;
    if (!exists) {
      res.status(404).json({ error: 'Registro no encontrado.' });
      return;
    }

    const body = req.body || {};
    const h = buildHeaderData(db, body);
    const usuario_carga = etiquetaUsuario(req);
    const pdfNombreFinal = h.pdf_nombre ?? exists.pdf_nombre ?? null;
    const pdfArchivoFinal = h.pdf_archivo ?? exists.pdf_archivo ?? null;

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
          usuario_carga = ?,
          tipo_alta = ?,
          es_procedimiento_denuncia = ?,
          jurisdiccion_id = ?,
          direccion_hecho = ?,
          dia_semana = ?,
          franja_horaria = ?,
          lugar_hecho_id = ?,
          detalle_lugar_id = ?,
          resuelto = ?,
          resuelto_por = ?,
          delito_id = ?,
          modus_operandi_id = ?,
          vehiculos_utilizados = ?,
          desc_vehiculos_utilizados = ?,
          armas_utilizadas = ?,
          detalle_arma = ?,
          detalle_elementos_sustraidos = ?,
          detalle_elementos_secuestrados = ?,
          pdf_nombre = ?,
          pdf_archivo = ?
        WHERE id = ?
      `
      ).run(
        h.clase_registro,
        h.fecha_hora,
        h.nro_expediente_acta,
        h.dependencia_id,
        h.tipo_procedimiento,
        h.tipificacion_id,
        h.ley_aplicada,
        h.es_evasion_tributaria,
        h.localidad_paraje,
        h.latitud,
        h.longitud,
        h.estado_hecho,
        h.observaciones,
        exists.usuario_carga ?? usuario_carga,
        h.tipo_alta,
        h.es_procedimiento_denuncia,
        h.jurisdiccion_id,
        h.direccion_hecho,
        h.dia_semana,
        h.franja_horaria,
        h.lugar_hecho_id,
        h.detalle_lugar_id,
        h.resuelto,
        h.resuelto_por,
        h.delito_id,
        h.modus_operandi_id,
        h.vehiculos_utilizados,
        h.desc_vehiculos_utilizados,
        h.armas_utilizadas,
        h.detalle_arma,
        h.detalle_elementos_sustraidos,
        h.detalle_elementos_secuestrados,
        pdfNombreFinal,
        pdfArchivoFinal,
        id
      );

      db.prepare('DELETE FROM allanamientos WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM personas_involucradas WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM vehiculos_secuestrados WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM animales_involucrados WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM secuestros_elementos WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM elementos_sustraidos WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM victimas_hecho WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM denunciantes_hecho WHERE procedimiento_id = ?').run(id);
      db.prepare('DELETE FROM causantes_hecho WHERE procedimiento_id = ?').run(id);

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
    const prev = db
      .prepare('SELECT pdf_archivo FROM procedimientos WHERE id = ?')
      .get(id) as { pdf_archivo: string | null } | undefined;

    const result = db.prepare('DELETE FROM procedimientos WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Registro no encontrado.' });
      return;
    }

    if (prev?.pdf_archivo) {
      const p = path.join(getPdfDir(), path.basename(prev.pdf_archivo));
      if (fs.existsSync(p)) {
        try {
          fs.unlinkSync(p);
        } catch {
          // ignorar
        }
      }
    }

    res.json({ ok: true, id });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'No se pudo eliminar el registro.' });
  }
});
