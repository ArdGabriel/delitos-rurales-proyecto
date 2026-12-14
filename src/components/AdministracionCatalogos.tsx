import React, { useEffect, useMemo, useState } from 'react';
import { Building2, MapPin, Package, Ruler, Plus, Power, Search, AlertCircle, Globe, Save, ShieldAlert, Trash2 } from 'lucide-react';
import { CatalogosPayload } from '../types/domain';
import { api } from '../services/api';
import { buildMarkerHtml, COLORES_PIN_SUGERIDOS, ICONOS_DISPONIBLES } from '../utils/formatters';

type Tab = 'DEPENDENCIAS' | 'SUSTRAIDOS' | 'TIPIFICACIONES' | 'CATEGORIAS' | 'UNIDADES' | 'GOOGLE_MAPS';

interface Props {
  catalogos: CatalogosPayload;
  onCatalogosActualizados: () => void;
  onAviso: (texto: string, tipo?: 'ok' | 'error') => void;
  onApiKeyActualizada?: () => Promise<void> | void;
  tabInicial?: Tab;
}

function EstadoActivo({ activo, femenino = false }: { activo: boolean; femenino?: boolean }) {
  return (
    <span className={`status ${activo ? 'ok' : 'muted'}`}>
      {activo ? (femenino ? 'Activa' : 'Activo') : femenino ? 'Inactiva' : 'Inactivo'}
    </span>
  );
}

