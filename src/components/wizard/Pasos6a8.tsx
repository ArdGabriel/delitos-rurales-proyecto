import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, Minus, Plus, Search, Truck } from 'lucide-react';
import {
  AccionAnimal,
  Allanamiento,
  AnimalInvolucrado,
  CatalogosPayload,
  CausanteFicha,
  EspecieAnimal,
  etiquetaRegional,
  MotivoVehiculo,
  OrigenAnimal,
  OrigenSecuestro,
  ResultadoAllanamiento,
  SecuestroElemento,
  SexoPersona,
  SituacionCausante,
  TipoProcedimiento,
  TipoVehiculo,
  UNIDADES_REGIONALES_TUCUMAN,
  VehiculoSecuestrado,
} from '../../types/domain';
import { BuscadorSelect } from '../BuscadorSelect';
import { calcularMesDesdeFecha } from '../../utils/wizardHelpers';
import { Collapse } from '../Motion';

// ============================================================================
// PASO 6 — CAUSANTE
// ============================================================================

export function crearCausanteVacio(): CausanteFicha {
  return {
    apellido_nombre: '',
    alias: '',
    sexo: 'NO_CONSTA',
    edad: null,
    dni: '',
    direccion: '',
    situacion_procesal: 'NO_CONSTA',
    descripcion: '',
  };
}

interface PropsPaso6 {
  causantes: CausanteFicha[];
  onChange: (nuevos: CausanteFicha[]) => void;
}

export const Paso6Causante: React.FC<PropsPaso6> = ({ causantes, onChange }) => {
  const actualizar = (idx: number, parcial: Partial<CausanteFicha>) => {
    onChange(causantes.map((c, i) => (i === idx ? { ...c, ...parcial } : c)));
  };

  const agregar = () => onChange([...causantes, crearCausanteVacio()]);
  const quitar = (idx: number) => {
    const rest = causantes.filter((_, i) => i !== idx);
    onChange(rest.length > 0 ? rest : [crearCausanteVacio()]);
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="inline-band" style={{ justifyContent: 'space-between' }}>
        <span className="field-hint">
          Los causantes con situación procesal activa se reflejan automáticamente en la Matriz Estadística Mensual.
        </span>
        <button type="button" className="btn primary sm" onClick={agregar}>
          <Plus size={15} aria-hidden="true" />
          Agregar causante
        </button>
      </div>

      {causantes.map((c, idx) => (
        <div key={idx} className="entry-row">
          <div className="entry-head">
            <strong>Causante N° {idx + 1}</strong>
            <button
              type="button"
              className="btn ghost sm danger"
              onClick={() => quitar(idx)}
              aria-label={`Quitar causante ${idx + 1}`}
            >
              <Minus size={14} aria-hidden="true" />
              Quitar
            </button>
          </div>

          <div className="form-grid cols-4">
            <label className="field span-2">
              <span className="field-label">Apellido y nombre</span>
              <input
                type="text"
                placeholder="Apellido y nombre"
                value={c.apellido_nombre}
                onChange={(e) => actualizar(idx, { apellido_nombre: e.target.value })}
              />
            </label>

            <label className="field">
              <span className="field-label">Alias</span>
              <input
                type="text"
                placeholder="Apodo o alias"
                value={c.alias}
                onChange={(e) => actualizar(idx, { alias: e.target.value })}
              />
            </label>

            <label className="field">
              <span className="field-label">Sexo</span>
              <select
                value={c.sexo}
                onChange={(e) => actualizar(idx, { sexo: e.target.value as SexoPersona })}
              >
                <option value="NO_CONSTA">No consta</option>
                <option value="MASCULINO">Masculino</option>
                <option value="FEMENINO">Femenino</option>
                <option value="OTRO">Otro</option>
              </select>
            </label>

            <label className="field">
              <span className="field-label">Edad</span>
              <input
                type="number"
                min="10"
                max="110"
                value={c.edad ?? ''}
                onChange={(e) =>
                  actualizar(idx, { edad: e.target.value === '' ? null : Number(e.target.value) })
                }
              />
            </label>

            <label className="field">
              <span className="field-label">DNI</span>
              <input
                type="text"
                value={c.dni}
                onChange={(e) => actualizar(idx, { dni: e.target.value })}
              />
            </label>

            <label className="field span-2">
              <span className="field-label">Situación procesal causante</span>
              <select
                value={c.situacion_procesal}
                onChange={(e) =>
                  actualizar(idx, { situacion_procesal: e.target.value as SituacionCausante })
                }
              >
                <option value="NO_CONSTA">No consta</option>
                <option value="PROCESAL">Procesal</option>
                <option value="CONTRAVENCIONAL">Contravencional</option>
                <option value="DEMORADO">Demorado</option>
                <option value="CAPTURA">Captura</option>
              </select>
            </label>

            <label className="field span-all">
              <span className="field-label">Dirección</span>
              <input
                type="text"
                placeholder="Domicilio o zona de residencia…"
                value={c.direccion}
                onChange={(e) => actualizar(idx, { direccion: e.target.value })}
              />
            </label>

            <label className="field span-all">
              <span className="field-label">Breve descripción del causante</span>
              <textarea
                rows={2}
                placeholder="Fisonomía, vestimenta, antecedentes o fiscalía interviniente…"
                value={c.descripcion}
                onChange={(e) => actualizar(idx, { descripcion: e.target.value })}
              />
            </label>
          </div>
        </div>
      ))}
    </div>
  );
};

