import { Router } from 'express';
import { getDb } from '../db/connection.ts';
import { requireAdmin } from '../middleware/auth.ts';

export const catalogosRouter = Router();

catalogosRouter.get('/', (_req, res) => {
  try {
    const db = getDb();

    const dependenciasRaw = db
      .prepare('SELECT id, nombre, zona, activa FROM cat_dependencias ORDER BY activa DESC, id ASC')
      .all() as Array<{ id: number; nombre: string; zona: string | null; activa: number }>;

    const unidades = db
      .prepare('SELECT codigo, nombre, tipo_dato FROM cat_unidades_medida ORDER BY codigo ASC')
      .all();

    const categoriasRaw = db
      .prepare(
        'SELECT id, rubro, subcategoria, permite_origen, unidad_defecto, activo FROM cat_categorias_secuestro ORDER BY rubro ASC, subcategoria ASC'
      )
      .all() as Array<{
      id: number;
      rubro: string;
      subcategoria: string;
      permite_origen: number;
      unidad_defecto: string | null;
      activo: number;
    }>;

    const tipificacionesRaw = db
      .prepare('SELECT id, nombre, color_pin, icono, activo FROM cat_tipificaciones_mapa ORDER BY activo DESC, id ASC')
      .all() as Array<{ id: number; nombre: string; color_pin: string; icono: string; activo: number }>;

    const jurisdicciones = db
      .prepare(
        `
        SELECT id, nombre, unidad_regional, latitud, longitud, activo
        FROM cat_jurisdicciones
        WHERE activo = 1
        ORDER BY
          CASE unidad_regional
            WHEN 'UNIDAD REGIONAL CAPITAL' THEN 1
            WHEN 'UNIDAD REGIONAL OESTE' THEN 2
            WHEN 'UNIDAD REGIONAL NORTE' THEN 3
            WHEN 'UNIDAD REGIONAL SUR' THEN 4
            WHEN 'UNIDAD REGIONAL ESTE' THEN 5
            ELSE 6
          END ASC,
          nombre ASC
      `
      )
      .all()
      .map((j: any) => ({
        id: Number(j.id),
        nombre: j.nombre,
        unidad_regional: j.unidad_regional || null,
        latitud: j.latitud !== null ? Number(j.latitud) : null,
        longitud: j.longitud !== null ? Number(j.longitud) : null,
        activo: Boolean(j.activo),
      }))
      .sort((a: any, b: any) => {
        const orderMap: Record<string, number> = {
          'UNIDAD REGIONAL CAPITAL': 1,
          'UNIDAD REGIONAL OESTE': 2,
          'UNIDAD REGIONAL NORTE': 3,
          'UNIDAD REGIONAL SUR': 4,
          'UNIDAD REGIONAL ESTE': 5,
        };
        const oa = orderMap[a.unidad_regional || ''] ?? 6;
        const ob = orderMap[b.unidad_regional || ''] ?? 6;
        if (oa !== ob) return oa - ob;
        return String(a.nombre).localeCompare(String(b.nombre), 'es', { numeric: true, sensitivity: 'base' });
      });

    const lugaresHecho = db
      .prepare('SELECT id, nombre, activo FROM cat_lugares_hecho WHERE activo = 1 ORDER BY nombre ASC')
      .all()
      .map((l: any) => ({ id: Number(l.id), nombre: l.nombre, activo: Boolean(l.activo) }));

    const detallesLugar = db
      .prepare('SELECT id, nombre, activo FROM cat_detalles_lugar WHERE activo = 1 ORDER BY nombre ASC')
      .all()
      .map((d: any) => ({ id: Number(d.id), nombre: d.nombre, activo: Boolean(d.activo) }));

    const delitos = db
      .prepare('SELECT id, nombre, tipificacion_id, activo FROM cat_delitos WHERE activo = 1 ORDER BY nombre ASC')
      .all()
      .map((d: any) => ({
        id: Number(d.id),
        nombre: d.nombre,
        tipificacion_id: d.tipificacion_id !== null ? Number(d.tipificacion_id) : null,
        activo: Boolean(d.activo),
      }));

    const modusOperandi = db
      .prepare('SELECT id, delito_id, nombre, activo FROM cat_modus_operandi WHERE activo = 1 ORDER BY nombre ASC')
      .all()
      .map((m: any) => ({
        id: Number(m.id),
        delito_id: Number(m.delito_id),
        nombre: m.nombre,
        activo: Boolean(m.activo),
      }));

    const elementosSustraidos = db
      .prepare('SELECT id, nombre, es_personalizado, activo FROM cat_elementos_sustraidos WHERE activo = 1 ORDER BY nombre ASC')
      .all()
      .map((e: any) => ({
        id: Number(e.id),
        nombre: e.nombre,
        es_personalizado: Boolean(e.es_personalizado),
        activo: Boolean(e.activo),
      }));

    res.json({
      dependencias: dependenciasRaw.map((d) => ({
        ...d,
        id: Number(d.id),
        activa: Boolean(d.activa),
      })),
      unidades,
      categoriasSecuestro: categoriasRaw.map((c) => ({
        ...c,
        id: Number(c.id),
        permite_origen: Boolean(c.permite_origen),
        activo: Boolean(c.activo),
      })),
      tipificaciones: tipificacionesRaw.map((t) => ({
        ...t,
        id: Number(t.id),
        activo: Boolean(t.activo),
      })),
      jurisdicciones,
      lugaresHecho,
      detallesLugar,
      delitos,
      modusOperandi,
      elementosSustraidos,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Error al obtener catálogos' });
  }
});

// Altas rápidas y gestión de opciones del Wizard — Reservado a rol ADMIN (Supervisión)
catalogosRouter.post('/detalles-lugar', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const nombre = String(req.body?.nombre || '').trim();
    if (!nombre) {
      res.status(400).json({ error: 'El nombre del detalle de lugar es obligatorio.' });
      return;
    }
    const existente = db.prepare('SELECT id, nombre FROM cat_detalles_lugar WHERE lower(nombre) = lower(?)').get(nombre) as any;
    if (existente) {
      db.prepare('UPDATE cat_detalles_lugar SET activo = 1 WHERE id = ?').run(Number(existente.id));
      res.status(200).json({ id: Number(existente.id), nombre: existente.nombre, activo: true });
      return;
    }
    const r = db.prepare('INSERT INTO cat_detalles_lugar (nombre, activo) VALUES (?, 1)').run(nombre);
    res.status(201).json({ id: Number(r.lastInsertRowid), nombre, activo: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'No se pudo agregar el detalle del lugar.' });
  }
});