export const AdministracionCatalogos: React.FC<Props> = ({
  catalogos,
  onCatalogosActualizados,
  onAviso,
  onApiKeyActualizada,
  tabInicial = 'DEPENDENCIAS',
}) => {
  const [tabActiva, setTabActiva] = useState<Tab>(tabInicial);
  const [error, setError] = useState<string | null>(null);
  const [cambiando, setCambiando] = useState<string | null>(null);

  const [ajustesGmaps, setAjustesGmaps] = useState<{
    googleMapsConfigurada: boolean;
    googleMapsKeyEnmascarada: string;
    origen: string;
  } | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');

  const cargarAjustes = async () => {
    try {
      setAjustesGmaps(await api.getAjustes());
    } catch {
      // ignorar
    }
  };

  useEffect(() => {
    setTabActiva(tabInicial);
  }, [tabInicial]);

  useEffect(() => {
    cargarAjustes();
  }, []);

  // Formulario de dependencia
  const [depNombre, setDepNombre] = useState('');
  const [depZona, setDepZona] = useState('');

  // Formulario de tipificación
  const [tipNombre, setTipNombre] = useState('');
  const [tipColor, setTipColor] = useState('#D32F2F');
  const [tipIcono, setTipIcono] = useState('cow');

  // Formulario de categoría de secuestro
  const [catRubro, setCatRubro] = useState('');
  const [catSubcategoria, setCatSubcategoria] = useState('');
  const [catUnidadDef, setCatUnidadDef] = useState('UNID');
  const [catPermiteOrigen, setCatPermiteOrigen] = useState(true);
  const [filtroCat, setFiltroCat] = useState('');

  // Formulario de unidad
  const [uniCodigo, setUniCodigo] = useState('');
  const [uniNombre, setUniNombre] = useState('');
  const [uniTipo, setUniTipo] = useState<'ENTERO' | 'DECIMAL'>('ENTERO');

  // Formulario y filtro de elementos sustraídos (Admin)
  const [sustNombre, setSustNombre] = useState('');
  const [filtroSust, setFiltroSust] = useState('');

  const sustraidosFiltrados = useMemo(() => {
    const q = filtroSust.trim().toLowerCase();
    if (!q) return catalogos.elementosSustraidos;
    return catalogos.elementosSustraidos.filter((e) => e.nombre.toLowerCase().includes(q));
  }, [catalogos.elementosSustraidos, filtroSust]);

  const rubrosExistentes = useMemo(() => {
    const s = new Set<string>();
    for (const c of catalogos.categoriasSecuestro) s.add(c.rubro);
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'es'));
  }, [catalogos.categoriasSecuestro]);

  const categoriasFiltradas = useMemo(() => {
    if (!filtroCat.trim()) return catalogos.categoriasSecuestro;
    const q = filtroCat.trim().toLowerCase();
    return catalogos.categoriasSecuestro.filter(
      (c) =>
        c.rubro.toLowerCase().includes(q) ||
        c.subcategoria.toLowerCase().includes(q) ||
        (c.unidad_defecto || '').toLowerCase().includes(q)
    );
  }, [catalogos.categoriasSecuestro, filtroCat]);

  // Alta: el error de validación queda a la vista; el éxito va por aviso.
  const crear = (accion: () => Promise<unknown>, exito: string, limpiar: () => void) => async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await accion();
      limpiar();
      onAviso(exito);
      onCatalogosActualizados();
    } catch (err: any) {
      setError(err?.message || 'No se pudo guardar.');
    }
  };

  const alternarActivo = async (clave: string, accion: () => Promise<unknown>, exito: string) => {
    setCambiando(clave);
    try {
      await accion();
      onAviso(exito);
      onCatalogosActualizados();
    } catch (err: any) {
      onAviso(err?.message || 'No se pudo cambiar el estado.', 'error');
    } finally {
      setCambiando(null);
    }
  };

  const tabs: Array<{ id: Tab; label: string; icono: React.ReactNode; cantidad?: number }> = [
    { id: 'DEPENDENCIAS', label: 'Dependencias', icono: <Building2 size={16} aria-hidden="true" />, cantidad: catalogos.dependencias.length },
    { id: 'SUSTRAIDOS', label: 'Elementos sustraídos', icono: <ShieldAlert size={16} aria-hidden="true" />, cantidad: catalogos.elementosSustraidos.length },
    { id: 'TIPIFICACIONES', label: 'Tipificaciones', icono: <MapPin size={16} aria-hidden="true" />, cantidad: catalogos.tipificaciones.length },
    { id: 'CATEGORIAS', label: 'Categorías de secuestro', icono: <Package size={16} aria-hidden="true" />, cantidad: catalogos.categoriasSecuestro.length },
    { id: 'UNIDADES', label: 'Unidades de medida', icono: <Ruler size={16} aria-hidden="true" />, cantidad: catalogos.unidades.length },
  ];

  return (
    <div className="page-stack">
      <div className="page-title">
        <div>
          <h1>Catálogos</h1>
          <p>Dependencias, tipificaciones del mapa, categorías de secuestro y unidades de medida, sin tocar código.</p>
        </div>
      </div>

      <div className="segmented catalogo-tabs" role="group" aria-label="Catálogo">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tabActiva === t.id}
            onClick={() => {
              setError(null);
              setTabActiva(t.id);
            }}
          >
            {t.icono}
            {t.label}
            {t.cantidad !== undefined && <span className="count">{t.cantidad}</span>}
          </button>
        ))}
      </div>

      {error && (
        <div className="error-box" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {tabActiva === 'SUSTRAIDOS' && (
        <div className="catalogo-grid">
          <form
            className="panel panel-form"
            onSubmit={crear(
              () => api.crearElementoSustraido(sustNombre),
              'Elemento sustraído agregado al catálogo',
              () => setSustNombre('')
            )}
          >
            <h2>Nuevo elemento sustraído</h2>
            <p className="field-hint" style={{ margin: 0 }}>
              Los elementos activos aparecen disponibles para los Operadores en el Paso 3 de carga y en el filtro del Mapa.
            </p>
            <label className="field">
              <span className="field-label">
                Nombre del elemento<span className="req">*</span>
              </span>
              <input
                type="text"
                required
                placeholder="Ej.: Equipos de riego solar, Colmenas / Apicultura…"
                value={sustNombre}
                onChange={(e) => setSustNombre(e.target.value)}
              />
            </label>
            <button type="submit" className="btn primary">
              <Plus size={16} aria-hidden="true" />
              Agregar elemento
            </button>
          </form>

          <div className="panel flush">
            <div className="panel-heading">
              <h2>Elementos sustraídos disponibles ({sustraidosFiltrados.length})</h2>
              <div className="input-icon" style={{ width: 'min(260px, 100%)' }}>
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Filtrar elemento…"
                  value={filtroSust}
                  onChange={(e) => setFiltroSust(e.target.value)}
                />
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Elemento sustraído</th>
                    <th>Origen</th>
                    <th className="num">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {sustraidosFiltrados.map((el) => (
                    <tr key={el.id}>
                      <td>
                        <strong className="cell-strong">{el.nombre}</strong>
                      </td>
                      <td>
                        <span className={`tag${el.es_personalizado ? ' accent' : ''}`}>
                          {el.es_personalizado ? 'Agregado por Admin' : 'Catálogo base'}
                        </span>
                      </td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn ghost sm danger"
                          disabled={cambiando === `sust-${el.id}`}
                          onClick={() => {
                            if (!window.confirm(`¿Quitar "${el.nombre}" del catálogo de elementos sustraídos?`)) return;
                            alternarActivo(
                              `sust-${el.id}`,
                              () => api.eliminarElementoSustraido(el.id),
                              `Elemento "${el.nombre}" quitado del catálogo`
                            );
                          }}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          Quitar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tabActiva === 'DEPENDENCIAS' && (
        <div className="catalogo-grid">
          <form
            className="panel panel-form"
            onSubmit={crear(
              () => api.crearDependencia({ nombre: depNombre, zona: depZona }),
              'Dependencia agregada',
              () => {
                setDepNombre('');
                setDepZona('');
              }
            )}
          >
            <h2>Nueva dependencia</h2>
            <label className="field">
              <span className="field-label">
                Nombre oficial<span className="req">*</span>
              </span>
              <input
                type="text"
                required
                placeholder="División Delitos Rurales N° 7, Alberdi"
                value={depNombre}
                onChange={(e) => setDepNombre(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field-label">Zona o jurisdicción</span>
              <input type="text" placeholder="Sur" value={depZona} onChange={(e) => setDepZona(e.target.value)} />
            </label>
            <button type="submit" className="btn primary">
              <Plus size={16} aria-hidden="true" />
              Agregar dependencia
            </button>
          </form>

          <div className="panel flush">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="num">N°</th>
                    <th>Dependencia</th>
                    <th>Zona</th>
                    <th>Estado</th>
                    <th className="num">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {catalogos.dependencias.map((d) => (
                    <tr key={d.id}>
                      <td className="num">{d.id}</td>
                      <td>
                        <span className="cell-strong">{d.nombre}</span>
                      </td>
                      <td>{d.zona || '—'}</td>
                      <td>
                        <EstadoActivo activo={d.activa} femenino />
                      </td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn sm"
                          disabled={cambiando === `dep-${d.id}`}
                          onClick={() =>
                            alternarActivo(
                              `dep-${d.id}`,
                              () => api.actualizarDependencia(d.id, { activa: !d.activa }),
                              d.activa ? 'Dependencia desactivada' : 'Dependencia activada'
                            )
                          }
                        >
                          <Power size={14} aria-hidden="true" />
                          {d.activa ? 'Desactivar' : 'Activar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tabActiva === 'TIPIFICACIONES' && (
        <div className="catalogo-grid">
          <form
            className="panel panel-form"
            onSubmit={crear(
              () => api.crearTipificacion({ nombre: tipNombre, color_pin: tipColor, icono: tipIcono }),
              'Tipificación agregada al mapa',
              () => setTipNombre('')
            )}
          >
            <h2>Nueva tipificación</h2>
            <label className="field">
              <span className="field-label">
                Nombre<span className="req">*</span>
              </span>
              <input
                type="text"
                required
                placeholder="Quema de pastizales o cañaverales"
                value={tipNombre}
                onChange={(e) => setTipNombre(e.target.value)}
              />
            </label>
            <div className="field">
              <span className="field-label" id="color-pin-label">
                Color del pin
              </span>
              <div className="color-row">
                <input
                  type="color"
                  className="color-input"
                  aria-labelledby="color-pin-label"
                  value={tipColor}
                  onChange={(e) => setTipColor(e.target.value)}
                />
                <input
                  type="text"
                  aria-label="Código del color"
                  value={tipColor}
                  onChange={(e) => setTipColor(e.target.value)}
                />
              </div>
              <div className="swatch-list" role="group" aria-label="Colores sugeridos">
                {COLORES_PIN_SUGERIDOS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    aria-pressed={tipColor.toUpperCase() === c}
                    onClick={() => setTipColor(c)}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <label className="field">
              <span className="field-label">Ícono</span>
              <select value={tipIcono} onChange={(e) => setTipIcono(e.target.value)}>
                {ICONOS_DISPONIBLES.map((ic) => (
                  <option key={ic.codigo} value={ic.codigo}>
                    {ic.etiqueta}
                  </option>
                ))}
              </select>
            </label>
            <div className="pin-preview" aria-label="Vista previa de los pines">
              <figure>
                <div
                  dangerouslySetInnerHTML={{
                    __html: buildMarkerHtml({ claseRegistro: 'PROCEDIMIENTO', colorPin: tipColor, icono: tipIcono }),
                  }}
                />
                <figcaption>Procedimiento</figcaption>
              </figure>
              <figure>
                <div
                  dangerouslySetInnerHTML={{
                    __html: buildMarkerHtml({ claseRegistro: 'HECHO_DENUNCIADO', colorPin: tipColor, icono: tipIcono }),
                  }}
                />
                <figcaption>Hecho denunciado</figcaption>
              </figure>
            </div>
            <button type="submit" className="btn primary">
              <Plus size={16} aria-hidden="true" />
              Agregar tipificación
            </button>
          </form>

          <div className="panel flush">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Pin</th>
                    <th>Tipificación</th>
                    <th>Ícono y color</th>
                    <th>Estado</th>
                    <th className="num">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {catalogos.tipificaciones.map((t) => (
                    <tr key={t.id}>
                      <td style={{ paddingBlock: 6 }}>
                        <div
                          className="pin-mini"
                          aria-hidden="true"
                          dangerouslySetInnerHTML={{
                            __html: buildMarkerHtml({ claseRegistro: 'PROCEDIMIENTO', colorPin: t.color_pin, icono: t.icono }),
                          }}
                        />
                      </td>
                      <td>
                        <span className="cell-strong">{t.nombre}</span>
                      </td>
                      <td>
                        {ICONOS_DISPONIBLES.find((ic) => ic.codigo === t.icono)?.etiqueta || t.icono}
                        <span className="cell-secondary">{t.color_pin}</span>
                      </td>
                      <td>
                        <EstadoActivo activo={t.activo} femenino />
                      </td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn sm"
                          disabled={cambiando === `tip-${t.id}`}
                          onClick={() =>
                            alternarActivo(
                              `tip-${t.id}`,
                              () => api.actualizarTipificacion(t.id, { activo: !t.activo }),
                              t.activo ? 'Tipificación desactivada' : 'Tipificación activada'
                            )
                          }
                        >
                          <Power size={14} aria-hidden="true" />
                          {t.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tabActiva === 'CATEGORIAS' && (
        <div className="catalogo-grid">
          <form
            className="panel panel-form"
            onSubmit={crear(
              () =>
                api.crearCategoriaSecuestro({
                  rubro: catRubro,
                  subcategoria: catSubcategoria,
                  permite_origen: catPermiteOrigen,
                  unidad_defecto: catUnidadDef,
                }),
              'Categoría de secuestro agregada',
              () => setCatSubcategoria('')
            )}
          >
            <h2>Nueva categoría de secuestro</h2>
            <label className="field">
              <span className="field-label">
                Rubro<span className="req">*</span>
              </span>
              <input
                type="text"
                list="lista-rubros-existentes"
                required
                className="uppercase"
                placeholder="FORESTAL"
                value={catRubro}
                onChange={(e) => setCatRubro(e.target.value)}
              />
              <span className="field-hint">Elegí uno existente o escribí uno nuevo.</span>
              <datalist id="lista-rubros-existentes">
                {rubrosExistentes.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </label>
            <label className="field">
              <span className="field-label">
                Subcategoría<span className="req">*</span>
              </span>
              <input
                type="text"
                required
                className="uppercase"
                placeholder="DURMIENTES DE QUEBRACHO"
                value={catSubcategoria}
                onChange={(e) => setCatSubcategoria(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field-label">
                Unidad por defecto<span className="req">*</span>
              </span>
              <select value={catUnidadDef} onChange={(e) => setCatUnidadDef(e.target.value)}>
                {catalogos.unidades.map((u) => (
                  <option key={u.codigo} value={u.codigo}>
                    {u.codigo} · {u.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="check-field" style={{ alignItems: 'flex-start' }}>
              <input
                type="checkbox"
                checked={catPermiteOrigen}
                onChange={(e) => setCatPermiteOrigen(e.target.checked)}
                style={{ marginTop: 2 }}
              />
              <span>
                Distinguir origen (causa o infracción)
                <span className="field-hint" style={{ display: 'block', marginTop: 2 }}>
                  La planilla oficial separa si el secuestro vino de una causa penal o de una infracción.
                </span>
              </span>
            </label>
            <button type="submit" className="btn primary">
              <Plus size={16} aria-hidden="true" />
              Agregar categoría
            </button>
          </form>

          <div className="panel flush">
            <div className="panel-heading">
              <h2>Rubros y subcategorías</h2>
              <label className="input-icon catalogo-filtro">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Filtrar rubro o subcategoría"
                  placeholder="Filtrar rubro o subcategoría"
                  value={filtroCat}
                  onChange={(e) => setFiltroCat(e.target.value)}
                />
              </label>
            </div>
            {categoriasFiltradas.length === 0 ? (
              <div className="empty-state" style={{ border: 0, borderRadius: 0 }}>
                <strong>Ninguna categoría coincide</strong>
                <span>Probá con otro texto.</span>
              </div>
            ) : (
              <div className="table-wrap catalogo-tabla">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Rubro</th>
                      <th>Subcategoría</th>
                      <th>Unidad</th>
                      <th>Origen</th>
                      <th>Estado</th>
                      <th className="num">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categoriasFiltradas.map((c) => (
                      <tr key={c.id}>
                        <td>{c.rubro}</td>
                        <td>
                          <span className="cell-strong">{c.subcategoria}</span>
                        </td>
                        <td>{c.unidad_defecto ? <span className="tag">{c.unidad_defecto}</span> : '—'}</td>
                        <td>{c.permite_origen ? 'Causa o infracción' : 'General'}</td>
                        <td>
                          <EstadoActivo activo={c.activo} femenino />
                        </td>
                        <td className="num">
                          <button
                            type="button"
                            className="btn sm"
                            disabled={cambiando === `cat-${c.id}`}
                            onClick={() =>
                              alternarActivo(
                                `cat-${c.id}`,
                                () => api.actualizarCategoriaSecuestro(c.id, { activo: !c.activo }),
                                c.activo ? 'Categoría desactivada' : 'Categoría activada'
                              )
                            }
                          >
                            <Power size={14} aria-hidden="true" />
                            {c.activo ? 'Desactivar' : 'Activar'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tabActiva === 'UNIDADES' && (
        <div className="catalogo-grid">
          <form
            className="panel panel-form"
            onSubmit={crear(
              () => api.crearUnidadMedida({ codigo: uniCodigo, nombre: uniNombre, tipo_dato: uniTipo }),
              'Unidad de medida agregada',
              () => {
                setUniCodigo('');
                setUniNombre('');
              }
            )}
          >
            <h2>Nueva unidad de medida</h2>
            <label className="field">
              <span className="field-label">
                Código corto<span className="req">*</span>
              </span>
              <input
                type="text"
                required
                placeholder="FARDO"
                value={uniCodigo}
                onChange={(e) => setUniCodigo(e.target.value.toUpperCase())}
              />
              <span className="field-hint">Sin espacios.</span>
            </label>
            <label className="field">
              <span className="field-label">
                Nombre<span className="req">*</span>
              </span>
              <input
                type="text"
                required
                placeholder="Fardos prensados"
                value={uniNombre}
                onChange={(e) => setUniNombre(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field-label">
                Tipo numérico<span className="req">*</span>
              </span>
              <select value={uniTipo} onChange={(e) => setUniTipo(e.target.value as 'ENTERO' | 'DECIMAL')}>
                <option value="ENTERO">Entero (cantidades exactas)</option>
                <option value="DECIMAL">Decimal (admite fracciones, como 12,5)</option>
              </select>
            </label>
            <button type="submit" className="btn primary">
              <Plus size={16} aria-hidden="true" />
              Agregar unidad
            </button>
          </form>

          <div className="panel flush">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Nombre</th>
                    <th>Tipo</th>
                  </tr>
                </thead>
                <tbody>
                  {catalogos.unidades.map((u) => (
                    <tr key={u.codigo}>
                      <td>
                        <span className="tag">{u.codigo}</span>
                      </td>
                      <td>{u.nombre}</td>
                      <td>{u.tipo_dato === 'ENTERO' ? 'Entero' : 'Decimal'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tabActiva === 'GOOGLE_MAPS' && (
        <div className="panel" style={{ maxWidth: 740, display: 'grid', gap: 16 }}>
          <div className="panel-heading" style={{ marginBottom: 0 }}>
            <div>
              <h2>Configuración de Google Maps</h2>
              <p>
                Pegá o actualizá la API Key de Google Maps sin tocar código. Habilita en el mapa las vistas Calles, Satelital, Híbrido, Street View (Pegman) y el autocompletado de direcciones (Places / Geocoding). El Mapa Leaflet / Esri sigue siempre activo.
              </p>
            </div>
            <span className={`status ${ajustesGmaps?.googleMapsConfigurada ? 'ok' : 'warn'}`}>
              {ajustesGmaps?.googleMapsConfigurada ? 'Configurada' : 'Sin clave'}
            </span>
          </div>

          <div className="notice">
            <Globe size={18} aria-hidden="true" />
            <div>
              <strong>Estado:</strong>{' '}
              {ajustesGmaps?.googleMapsConfigurada
                ? `${ajustesGmaps.googleMapsKeyEnmascarada} (origen: ${
                    ajustesGmaps.origen === 'PANEL' ? 'Panel Admin' : '.env'
                  })`
                : 'No hay clave guardada actualmente. También podés definir VITE_GOOGLE_MAPS_API_KEY o GOOGLE_MAPS_API_KEY en .env.'}
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              try {
                await api.guardarGoogleMapsKey(apiKeyInput.trim());
                localStorage.setItem('dgdrya_motor_mapa', apiKeyInput.trim() ? 'GOOGLE' : 'LEAFLET');
                const teniaValor = Boolean(apiKeyInput.trim());
                setApiKeyInput('');
                await cargarAjustes();
                await onApiKeyActualizada?.();
                onAviso(teniaValor ? 'API Key de Google Maps actualizada' : 'API Key eliminada');
              } catch (err: any) {
                setError(err?.message || 'No se pudo guardar la clave.');
              }
            }}
            style={{ display: 'grid', gap: 10 }}
          >
            <label className="field">
              <span className="field-label">API Key de Google Maps Platform</span>
              <div className="field-with-plus">
                <input
                  type="text"
                  placeholder="AIzaSy…"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                />
                <button type="submit" className="btn primary">
                  <Save size={16} aria-hidden="true" />
                  Guardar clave
                </button>
              </div>
              <span className="field-hint">
                En Google Cloud habilitá Maps JavaScript API, Places API y Geocoding API. Dejá vacío y guardá para quitar la clave del panel.
              </span>
            </label>
          </form>
        </div>
      )}
    </div>
  );
};