// ============================================================================
// PASO 7 — ALLANAMIENTO
// ============================================================================

export function crearAllanamientoVacio(fechaDefault: string): Allanamiento {
  return {
    resultado: 'POSITIVO',
    domicilio_zona: '',
    latitud: null,
    longitud: null,
    juzgado_interviniente: '',
    observaciones: '',
    jurisdiccion_id: null,
    dependencia_id: null,
    id_allanamiento: '',
    fecha_allanamiento: fechaDefault,
    hora_allanamiento: '',
    lugar_hecho_id: null,
    detalle_lugar_id: null,
  };
}

interface PropsPaso7 {
  catalogos: CatalogosPayload;
  allanamientos: Allanamiento[];
  fechaBase: string;
  onChange: (nuevos: Allanamiento[]) => void;
}

export const Paso7Allanamiento: React.FC<PropsPaso7> = ({
  catalogos,
  allanamientos,
  fechaBase,
  onChange,
}) => {
  const [regionalesPorIdx, setRegionalesPorIdx] = useState<Record<number, string>>({});

  const itemsJurBase = useMemo(
    () =>
      catalogos.jurisdicciones.map((j) => ({
        id: j.id,
        etiqueta: j.nombre,
        subtitulo: etiquetaRegional(j.unidad_regional) || null,
        unidad_regional: j.unidad_regional || '',
      })),
    [catalogos.jurisdicciones]
  );

  const itemsDep = useMemo(
    () =>
      catalogos.dependencias
        .filter((d) => d.activa)
        .map((d) => ({ id: d.id, etiqueta: d.nombre, subtitulo: d.zona })),
    [catalogos.dependencias]
  );

  const actualizar = (idx: number, parcial: Partial<Allanamiento>) => {
    onChange(allanamientos.map((a, i) => (i === idx ? { ...a, ...parcial } : a)));
  };

  const agregar = () => onChange([...allanamientos, crearAllanamientoVacio(fechaBase)]);
  const quitar = (idx: number) => onChange(allanamientos.filter((_, i) => i !== idx));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="inline-band" style={{ justifyContent: 'space-between' }}>
        <span className="field-hint">
          Cargá las medidas de allanamiento vinculadas. Si no hubo allanamiento, podés avanzar al paso siguiente.
        </span>
        <button type="button" className="btn primary sm" onClick={agregar}>
          <Plus size={15} aria-hidden="true" />
          Agregar allanamiento
        </button>
      </div>

      {allanamientos.length === 0 ? (
        <div className="empty-state">
          <strong>Sin allanamientos cargados</strong>
          <span>Agregá una tarjeta si se ejecutó un allanamiento en este hecho o procedimiento.</span>
          <button type="button" className="btn sm" onClick={agregar}>
            <Plus size={15} aria-hidden="true" />
            Cargar allanamiento
          </button>
        </div>
      ) : (
        allanamientos.map((al, idx) => {
          const mesAllanamiento = calcularMesDesdeFecha(al.fecha_allanamiento || '');
          const jurSeleccionada = al.jurisdiccion_id
            ? catalogos.jurisdicciones.find((j) => j.id === al.jurisdiccion_id)
            : undefined;
          const regionalActiva =
            regionalesPorIdx[idx] !== undefined
              ? regionalesPorIdx[idx]
              : jurSeleccionada?.unidad_regional || '';
          const itemsJurFiltrados = regionalActiva
            ? itemsJurBase.filter((j) => j.unidad_regional === regionalActiva)
            : itemsJurBase;
          return (
            <div key={idx} className="entry-row">
              <div className="entry-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong>Allanamiento N° {idx + 1}</strong>
                  <select
                    aria-label="Resultado del allanamiento"
                    style={{ width: 'auto', minHeight: 32, paddingBlock: 4 }}
                    value={al.resultado}
                    onChange={(e) =>
                      actualizar(idx, { resultado: e.target.value as ResultadoAllanamiento })
                    }
                  >
                    <option value="POSITIVO">Resultado: Positivo</option>
                    <option value="NEGATIVO">Resultado: Negativo</option>
                  </select>
                </div>
                <button
                  type="button"
                  className="btn ghost sm danger"
                  onClick={() => quitar(idx)}
                >
                  <Minus size={14} aria-hidden="true" />
                  Quitar
                </button>
              </div>

              <div className="form-grid cols-3">
                <label className="field">
                  <span className="field-label">Regional lugar allanado</span>
                  <select
                    value={regionalActiva}
                    onChange={(e) => {
                      const ur = e.target.value;
                      setRegionalesPorIdx((prev) => ({ ...prev, [idx]: ur }));
                      if (ur && jurSeleccionada && jurSeleccionada.unidad_regional !== ur) {
                        actualizar(idx, { jurisdiccion_id: null });
                      }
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

                <div className="field">
                  <span className="field-label">Jurisdicción lugar allanado (Comisaría)</span>
                  <BuscadorSelect
                    items={itemsJurFiltrados}
                    value={al.jurisdiccion_id ?? ''}
                    onChange={(id) => {
                      const numId = id === '' ? null : id;
                      actualizar(idx, { jurisdiccion_id: numId });
                      if (numId) {
                        const j = catalogos.jurisdicciones.find((x) => x.id === numId);
                        if (j?.unidad_regional) {
                          setRegionalesPorIdx((prev) => ({ ...prev, [idx]: j.unidad_regional! }));
                        }
                      }
                    }}
                    placeholder="Buscar comisaría…"
                  />
                </div>

                <div className="field">
                  <span className="field-label">Dependencia a cargo del allanamiento</span>
                  <BuscadorSelect
                    items={itemsDep}
                    value={al.dependencia_id ?? ''}
                    onChange={(id) => actualizar(idx, { dependencia_id: id === '' ? null : id })}
                    placeholder="Buscar dependencia…"
                  />
                </div>
              </div>

              <div className="form-grid cols-4">
                <label className="field">
                  <span className="field-label">ID del allanamiento</span>
                  <input
                    type="text"
                    placeholder="ORD-245/26"
                    value={al.id_allanamiento || ''}
                    onChange={(e) => actualizar(idx, { id_allanamiento: e.target.value })}
                  />
                </label>

                <label className="field">
                  <span className="field-label">Fecha</span>
                  <input
                    type="date"
                    value={al.fecha_allanamiento || ''}
                    onChange={(e) => actualizar(idx, { fecha_allanamiento: e.target.value })}
                  />
                </label>

                <label className="field">
                  <span className="field-label">Hora</span>
                  <input
                    type="time"
                    value={al.hora_allanamiento || ''}
                    onChange={(e) => actualizar(idx, { hora_allanamiento: e.target.value })}
                  />
                </label>

                <label className="field">
                  <span className="field-label">Mes</span>
                  <input type="text" readOnly value={mesAllanamiento} />
                </label>
              </div>

              <div className="form-grid">
                <label className="field">
                  <span className="field-label">Dirección del allanamiento</span>
                  <input
                    type="text"
                    placeholder="Domicilio, finca o zona allanada…"
                    value={al.domicilio_zona}
                    onChange={(e) => actualizar(idx, { domicilio_zona: e.target.value })}
                  />
                </label>

                <label className="field">
                  <span className="field-label">Juzgado interviniente</span>
                  <input
                    type="text"
                    placeholder="Colegio de Jueces / Juzgado (opcional)"
                    value={al.juzgado_interviniente}
                    onChange={(e) => actualizar(idx, { juzgado_interviniente: e.target.value })}
                  />
                </label>

                <label className="field">
                  <span className="field-label">Lugar del hecho</span>
                  <select
                    value={al.lugar_hecho_id ?? ''}
                    onChange={(e) =>
                      actualizar(idx, {
                        lugar_hecho_id: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  >
                    <option value="">Seleccioná lugar…</option>
                    {catalogos.lugaresHecho.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nombre}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span className="field-label">Detalle del lugar</span>
                  <select
                    value={al.detalle_lugar_id ?? ''}
                    onChange={(e) =>
                      actualizar(idx, {
                        detalle_lugar_id: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  >
                    <option value="">Seleccioná detalle…</option>
                    {catalogos.detallesLugar.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nombre}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field span-all">
                  <span className="field-label">Breve descripción allanamiento / procedimiento</span>
                  <textarea
                    rows={2}
                    placeholder="Resultado obtenido, elementos secuestrados, personas identificadas…"
                    value={al.observaciones}
                    onChange={(e) => actualizar(idx, { observaciones: e.target.value })}
                  />
                </label>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};

// ============================================================================
// PASO 8 — ELEMENTOS SECUESTRADOS (Filtrable por teclado + Matriz DGDRyA)
// ============================================================================

interface PropsPaso8 {
  catalogos: CatalogosPayload;
  tipoProcedimiento: TipoProcedimiento;
  secuestros: SecuestroElemento[];
  detalleSecuestros: string;
  vehiculos: VehiculoSecuestrado[];
  animales: AnimalInvolucrado[];
  onChangeSecuestros: (nuevos: SecuestroElemento[]) => void;
  onChangeDetalle: (txt: string) => void;
  onChangeVehiculos: (v: VehiculoSecuestrado[]) => void;
  onChangeAnimales: (a: AnimalInvolucrado[]) => void;
}

export const Paso8ElementosSecuestrados: React.FC<PropsPaso8> = ({
  catalogos,
  tipoProcedimiento,
  secuestros,
  detalleSecuestros,
  vehiculos,
  animales,
  onChangeSecuestros,
  onChangeDetalle,
  onChangeVehiculos,
  onChangeAnimales,
}) => {
  const [filtroTeclado, setFiltroTeclado] = useState('');
  const [rubroActivo, setRubroActivo] = useState<string>('TODOS');
  const [verVehiculosAnimales, setVerVehiculosAnimales] = useState(
    vehiculos.length > 0 || animales.length > 0
  );

  const activas = useMemo(
    () => catalogos.categoriasSecuestro.filter((c) => c.activo),
    [catalogos.categoriasSecuestro]
  );

  const idsSeleccionados = useMemo(
    () => new Set(secuestros.map((s) => s.categoria_id)),
    [secuestros]
  );

  const rubrosResumen = useMemo(() => {
    const mapa = new Map<string, { total: number; seleccionados: number }>();
    for (const c of activas) {
      const r = c.rubro || 'Otros';
      const actual = mapa.get(r) || { total: 0, seleccionados: 0 };
      actual.total += 1;
      if (idsSeleccionados.has(c.id)) actual.seleccionados += 1;
      mapa.set(r, actual);
    }
    return Array.from(mapa.entries()).sort((a, b) => a[0].localeCompare(b[0], 'es'));
  }, [activas, idsSeleccionados]);

  const categoriasFiltradas = useMemo(() => {
    const q = filtroTeclado.trim().toLowerCase();
    return activas.filter((c) => {
      if (rubroActivo !== 'TODOS' && (c.rubro || 'Otros') !== rubroActivo) return false;
      if (!q) return true;
      return (
        c.subcategoria.toLowerCase().includes(q) ||
        c.rubro.toLowerCase().includes(q)
      );
    });
  }, [activas, filtroTeclado, rubroActivo]);

  const toggleCategoria = (catId: number) => {
    if (idsSeleccionados.has(catId)) {
      onChangeSecuestros(secuestros.filter((s) => s.categoria_id !== catId));
      return;
    }
    const cat = catalogos.categoriasSecuestro.find((c) => c.id === catId);
    if (!cat) return;
    const origenDefault: OrigenSecuestro = cat.permite_origen
      ? tipoProcedimiento === 'CAUSA'
        ? 'PROCESAL_CAUSA'
        : 'INFRACCION'
      : 'NO_APLICA';

    onChangeSecuestros([
      ...secuestros,
      {
        categoria_id: cat.id,
        rubro: cat.rubro,
        subcategoria: cat.subcategoria,
        origen: origenDefault,
        cantidad: 1,
        unidad_codigo: cat.unidad_defecto || 'UNID',
        valor_estimado_ars: null,
        descripcion_detalle: '',
      },
    ]);
  };

  const duplicarEnOtraUnidad = (item: SecuestroElemento) => {
    onChangeSecuestros([...secuestros, { ...item, id: undefined, cantidad: 1 }]);
  };

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {/* PANEL DE CATÁLOGO CON BUSCADOR Y PÍLDORAS POR RUBRO */}
      <div className="secuestro-selector-panel">
        <div className="secuestro-selector-top">
          <div className="secuestro-selector-head">
            <div>
              <strong style={{ fontSize: '0.92rem', color: 'var(--text)' }}>
                Elemento secuestrado / encontrado
              </strong>
              <span className="field-hint" style={{ marginLeft: 8 }}>
                Presioná letras para filtrar o elegí un rubro
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className={`tag ${secuestros.length > 0 ? 'accent' : ''}`}>
                {secuestros.length} {secuestros.length === 1 ? 'seleccionado' : 'seleccionados'}
              </span>
              {(filtroTeclado || rubroActivo !== 'TODOS') && (
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() => {
                    setFiltroTeclado('');
                    setRubroActivo('TODOS');
                  }}
                >
                  Ver todos ({activas.length})
                </button>
              )}
            </div>
          </div>

          <div className="input-icon">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={filtroTeclado}
              onChange={(e) => setFiltroTeclado(e.target.value)}
              placeholder="Filtrá por nombre o rubro (ej.: VACUNA, ESCOPETA, LEÑA, HOJA DE COCA)…"
            />
          </div>

          <div className="rubro-pills-bar" role="tablist" aria-label="Filtrar por rubro">
            <button
              type="button"
              className={`rubro-pill${rubroActivo === 'TODOS' ? ' active' : ''}`}
              onClick={() => setRubroActivo('TODOS')}
            >
              <span>Todos</span>
              <span className="rubro-pill-count">({activas.length})</span>
            </button>
            {rubrosResumen.map(([rubro, info]) => (
              <button
                key={rubro}
                type="button"
                className={`rubro-pill${rubroActivo === rubro ? ' active' : ''}${info.seleccionados > 0 ? ' has-selected' : ''}`}
                onClick={() => setRubroActivo((prev) => (prev === rubro ? 'TODOS' : rubro))}
              >
                <span>{rubro}</span>
                <span className="rubro-pill-count">
                  ({info.seleccionados > 0 ? `${info.seleccionados}/` : ''}
                  {info.total})
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="secuestro-cards-scroll">
          {categoriasFiltradas.length === 0 ? (
            <div style={{ padding: '18px 8px', textAlign: 'center', color: 'var(--text-2)', fontSize: '0.84rem' }}>
              No hay categorías que coincidan con <strong>“{filtroTeclado}”</strong>.
            </div>
          ) : (
            <div className="secuestro-cards-grid">
              {categoriasFiltradas.map((cat) => {
                const checked = idsSeleccionados.has(cat.id);
                return (
                  <label key={cat.id} className={`secuestro-card${checked ? ' selected' : ''}`}>
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={checked}
                      onChange={() => toggleCategoria(cat.id)}
                    />
                    <span className="check-box" aria-hidden="true">
                      <Check size={12} strokeWidth={3} />
                    </span>
                    <span className="secuestro-card-copy">
                      <strong title={cat.subcategoria}>{cat.subcategoria}</strong>
                      <span className="secuestro-card-meta">
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {cat.rubro}
                        </span>
                        <span className="secuestro-unit-badge">{cat.unidad_defecto}</span>
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* PANEL DE ELEMENTOS SELECCIONADOS (CANTIDAD, UNIDAD Y ORIGEN PARA MATRIZ MENSUAL) */}
      {secuestros.length === 0 ? (
        <div className="secuestro-empty-hint">
          <span>
            Tildá uno o más elementos del catálogo superior para cargar su <strong>cantidad</strong>,{' '}
            <strong>unidad de medida</strong> y <strong>origen</strong> (impacta directo en la Matriz Estadística Mensual).
          </span>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span className="section-label">
              Elementos cuantificados para la Matriz Estadística ({secuestros.length})
            </span>
          </div>
          <div className="table-wrap bordered">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Elemento / Rubro</th>
                  <th style={{ width: 135 }}>Cantidad *</th>
                  <th style={{ width: 195 }}>Unidad de medida</th>
                  <th style={{ width: 175 }}>Origen</th>
                  <th className="num" style={{ width: 110 }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {secuestros.map((s, idx) => {
                  const cat = catalogos.categoriasSecuestro.find((c) => c.id === s.categoria_id);
                  const unidadInfo = catalogos.unidades.find((u) => u.codigo === s.unidad_codigo);
                  const esEntero = unidadInfo?.tipo_dato === 'ENTERO';

                  return (
                    <tr key={idx}>
                      <td>
                        <span className="cell-strong">{cat?.subcategoria || s.subcategoria}</span>
                        <span className="cell-secondary">{cat?.rubro || s.rubro}</span>
                      </td>
                      <td>
                        <input
                          type="number"
                          aria-label={`Cantidad para ${cat?.subcategoria || s.subcategoria}`}
                          min="0"
                          step={esEntero ? '1' : '0.01'}
                          value={s.cantidad}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : Number(e.target.value);
                            onChangeSecuestros(
                              secuestros.map((r, i) => (i === idx ? { ...r, cantidad: val } : r))
                            );
                          }}
                        />
                      </td>
                      <td>
                        <select
                          aria-label={`Unidad para ${cat?.subcategoria || s.subcategoria}`}
                          value={s.unidad_codigo}
                          onChange={(e) =>
                            onChangeSecuestros(
                              secuestros.map((r, i) =>
                                i === idx ? { ...r, unidad_codigo: e.target.value } : r
                              )
                            )
                          }
                        >
                          {catalogos.unidades.map((u) => (
                            <option key={u.codigo} value={u.codigo}>
                              {u.codigo} — {u.nombre}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          aria-label={`Origen para ${cat?.subcategoria || s.subcategoria}`}
                          value={s.origen}
                          disabled={!cat?.permite_origen}
                          onChange={(e) =>
                            onChangeSecuestros(
                              secuestros.map((r, i) =>
                                i === idx ? { ...r, origen: e.target.value as OrigenSecuestro } : r
                              )
                            )
                          }
                        >
                          {cat?.permite_origen ? (
                            <>
                              <option value="PROCESAL_CAUSA">Procesal / Causa</option>
                              <option value="INFRACCION">Infracción</option>
                            </>
                          ) : (
                            <option value="NO_APLICA">No aplica</option>
                          )}
                        </select>
                      </td>
                      <td className="num">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn ghost icon sm"
                            onClick={() => duplicarEnOtraUnidad(s)}
                            title="Agregar este rubro en otra unidad de medida"
                            aria-label="Duplicar en otra unidad"
                          >
                            <Plus size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn ghost icon sm danger"
                            onClick={() =>
                              onChangeSecuestros(secuestros.filter((_, i) => i !== idx))
                            }
                            title="Quitar elemento"
                            aria-label="Quitar elemento"
                          >
                            <Minus size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Acordeón opcional para vehículos secuestrados y animales rescatados/secuestrados */}
      <div className={`accordion${verVehiculosAnimales ? ' open' : ''}`}>
        <button
          type="button"
          className="accordion-head"
          aria-expanded={verVehiculosAnimales}
          onClick={() => setVerVehiculosAnimales((v) => !v)}
        >
          <span className="accordion-title">
            <ChevronDown size={18} aria-hidden="true" />
            <Truck size={18} aria-hidden="true" />
            <span>
              <strong>Vehículos secuestrados y animales involucrados (opcional)</strong>
              <small>Impacta en los bloques de Vehículos y Animales de la planilla mensual</small>
            </span>
          </span>
          <span className="accordion-count">
            {vehiculos.length + animales.length} cargados
          </span>
        </button>
        <Collapse open={verVehiculosAnimales} id="wiz-veh-anim">
          <div className="accordion-body">
            <div className="form-grid">
              <div style={{ display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="section-label">Vehículos ({vehiculos.length})</span>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() =>
                      onChangeVehiculos([
                        ...vehiculos,
                        {
                          tipo_vehiculo: 'CAMIONETA',
                          motivo: tipoProcedimiento === 'CAUSA' ? 'PROCESAL' : 'INFRACCION',
                          cantidad: 1,
                          marca_modelo: '',
                          dominio_patente: '',
                          observaciones: '',
                        },
                      ])
                    }
                  >
                    <Plus size={14} aria-hidden="true" /> Vehículo
                  </button>
                </div>
                {vehiculos.map((v, i) => (
                  <div key={i} className="entry-row">
                    <div className="form-grid">
                      <select
                        value={v.tipo_vehiculo}
                        onChange={(e) =>
                          onChangeVehiculos(
                            vehiculos.map((r, idx) =>
                              idx === i ? { ...r, tipo_vehiculo: e.target.value as TipoVehiculo } : r
                            )
                          )
                        }
                      >
                        <option value="MOTO">Moto</option>
                        <option value="AUTO">Auto</option>
                        <option value="CAMIONETA">Camioneta</option>
                        <option value="CAMION">Camión</option>
                        <option value="TRAILER">Tráiler</option>
                        <option value="ACOPLADO">Acoplado</option>
                        <option value="CARRO_TRACCION_SANGRE">Tracción a sangre</option>
                        <option value="BICICLETA">Bicicleta</option>
                        <option value="OTRO">Otro</option>
                      </select>
                      <select
                        value={v.motivo}
                        onChange={(e) =>
                          onChangeVehiculos(
                            vehiculos.map((r, idx) =>
                              idx === i ? { ...r, motivo: e.target.value as MotivoVehiculo } : r
                            )
                          )
                        }
                      >
                        <option value="PROCESAL">Procesal</option>
                        <option value="PEDIDO_SECUESTRO_ART_289">Art. 289 / Secuestro</option>
                        <option value="DEPOSITO">Depósito</option>
                        <option value="INFRACCION">Infracción</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Marca / Modelo"
                        value={v.marca_modelo}
                        onChange={(e) =>
                          onChangeVehiculos(
                            vehiculos.map((r, idx) =>
                              idx === i ? { ...r, marca_modelo: e.target.value } : r
                            )
                          )
                        }
                      />
                      <div className="field-with-plus">
                        <input
                          type="text"
                          placeholder="Dominio"
                          value={v.dominio_patente}
                          onChange={(e) =>
                            onChangeVehiculos(
                              vehiculos.map((r, idx) =>
                                idx === i
                                  ? { ...r, dominio_patente: e.target.value.toUpperCase() }
                                  : r
                              )
                            )
                          }
                        />
                        <button
                          type="button"
                          className="btn ghost icon sm danger"
                          onClick={() => onChangeVehiculos(vehiculos.filter((_, idx) => idx !== i))}
                          aria-label="Quitar vehículo"
                        >
                          <Minus size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="section-label">Animales ({animales.length})</span>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() =>
                      onChangeAnimales([
                        ...animales,
                        {
                          accion: 'SECUESTRADO',
                          origen: tipoProcedimiento === 'CAUSA' ? 'PROCESAL' : 'INFRACCION',
                          especie: 'VACUNO',
                          cantidad: 1,
                          detalle_especie: '',
                        },
                      ])
                    }
                  >
                    <Plus size={14} aria-hidden="true" /> Animal
                  </button>
                </div>
                {animales.map((an, i) => (
                  <div key={i} className="entry-row">
                    <div className="form-grid">
                      <select
                        value={an.accion}
                        onChange={(e) =>
                          onChangeAnimales(
                            animales.map((r, idx) =>
                              idx === i ? { ...r, accion: e.target.value as AccionAnimal } : r
                            )
                          )
                        }
                      >
                        <option value="SECUESTRADO">Secuestrado</option>
                        <option value="RESCATADO">Rescatado</option>
                      </select>
                      <select
                        value={an.especie}
                        onChange={(e) =>
                          onChangeAnimales(
                            animales.map((r, idx) =>
                              idx === i ? { ...r, especie: e.target.value as EspecieAnimal } : r
                            )
                          )
                        }
                      >
                        <option value="VACUNO">Vacuno</option>
                        <option value="EQUINO">Equino</option>
                        <option value="PORCINO">Porcino</option>
                        <option value="CAPRINO">Caprino</option>
                        <option value="OVINO">Ovino</option>
                        <option value="AVE">Ave</option>
                        <option value="PEZ">Pez</option>
                        <option value="REPTIL">Reptil</option>
                        <option value="OTRO">Otro</option>
                      </select>
                      <input
                        type="number"
                        min="1"
                        value={an.cantidad}
                        onChange={(e) =>
                          onChangeAnimales(
                            animales.map((r, idx) =>
                              idx === i
                                ? { ...r, cantidad: Math.max(1, Number(e.target.value || 1)) }
                                : r
                            )
                          )
                        }
                      />
                      <div className="field-with-plus">
                        <input
                          type="text"
                          placeholder="Detalle especie / pelaje"
                          value={an.detalle_especie}
                          onChange={(e) =>
                            onChangeAnimales(
                              animales.map((r, idx) =>
                                idx === i ? { ...r, detalle_especie: e.target.value } : r
                              )
                            )
                          }
                        />
                        <button
                          type="button"
                          className="btn ghost icon sm danger"
                          onClick={() => onChangeAnimales(animales.filter((_, idx) => idx !== i))}
                          aria-label="Quitar animal"
                        >
                          <Minus size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Collapse>
      </div>

      <label className="field">
        <span className="field-label">Detalle elementos secuestrados</span>
        <textarea
          rows={3}
          placeholder="Detalle del acta de secuestro, estado bromatológico, numeraciones o depósito judicial…"
          value={detalleSecuestros}
          onChange={(e) => onChangeDetalle(e.target.value)}
        />
      </label>
    </div>
  );
};
