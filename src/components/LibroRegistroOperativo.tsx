import React, { useEffect, useState } from 'react';
import {
  Search,
  Eye,
  Edit3,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  PlusCircle,
  RotateCcw,
} from 'lucide-react';
import { CatalogosPayload, ProcedimientoResumen } from '../types/domain';
import { api } from '../services/api';
import { ESTADO_BADGE_STYLES, formatFechaHoraAR } from '../utils/formatters';

interface Props {
  catalogos: CatalogosPayload;
  refreshTrigger: number;
  onAbrirDetalle: (id: number) => void;
  onEditarRegistro: (id: number) => void;
  onVerEnMapa: (lat: number, lng: number, id: number) => void;
  onIrNuevoProcedimiento: () => void;
}

export const LibroRegistroOperativo: React.FC<Props> = ({
  catalogos,
  refreshTrigger,
  onAbrirDetalle,
  onEditarRegistro,
  onVerEnMapa,
  onIrNuevoProcedimiento,
}) => {
  const [busqueda, setBusqueda] = useState('');
  const [claseFiltro, setClaseFiltro] = useState('');
  const [dependenciaId, setDependenciaId] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('');
  const [registros, setRegistros] = useState<ProcedimientoResumen[]>([]);
  const [cargando, setCargando] = useState(false);

  const cargarListado = async () => {
    setCargando(true);
    try {
      const data = await api.listarProcedimientos({
        q: busqueda || undefined,
        clase_registro: claseFiltro || undefined,
        dependencia_id: dependenciaId || undefined,
        estado_hecho: estadoFiltro || undefined,
      });
      setRegistros(data);
    } catch (err) {
      console.error(err);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(cargarListado, 180);
    return () => clearTimeout(t);
  }, [busqueda, claseFiltro, dependenciaId, estadoFiltro, refreshTrigger]);

  return (
    <div className="h-full overflow-y-auto bg-slate-100 p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Cabecera */}
        <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Libro Digital de Registro Operativo y Denuncias Rurales
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Consulta rápida de expedientes, actas, ubicación geográfica y estado procesal.
            </p>
          </div>
          <button
            type="button"
            onClick={onIrNuevoProcedimiento}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded shadow-sm"
          >
            <PlusCircle className="w-4 h-4" />
            Cargar Nuevo Procedimiento
          </button>
        </div>

        {/* Barra de búsqueda y filtros */}
        <div className="bg-white border border-slate-300 rounded-lg p-3.5 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Buscar por N° Acta / Paraje / Ley / Operador
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                placeholder="Ej: ACTA-412, Burruyacú, Ley 26.735..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Clase</label>
            <select
              value={claseFiltro}
              onChange={(e) => setClaseFiltro(e.target.value)}
              className="w-full py-1.5 px-2.5 text-xs border border-slate-300 rounded bg-white"
            >
              <option value="">Todos</option>
              <option value="PROCEDIMIENTO">Procedimientos</option>
              <option value="HECHO_DENUNCIADO">Hechos Denunciados</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Dependencia</label>
            <select
              value={dependenciaId}
              onChange={(e) => setDependenciaId(e.target.value)}
              className="w-full py-1.5 px-2.5 text-xs border border-slate-300 rounded bg-white"
            >
              <option value="">Todas las Dependencias</option>
              {catalogos.dependencias.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Estado</label>
            <select
              value={estadoFiltro}
              onChange={(e) => setEstadoFiltro(e.target.value)}
              className="w-full py-1.5 px-2.5 text-xs border border-slate-300 rounded bg-white"
            >
              <option value="">Todos los estados</option>
              <option value="ACTIVO">Activo</option>
              <option value="EN_INVESTIGACION">En Investigación</option>
              <option value="ESCLARECIDO">Esclarecido</option>
              <option value="ARCHIVADO">Archivado</option>
            </select>
          </div>

          <div className="lg:col-span-1 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setBusqueda('');
                setClaseFiltro('');
                setDependenciaId('');
                setEstadoFiltro('');
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-blue-700 py-1.5 px-2"
              title="Restablecer búsqueda"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabla */}
        <div className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-900 text-slate-100 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="text-left px-3 py-2.5">Fecha / Hora</th>
                  <th className="text-left px-3 py-2.5">Clase / Encuadre</th>
                  <th className="text-left px-3 py-2.5">Expte / Acta</th>
                  <th className="text-left px-3 py-2.5">Tipificación y Lugar</th>
                  <th className="text-left px-3 py-2.5">Dependencia</th>
                  <th className="text-center px-3 py-2.5">Anexos</th>
                  <th className="text-left px-3 py-2.5">Estado</th>
                  <th className="text-right px-3 py-2.5">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {cargando ? (
                  <tr>
                    <td colSpan={8} className="text-center py-8 text-slate-500">
                      Consultando registros...
                    </td>
                  </tr>
                ) : registros.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-8 text-slate-500">
                      No se encontraron registros con los criterios aplicados.
                    </td>
                  </tr>
                ) : (
                  registros.map((r) => {
                    const est = ESTADO_BADGE_STYLES[r.estado_hecho];
                    return (
                      <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-3 py-2.5 whitespace-nowrap font-medium text-slate-800 tabular-nums">
                          {formatFechaHoraAR(r.fecha_hora)}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {r.clase_registro === 'PROCEDIMIENTO' ? (
                              <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded font-semibold">
                                <ShieldCheck className="w-3 h-3" /> Proc.
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded font-semibold">
                                <AlertTriangle className="w-3 h-3" /> Hecho
                              </span>
                            )}
                            <span className="text-[11px] text-slate-500 font-semibold">
                              {r.tipo_procedimiento}
                            </span>
                            {r.es_evasion_tributaria && (
                              <span className="bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded font-bold text-[10px]">
                                26.735
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                          {r.nro_expediente_acta || `#${r.id}`}
                        </td>
                        <td className="px-3 py-2.5 max-w-xs">
                          <div className="font-semibold text-slate-900 truncate">
                            {r.tipificacion_nombre || '—'}
                          </div>
                          <div className="text-slate-500 truncate">{r.localidad_paraje || '—'}</div>
                        </td>
                        <td className="px-3 py-2.5 max-w-[210px] truncate text-slate-700">
                          {r.dependencia_nombre || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 text-[11px] text-slate-600 tabular-nums">
                            <span title="Ítems secuestrados" className="bg-slate-100 px-1.5 py-0.5 rounded">
                              Sec: {r.total_secuestros || 0}
                            </span>
                            <span title="Personas" className="bg-slate-100 px-1.5 py-0.5 rounded">
                              Per: {r.total_personas || 0}
                            </span>
                            <span title="Vehículos" className="bg-slate-100 px-1.5 py-0.5 rounded">
                              Veh: {r.total_vehiculos || 0}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border font-semibold text-[11px] ${est.classes}`}
                          >
                            {est.label}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {r.latitud !== null && r.longitud !== null && (
                              <button
                                type="button"
                                onClick={() => onVerEnMapa(r.latitud!, r.longitud!, r.id)}
                                className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded"
                                title="Ubicar en el Mapa"
                              >
                                <MapPin className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAbrirDetalle(r.id)}
                              className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded"
                              title="Ver Ficha Completa"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditarRegistro(r.id)}
                              className="p-1.5 text-slate-600 hover:text-amber-700 hover:bg-amber-50 rounded"
                              title="Editar Registro"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