catalogosRouter.post('/delitos', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const nombre = String(req.body?.nombre || '').trim();
    const tipificacionId = req.body?.tipificacion_id ? Number(req.body.tipificacion_id) : null;
    if (!nombre) {
      res.status(400).json({ error: 'El nombre del delito es obligatorio.' });
      return;
    }
    const existente = db.prepare('SELECT id, nombre, tipificacion_id FROM cat_delitos WHERE lower(nombre) = lower(?)').get(nombre) as any;
    if (existente) {
      db.prepare('UPDATE cat_delitos SET activo = 1 WHERE id = ?').run(Number(existente.id));
      res.status(200).json({
        id: Number(existente.id),
        nombre: existente.nombre,
        tipificacion_id: existente.tipificacion_id ? Number(existente.tipificacion_id) : null,
        activo: true,
      });
      return;
    }
    let tipFinal = tipificacionId;
    if (!tipFinal) {
      const defTip = db.prepare('SELECT id FROM cat_tipificaciones_mapa ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;
      tipFinal = defTip ? Number(defTip.id) : null;
    }
    const r = db.prepare('INSERT INTO cat_delitos (nombre, tipificacion_id, activo) VALUES (?, ?, 1)').run(nombre, tipFinal);
    const delitoId = Number(r.lastInsertRowid);
    db.prepare('INSERT OR IGNORE INTO cat_modus_operandi (delito_id, nombre, activo) VALUES (?, ?, 1)').run(delitoId, 'Sin datos');
    res.status(201).json({ id: delitoId, nombre, tipificacion_id: tipFinal, activo: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'No se pudo agregar el delito.' });
  }
});

