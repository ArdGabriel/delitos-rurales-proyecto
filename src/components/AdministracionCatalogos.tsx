import React, { useMemo, useState } from 'react';
import {
  Building2,
  MapPin,
  Package,
  Ruler,
  Plus,
  CheckCircle2,
  Power,
} from 'lucide-react';
import { CatalogosPayload } from '../types/domain';
import { api } from '../services/api';
import { buildMarkerHtml, ICONOS_DISPONIBLES } from '../utils/formatters';

const COLORES_SUGERIDOS = [
  '#D32F2F',
  '#C62828',
  '#EF6C00',
  '#0277BD',
  '#2E7D32',
  '#6D4C41',
  '#6A1B9A',
  '#AD1457',
  '#1565C0',
  '#455A64',
  '#00838F',
  '#0F172A',
];

interface Props {
  catalogos: CatalogosPayload;
  onCatalogosActualizados: () => void;
}

export const AdministracionCatalogos: React.FC<Props> = ({
  catalogos,
  onCatalogosActualizados,
}) => {
  const [tabActiva, setTabActiva] = useState<
    'DEPENDENCIAS' | 'TIPIFICACIONES' | 'CATEGORIAS' | 'UNIDADES'
  >('DEPENDENCIAS');

  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Estado formulario Dependencia
  const [depNombre, setDepNombre] = useState('');
  const [depZona, setDepZona] = useState('');

  // Estado formulario Tipificación
  const [tipNombre, setTipNombre] = useState('');
  const [tipColor, setTipColor] = useState('#D32F2F');
  const [tipIcono, setTipIcono] = useState('cow');

  // Estado formulario Categoría de Secuestro
  const [catRubro, setCatRubro] = useState('');
  const [catSubcategoria, setCatSubcategoria] = useState('');
  const [catUnidadDef, setCatUnidadDef] = useState('UNID');
  const [catPermiteOrigen, setCatPermiteOrigen] = useState(true);
  const [filtroCat, setFiltroCat] = useState('');

  // Estado formulario Unidad
  const [uniCodigo, setUniCodigo] = useState('');
  const [uniNombre, setUniNombre] = useState('');
  const [uniTipo, setUniTipo] = useState<'ENTERO' | 'DECIMAL'>('ENTERO');

  const rubrosExistentes = useMemo(() => {
    const s = new Set<string>();
    for (const c of catalogos.categoriasSecuestro) s.add(c.rubro);
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'es'));
  }, [catalogos.categoriasSecuestro]);

  const limpiarAvisos = () => {
    setMensaje(null);
    setError(null);
  };

  // Handlers
  const handleCrearDependencia = async (e: React.FormEvent) => {
    e.preventDefault();
    limpiarAvisos();
    try {
      await api.crearDependencia({ nombre: depNombre, zona: depZona });
      setDepNombre('');
      setDepZona('');
      setMensaje('Dependencia policial incorporada correctamente.');
      onCatalogosActualizados();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCrearTipificacion = async (e: React.FormEvent) => {
    e.preventDefault();
    limpiarAvisos();
    try {
      await api.crearTipificacion({
        nombre: tipNombre,
        color_pin: tipColor,
        icono: tipIcono,
      });
      setTipNombre('');
      setMensaje('Nueva tipificación del mapa registrada.');
      onCatalogosActualizados();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCrearCategoria = async (e: React.FormEvent) => {
    e.preventDefault();
    limpiarAvisos();
    try {
      await api.crearCategoriaSecuestro({
        rubro: catRubro,
        subcategoria: catSubcategoria,
        permite_origen: catPermiteOrigen,
        unidad_defecto: catUnidadDef,
      });
      setCatSubcategoria('');
      setMensaje('Categoría de secuestro agregada al catálogo oficial.');
      onCatalogosActualizados();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCrearUnidad = async (e: React.FormEvent) => {
    e.preventDefault();
    limpiarAvisos();
    try {
      await api.crearUnidadMedida({
        codigo: uniCodigo,
        nombre: uniNombre,
        tipo_dato: uniTipo,
      });
      setUniCodigo('');
      setUniNombre('');
      setMensaje('Unidad de medida incorporada al sistema.');
      onCatalogosActualizados();
    } catch (err: any) {
      setError(err.message);
    }
  };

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

  return (
    <div className="h-full overflow-y-auto bg-slate-100 p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Cabecera */}
        <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">
            Administración de Catálogos Maestros — DGDRyA
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Agregue o habilite nuevas dependencias policiales, tipificaciones delictivas del mapa, rubros/subcategorías de secuestro y unidades de medida sin modificar código.
          </p>

          {/* Pestañas */}
          <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                limpiarAvisos();
                setTabActiva('DEPENDENCIAS');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-bold transition-colors ${
                tabActiva === 'DEPENDENCIAS'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Building2 className="w-4 h-4" />
              Dependencias Policiales ({catalogos.dependencias.length})
            </button>

            <button
              type="button"
              onClick={() => {
                limpiarAvisos();
                setTabActiva('TIPIFICACIONES');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-bold transition-colors ${
                tabActiva === 'TIPIFICACIONES'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <MapPin className="w-4 h-4" />
              Tipificaciones del Mapa ({catalogos.tipificaciones.length})
            </button>

            <button
              type="button"
              onClick={() => {
                limpiarAvisos();
                setTabActiva('CATEGORIAS');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-bold transition-colors ${
                tabActiva === 'CATEGORIAS'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Package className="w-4 h-4" />
              Categorías de Secuestro ({catalogos.categoriasSecuestro.length})
            </button>

            <button
              type="button"
              onClick={() => {
                limpiarAvisos();
                setTabActiva('UNIDADES');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded text-xs font-bold transition-colors ${
                tabActiva === 'UNIDADES'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Ruler className="w-4 h-4" />
              Unidades de Medida ({catalogos.unidades.length})
            </button>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-300 text-red-800 px-4 py-3 rounded text-sm">
            {error}
          </div>
        )}
        {mensaje && (
          <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>{mensaje}</span>
          </div>
        )}

        {/* ================================================================
            1. DEPENDENCIAS POLICIALES
        ================================================================ */}
        {tabActiva === 'DEPENDENCIAS' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleCrearDependencia}
              className="lg:col-span-4 bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3 h-fit"
            >
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-2">
                Nueva Dependencia Policial
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre Oficial de la Unidad *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: División Delitos Rurales N° 7 - Alberdi"
                  value={depNombre}
                  onChange={(e) => setDepNombre(e.target.value)}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jurisdicción / Zona Regional
                </label>
                <input
                  type="text"
                  placeholder="Ej: Sur / Oeste"
                  value={depZona}
                  onChange={(e) => setDepZona(e.target.value)}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold py-2 px-4 rounded shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Agregar Dependencia
              </button>
            </form>

            <div className="lg:col-span-8 bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-900 text-white uppercase text-[11px]">
                  <tr>
                    <th className="text-left px-3 py-2.5">ID</th>
                    <th className="text-left px-3 py-2.5">Dependencia Policial</th>
                    <th className="text-left px-3 py-2.5">Zona</th>
                    <th className="text-center px-3 py-2.5">Estado</th>
                    <th className="text-right px-3 py-2.5">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {catalogos.dependencias.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono text-slate-500">#{d.id}</td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{d.nombre}</td>
                      <td className="px-3 py-2.5 text-slate-600">{d.zona || '—'}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                            d.activa
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-300'
                          }`}
                        >
                          {d.activa ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.actualizarDependencia(d.id, { activa: !d.activa });
                            onCatalogosActualizados();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-blue-700 px-2 py-1 rounded border border-slate-300 bg-white"
                        >
                          <Power className="w-3.5 h-3.5" />
                          {d.activa ? 'Desactivar' : 'Activar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================
            2. TIPIFICACIONES DEL MAPA
        ================================================================ */}
        {tabActiva === 'TIPIFICACIONES' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleCrearTipificacion}
              className="lg:col-span-4 bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3.5 h-fit"
            >
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-2">
                Nueva Tipificación del Mapa
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre de la Tipificación *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Quema de Pastizales / Cañaverales"
                  value={tipNombre}
                  onChange={(e) => setTipNombre(e.target.value)}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Color del Pin en el Mapa
                </label>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="color"
                    value={tipColor}
                    onChange={(e) => setTipColor(e.target.value)}
                    className="h-8 w-12 border border-slate-300 rounded cursor-pointer"
                  />
                  <input
                    type="text"
                    value={tipColor}
                    onChange={(e) => setTipColor(e.target.value)}
                    className="flex-1 rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COLORES_SUGERIDOS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTipColor(c)}
                      className={`w-6 h-6 rounded-full border-2 ${
                        tipColor.toUpperCase() === c ? 'border-slate-950 scale-110' : 'border-white shadow'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ícono Operativo
                </label>
                <select
                  value={tipIcono}
                  onChange={(e) => setTipIcono(e.target.value)}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs bg-white"
                >
                  {ICONOS_DISPONIBLES.map((ic) => (
                    <option key={ic.codigo} value={ic.codigo}>
                      {ic.etiqueta} ({ic.codigo})
                    </option>
                  ))}
                </select>
              </div>

              {/* Previsualización en vivo de ambos pines */}
              <div className="bg-slate-50 border border-slate-200 rounded p-3">
                <span className="block text-[11px] font-semibold text-slate-600 mb-2">
                  Vista Previa en Mapa (Procedimiento vs. Hecho):
                </span>
                <div className="flex items-center justify-around py-1">
                  <div className="flex flex-col items-center gap-1">
                    <div
                      dangerouslySetInnerHTML={{
                        __html: buildMarkerHtml({
                          claseRegistro: 'PROCEDIMIENTO',
                          colorPin: tipColor,
                          icono: tipIcono,
                        }),
                      }}
                    />
                    <span className="text-[10px] font-semibold text-slate-600">Procedimiento</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <div
                      dangerouslySetInnerHTML={{
                        __html: buildMarkerHtml({
                          claseRegistro: 'HECHO_DENUNCIADO',
                          colorPin: tipColor,
                          icono: tipIcono,
                        }),
                      }}
                    />
                    <span className="text-[10px] font-semibold text-slate-600">Hecho Denunciado</span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold py-2 px-4 rounded shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Agregar Tipificación
              </button>
            </form>

            <div className="lg:col-span-8 bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-900 text-white uppercase text-[11px]">
                  <tr>
                    <th className="text-left px-3 py-2.5">Pin</th>
                    <th className="text-left px-3 py-2.5">Tipificación</th>
                    <th className="text-left px-3 py-2.5">Ícono / Color</th>
                    <th className="text-center px-3 py-2.5">Estado</th>
                    <th className="text-right px-3 py-2.5">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {catalogos.tipificaciones.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <div
                          className="scale-75 origin-left"
                          dangerouslySetInnerHTML={{
                            __html: buildMarkerHtml({
                              claseRegistro: 'PROCEDIMIENTO',
                              colorPin: t.color_pin,
                              icono: t.icono,
                            }),
                          }}
                        />
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-900">{t.nombre}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">
                        {t.icono} • {t.color_pin}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                            t.activo
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-300'
                          }`}
                        >
                          {t.activo ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.actualizarTipificacion(t.id, { activo: !t.activo });
                            onCatalogosActualizados();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-blue-700 px-2 py-1 rounded border border-slate-300 bg-white"
                        >
                          <Power className="w-3.5 h-3.5" />
                          {t.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================
            3. CATEGORÍAS DE SECUESTRO
        ================================================================ */}
        {tabActiva === 'CATEGORIAS' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleCrearCategoria}
              className="lg:col-span-4 bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3.5 h-fit"
            >
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-2">
                Nueva Categoría de Secuestro
              </h2>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Rubro General * (seleccione existente o escriba uno nuevo)
                </label>
                <input
                  type="text"
                  list="lista-rubros-existentes"
                  required
                  placeholder="Ej: FORESTAL o CAÑA DE AZUCAR"
                  value={catRubro}
                  onChange={(e) => setCatRubro(e.target.value)}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs uppercase focus:border-blue-600 focus:outline-none"
                />
                <datalist id="lista-rubros-existentes">
                  {rubrosExistentes.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subcategoría Específica *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: DURMIENTES DE QUEBRACHO"
                  value={catSubcategoria}
                  onChange={(e) => setCatSubcategoria(e.target.value)}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs uppercase focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Unidad de Medida por Defecto *
                </label>
                <select
                  value={catUnidadDef}
                  onChange={(e) => setCatUnidadDef(e.target.value)}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs bg-white"
                >
                  {catalogos.unidades.map((u) => (
                    <option key={u.codigo} value={u.codigo}>
                      {u.codigo} — {u.nombre} ({u.tipo_dato})
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-start gap-2 bg-slate-50 border border-slate-200 rounded p-2.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={catPermiteOrigen}
                  onChange={(e) => setCatPermiteOrigen(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-blue-700"
                />
                <span>
                  <strong className="text-slate-800 block">Distinguir Origen (Causa vs. Infracción)</strong>
                  <span className="text-slate-500 text-[11px]">
                    Permite desglosar en la planilla oficial si el secuestro provino de Causa Penal o Infracción.
                  </span>
                </span>
              </label>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold py-2 px-4 rounded shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Agregar Categoría
              </button>
            </form>

            <div className="lg:col-span-8 bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden flex flex-col">
              <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Catálogo Activo de Rubros y Subcategorías
                </span>
                <input
                  type="text"
                  placeholder="Filtrar rubro o subcategoría..."
                  value={filtroCat}
                  onChange={(e) => setFiltroCat(e.target.value)}
                  className="border border-slate-300 rounded px-2.5 py-1 text-xs w-60 bg-white"
                />
              </div>

              <div className="overflow-y-auto max-h-[60vh]">
                <table className="w-full text-xs">
                  <thead className="bg-slate-900 text-white uppercase text-[11px] sticky top-0">
                    <tr>
                      <th className="text-left px-3 py-2.5">Rubro</th>
                      <th className="text-left px-3 py-2.5">Subcategoría</th>
                      <th className="text-center px-3 py-2.5">Unid. Defecto</th>
                      <th className="text-center px-3 py-2.5">Origen</th>
                      <th className="text-right px-3 py-2.5">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {categoriasFiltradas.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-semibold text-slate-700">{c.rubro}</td>
                        <td className="px-3 py-2 font-bold text-slate-900">{c.subcategoria}</td>
                        <td className="px-3 py-2 text-center font-mono">{c.unidad_defecto || '—'}</td>
                        <td className="px-3 py-2 text-center text-[11px] text-slate-600">
                          {c.permite_origen ? 'Causa / Infracción' : 'General'}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.actualizarCategoriaSecuestro(c.id, { activo: !c.activo });
                              onCatalogosActualizados();
                            }}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                              c.activo
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-300'
                            }`}
                          >
                            {c.activo ? 'Activo' : 'Inactivo'}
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

        {/* ================================================================
            4. UNIDADES DE MEDIDA
        ================================================================ */}
        {tabActiva === 'UNIDADES' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleCrearUnidad}
              className="lg:col-span-4 bg-white border border-slate-300 rounded-lg p-4 shadow-sm space-y-3.5 h-fit"
            >
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-2">
                Nueva Unidad de Medida
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Código Corto * (sin espacios)
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: FARDO, DOCENA, BIN"
                  value={uniCodigo}
                  onChange={(e) => setUniCodigo(e.target.value.toUpperCase())}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs font-mono uppercase focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre Descriptivo *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Fardos prensados"
                  value={uniNombre}
                  onChange={(e) => setUniNombre(e.target.value)}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tipo Numérico *
                </label>
                <select
                  value={uniTipo}
                  onChange={(e) => setUniTipo(e.target.value as 'ENTERO' | 'DECIMAL')}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs bg-white"
                >
                  <option value="ENTERO">ENTERO (Cantidades exactas)</option>
                  <option value="DECIMAL">DECIMAL (Admite fracciones, ej. 12.5)</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold py-2 px-4 rounded shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Registrar Unidad
              </button>
            </form>

            <div className="lg:col-span-8 bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-900 text-white uppercase text-[11px]">
                  <tr>
                    <th className="text-left px-3 py-2.5">Código</th>
                    <th className="text-left px-3 py-2.5">Descripción</th>
                    <th className="text-left px-3 py-2.5">Tipo de Dato</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {catalogos.unidades.map((u) => (
                    <tr key={u.codigo} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono font-bold text-slate-900">{u.codigo}</td>
                      <td className="px-3 py-2.5 text-slate-800">{u.nombre}</td>
                      <td className="px-3 py-2.5">
                        <span className="inline-block px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-[11px]">
                          {u.tipo_dato}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