catalogosRouter.post('/modus-operandi', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const delitoId = Number(req.body?.delito_id);
    const nombre = String(req.body?.nombre || '').trim();
    if (!delitoId || !nombre) {
      res.status(400).json({ error: 'Debe seleccionar un delito e indicar el modus operandi.' });
      return;
    }
    const existente = db
      .prepare('SELECT id, delito_id, nombre FROM cat_modus_operandi WHERE delito_id = ? AND lower(nombre) = lower(?)')
      .get(delitoId, nombre) as any;
    if (existente) {
      db.prepare('UPDATE cat_modus_operandi SET activo = 1 WHERE id = ?').run(Number(existente.id));
      res.status(200).json({
        id: Number(existente.id),
        delito_id: Number(existente.delito_id),
        nombre: existente.nombre,
        activo: true,
      });
      return;
    }
    const r = db
      .prepare('INSERT INTO cat_modus_operandi (delito_id, nombre, activo) VALUES (?, ?, 1)')
      .run(delitoId, nombre);
    res.status(201).json({ id: Number(r.lastInsertRowid), delito_id: delitoId, nombre, activo: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'No se pudo agregar el modus operandi.' });
  }
});

catalogosRouter.post('/elementos-sustraidos', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const nombre = String(req.body?.nombre || '').trim();
    if (!nombre) {
      res.status(400).json({ error: 'El nombre del elemento es obligatorio.' });
      return;
    }
    const existente = db
      .prepare('SELECT id, nombre, es_personalizado FROM cat_elementos_sustraidos WHERE lower(nombre) = lower(?)')
      .get(nombre) as any;
    if (existente) {
      db.prepare('UPDATE cat_elementos_sustraidos SET activo = 1 WHERE id = ?').run(Number(existente.id));
      res.status(200).json({
        id: Number(existente.id),
        nombre: existente.nombre,
        es_personalizado: Boolean(existente.es_personalizado),
        activo: true,
      });
      return;
    }
    const r = db
      .prepare('INSERT INTO cat_elementos_sustraidos (nombre, es_personalizado, activo) VALUES (?, 1, 1)')
      .run(nombre);
    res.status(201).json({ id: Number(r.lastInsertRowid), nombre, es_personalizado: true, activo: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'No se pudo agregar el elemento sustraído.' });
  }
});

catalogosRouter.delete('/elementos-sustraidos/:id', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'ID de elemento inválido.' });
      return;
    }
    const existente = db
      .prepare('SELECT id, nombre FROM cat_elementos_sustraidos WHERE id = ?')
      .get(id) as { id: number; nombre: string } | undefined;
    if (!existente) {
      res.status(404).json({ error: 'Elemento sustraído no encontrado.' });
      return;
    }
    // Se desactiva en catálogo para que no vuelva a sembrarse si era base y desaparezca del selector sin afectar sumarios históricos
    db.prepare('UPDATE cat_elementos_sustraidos SET activo = 0 WHERE id = ?').run(id);
    res.json({ ok: true, id, nombre: existente.nombre });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'No se pudo quitar el elemento sustraído.' });
  }
});

// Administración estructural de catálogos — Reservado a rol ADMIN
catalogosRouter.post('/dependencias', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const nombre = String(req.body.nombre || '').trim();
    const zona = req.body.zona ? String(req.body.zona).trim() : null;
    const activa = req.body.activa === false ? 0 : 1;

    if (!nombre) {
      res.status(400).json({ error: 'El nombre de la dependencia es obligatorio.' });
      return;
    }

    const result = db
      .prepare('INSERT INTO cat_dependencias (nombre, zona, activa) VALUES (?, ?, ?)')
      .run(nombre, zona, activa);

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      nombre,
      zona,
      activa: Boolean(activa),
    });
  } catch (err: any) {
    if (String(err.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Ya existe una dependencia policial con ese nombre.' });
      return;
    }
    res.status(400).json({ error: err.message || 'No se pudo crear la dependencia.' });
  }
});

catalogosRouter.patch('/dependencias/:id', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM cat_dependencias WHERE id = ?').get(id) as any;
    if (!existing) {
      res.status(404).json({ error: 'Dependencia no encontrada.' });
      return;
    }

    const nombre = req.body.nombre !== undefined ? String(req.body.nombre).trim() : existing.nombre;
    const zona = req.body.zona !== undefined ? (req.body.zona ? String(req.body.zona).trim() : null) : existing.zona;
    const activa = req.body.activa !== undefined ? (req.body.activa ? 1 : 0) : existing.activa;

    db.prepare('UPDATE cat_dependencias SET nombre = ?, zona = ?, activa = ? WHERE id = ?').run(
      nombre,
      zona,
      activa,
      id
    );

    res.json({ id, nombre, zona, activa: Boolean(activa) });
  } catch (err: any) {
    if (String(err.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Ya existe otra dependencia con ese nombre.' });
      return;
    }
    res.status(400).json({ error: err.message || 'No se pudo actualizar la dependencia.' });
  }
});

catalogosRouter.post('/tipificaciones', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const nombre = String(req.body.nombre || '').trim();
    const color_pin = String(req.body.color_pin || '#D32F2F').trim();
    const icono = String(req.body.icono || 'alert').trim();
    const activo = req.body.activo === false ? 0 : 1;

    if (!nombre) {
      res.status(400).json({ error: 'El nombre de la tipificación es obligatorio.' });
      return;
    }

    const result = db
      .prepare('INSERT INTO cat_tipificaciones_mapa (nombre, color_pin, icono, activo) VALUES (?, ?, ?, ?)')
      .run(nombre, color_pin, icono, activo);

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      nombre,
      color_pin,
      icono,
      activo: Boolean(activo),
    });
  } catch (err: any) {
    if (String(err.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Ya existe una tipificación con ese nombre.' });
      return;
    }
    res.status(400).json({ error: err.message || 'No se pudo crear la tipificación.' });
  }
});

catalogosRouter.patch('/tipificaciones/:id', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM cat_tipificaciones_mapa WHERE id = ?').get(id) as any;
    if (!existing) {
      res.status(404).json({ error: 'Tipificación no encontrada.' });
      return;
    }

    const nombre = req.body.nombre !== undefined ? String(req.body.nombre).trim() : existing.nombre;
    const color_pin = req.body.color_pin !== undefined ? String(req.body.color_pin).trim() : existing.color_pin;
    const icono = req.body.icono !== undefined ? String(req.body.icono).trim() : existing.icono;
    const activo = req.body.activo !== undefined ? (req.body.activo ? 1 : 0) : existing.activo;

    db.prepare(
      'UPDATE cat_tipificaciones_mapa SET nombre = ?, color_pin = ?, icono = ?, activo = ? WHERE id = ?'
    ).run(nombre, color_pin, icono, activo, id);

    res.json({ id, nombre, color_pin, icono, activo: Boolean(activo) });
  } catch (err: any) {
    if (String(err.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Ya existe otra tipificación con ese nombre.' });
      return;
    }
    res.status(400).json({ error: err.message || 'No se pudo actualizar la tipificación.' });
  }
});

catalogosRouter.post('/categorias-secuestro', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const rubro = String(req.body.rubro || '').trim().toUpperCase();
    const subcategoria = String(req.body.subcategoria || '').trim().toUpperCase();
    const permite_origen = req.body.permite_origen ? 1 : 0;
    const unidad_defecto = req.body.unidad_defecto ? String(req.body.unidad_defecto).trim().toUpperCase() : 'UNID';
    const activo = req.body.activo === false ? 0 : 1;

    if (!rubro || !subcategoria) {
      res.status(400).json({ error: 'El rubro y la subcategoría son obligatorios.' });
      return;
    }

    const result = db
      .prepare(
        'INSERT INTO cat_categorias_secuestro (rubro, subcategoria, permite_origen, unidad_defecto, activo) VALUES (?, ?, ?, ?, ?)'
      )
      .run(rubro, subcategoria, permite_origen, unidad_defecto, activo);

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      rubro,
      subcategoria,
      permite_origen: Boolean(permite_origen),
      unidad_defecto,
      activo: Boolean(activo),
    });
  } catch (err: any) {
    if (String(err.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Ya existe esa combinación de Rubro y Subcategoría.' });
      return;
    }
    res.status(400).json({ error: err.message || 'No se pudo crear la categoría de secuestro.' });
  }
});

catalogosRouter.patch('/categorias-secuestro/:id', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM cat_categorias_secuestro WHERE id = ?').get(id) as any;
    if (!existing) {
      res.status(404).json({ error: 'Categoría de secuestro no encontrada.' });
      return;
    }

    const rubro = req.body.rubro !== undefined ? String(req.body.rubro).trim().toUpperCase() : existing.rubro;
    const subcategoria =
      req.body.subcategoria !== undefined ? String(req.body.subcategoria).trim().toUpperCase() : existing.subcategoria;
    const permite_origen =
      req.body.permite_origen !== undefined ? (req.body.permite_origen ? 1 : 0) : existing.permite_origen;
    const unidad_defecto =
      req.body.unidad_defecto !== undefined ? String(req.body.unidad_defecto).trim().toUpperCase() : existing.unidad_defecto;
    const activo = req.body.activo !== undefined ? (req.body.activo ? 1 : 0) : existing.activo;

    db.prepare(
      'UPDATE cat_categorias_secuestro SET rubro = ?, subcategoria = ?, permite_origen = ?, unidad_defecto = ?, activo = ? WHERE id = ?'
    ).run(rubro, subcategoria, permite_origen, unidad_defecto, activo, id);

    res.json({
      id,
      rubro,
      subcategoria,
      permite_origen: Boolean(permite_origen),
      unidad_defecto,
      activo: Boolean(activo),
    });
  } catch (err: any) {
    if (String(err.message).includes('UNIQUE')) {
      res.status(409).json({ error: 'Ya existe esa combinación de Rubro y Subcategoría.' });
      return;
    }
    res.status(400).json({ error: err.message || 'No se pudo actualizar la categoría.' });
  }
});

catalogosRouter.post('/unidades', requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const codigo = String(req.body.codigo || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '_');
    const nombre = String(req.body.nombre || '').trim();
    const tipo_dato = req.body.tipo_dato === 'DECIMAL' ? 'DECIMAL' : 'ENTERO';

    if (!codigo || !nombre) {
      res.status(400).json({ error: 'El código y el nombre de la unidad de medida son obligatorios.' });
      return;
    }

    db.prepare('INSERT INTO cat_unidades_medida (codigo, nombre, tipo_dato) VALUES (?, ?, ?)').run(
      codigo,
      nombre,
      tipo_dato
    );

    res.status(201).json({ codigo, nombre, tipo_dato });
  } catch (err: any) {
    if (String(err.message).includes('UNIQUE') || String(err.message).includes('PRIMARY KEY')) {
      res.status(409).json({ error: 'Ya existe una unidad de medida con ese código.' });
      return;
    }
    res.status(400).json({ error: err.message || 'No se pudo registrar la unidad de medida.' });
  }
});
