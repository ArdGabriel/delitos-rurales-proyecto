import React from 'react';
import {
  X,
  Edit3,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  Users,
  Truck,
  Package,
  Home,
  Trash2,
} from 'lucide-react';
import { EstadoHecho, ProcedimientoDetalle } from '../types/domain';
import { ESTADO_BADGE_STYLES, formatFechaHoraAR, formatNumberAR } from '../utils/formatters';

interface Props {
  detalle: ProcedimientoDetalle;
  onClose: () => void;
  onEditar: (detalle: ProcedimientoDetalle) => void;
  onCambiarEstado: (id: number, nuevoEstado: EstadoHecho) => void;
  onEliminar?: (id: number) => void;
  onVerEnMapa?: (lat: number, lng: number, id: number) => void;
}

export const ModalDetalleProcedimiento: React.FC<Props> = ({
  detalle,
  onClose,
  onEditar,
  onCambiarEstado,
  onEliminar,
  onVerEnMapa,
}) => {
  const badge = ESTADO_BADGE_STYLES[detalle.estado_hecho];

  return (
    <div className="fixed inset-0 z-[1250] flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4">
      <div className="bg-white rounded-lg shadow-2xl border border-slate-300 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Encabezado */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              {detalle.clase_registro === 'PROCEDIMIENTO' ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider bg-blue-600 text-white px-2.5 py-0.5 rounded">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Procedimiento Policial
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider bg-red-600 text-white px-2.5 py-0.5 rounded">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Hecho Denunciado
                </span>
              )}
              <span className="text-xs font-semibold uppercase bg-slate-800 border border-slate-700 px-2 py-0.5 rounded">
                {detalle.tipo_procedimiento}
              </span>
              {detalle.es_evasion_tributaria && (
                <span className="text-xs font-semibold bg-purple-700 text-white px-2 py-0.5 rounded">
                  Ley 26.735
                </span>
              )}
              <span className="text-xs text-slate-300 font-mono">
                {detalle.nro_expediente_acta || `ID #${detalle.id}`}
              </span>
            </div>
            <h2 className="text-lg font-semibold leading-snug">
              {detalle.tipificacion_nombre || 'Sin tipificación asignada'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {formatFechaHoraAR(detalle.fecha_hora)} • {detalle.dependencia_nombre || 'Dependencia sin especificar'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded"
            title="Cerrar ficha"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido */}
        <div className="p-5 overflow-y-auto space-y-5 text-sm">
          {/* Datos generales y cambio rápido de estado */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-md p-3.5">
            <div>
              <span className="block text-xs text-slate-500 font-medium">Localidad / Paraje</span>
              <span className="font-medium text-slate-900">{detalle.localidad_paraje || '—'}</span>
            </div>
            <div>
              <span className="block text-xs text-slate-500 font-medium">Georreferencia</span>
              {detalle.latitud !== null && detalle.longitud !== null ? (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-800">
                    {detalle.latitud}, {detalle.longitud}
                  </span>
                  {onVerEnMapa && (
                    <button
                      type="button"
                      onClick={() => {
                        onVerEnMapa(detalle.latitud!, detalle.longitud!, detalle.id);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline font-medium"
                    >
                      <MapPin className="w-3.5 h-3.5" /> Ir al pin
                    </button>
                  )}
                </div>
              ) : (
                <span className="text-slate-400 text-xs">Sin coordenadas</span>
              )}
            </div>
            <div>
              <span className="block text-xs text-slate-500 font-medium mb-1">Estado Actual</span>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-semibold px-2 py-0.5 rounded border ${badge.classes}`}>
                  {badge.label}
                </span>
                <select
                  value={detalle.estado_hecho}
                  onChange={(e) => onCambiarEstado(detalle.id, e.target.value as EstadoHecho)}
                  className="text-xs border border-slate-300 rounded px-2 py-1 bg-white text-slate-800"
                >
                  <option value="ACTIVO">Cambiar a: Activo</option>
                  <option value="EN_INVESTIGACION">Cambiar a: En Investigación</option>
                  <option value="ESCLARECIDO">Cambiar a: Esclarecido</option>
                  <option value="ARCHIVADO">Cambiar a: Archivado</option>
                </select>
              </div>
            </div>
            {detalle.ley_aplicada && (
              <div className="md:col-span-2">
                <span className="block text-xs text-slate-500 font-medium">Normativa / Ley Aplicada</span>
                <span className="text-slate-800">{detalle.ley_aplicada}</span>
              </div>
            )}
            <div>
              <span className="block text-xs text-slate-500 font-medium">Operador de Carga</span>
              <span className="text-slate-800">{detalle.usuario_carga || '—'}</span>
            </div>
            {detalle.observaciones && (
              <div className="md:col-span-3 pt-2 border-t border-slate-200">
                <span className="block text-xs text-slate-500 font-medium mb-0.5">Observaciones / Reseña</span>
                <p className="text-slate-800 whitespace-pre-line">{detalle.observaciones}</p>
              </div>
            )}
          </div>

          {/* 1. Secuestros de Elementos */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 mb-2">
              <Package className="w-4 h-4 text-blue-700" />
              Secuestros de Elementos ({detalle.secuestros.length})
            </h3>
            {detalle.secuestros.length === 0 ? (
              <p className="text-xs text-slate-500 italic">Sin elementos secuestrados registrados.</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-3 py-2">Rubro / Subcategoría</th>
                      <th className="text-left px-3 py-2">Origen</th>
                      <th className="text-right px-3 py-2">Cantidad</th>
                      <th className="text-left px-3 py-2">Unidad</th>
                      <th className="text-right px-3 py-2">Valuación Est.</th>
                      <th className="text-left px-3 py-2">Detalle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {detalle.secuestros.map((s, idx) => (
                      <tr key={s.id || idx}>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          <span className="text-slate-500">{s.rubro} → </span>
                          {s.subcategoria}
                        </td>
                        <td className="px-3 py-2">{s.origen}</td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums">{formatNumberAR(s.cantidad)}</td>
                        <td className="px-3 py-2 font-mono">{s.unidad_codigo}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {s.valor_estimado_ars ? `$ ${formatNumberAR(s.valor_estimado_ars, 'ENTERO')}` : '—'}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{s.descripcion_detalle || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Grilla de Allanamientos, Personas, Vehículos y Animales */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Allanamientos */}
            <div className="border border-slate-200 rounded p-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 mb-2">
                <Home className="w-4 h-4 text-slate-600" />
                Allanamientos ({detalle.allanamientos.length})
              </h4>
              {detalle.allanamientos.length === 0 ? (
                <p className="text-xs text-slate-500 italic">Sin medidas de allanamiento.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {detalle.allanamientos.map((a, i) => (
                    <li key={a.id || i} className="bg-slate-50 p-2 rounded border border-slate-200">
                      <span
                        className={`inline-block font-bold px-1.5 py-0.5 rounded mr-2 ${
                          a.resultado === 'POSITIVO'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {a.resultado}
                      </span>
                      <span className="font-medium text-slate-900">{a.domicilio_zona || 'Sin domicilio'}</span>
                      {a.juzgado_interviniente && (
                        <div className="text-slate-600 mt-0.5">Juzgado: {a.juzgado_interviniente}</div>
                      )}
                      {a.observaciones && <div className="text-slate-500 mt-0.5">{a.observaciones}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Personas */}
            <div className="border border-slate-200 rounded p-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 mb-2">
                <Users className="w-4 h-4 text-slate-600" />
                Personas Involucradas ({detalle.personas.reduce((acc, p) => acc + p.cantidad, 0)})
              </h4>
              {detalle.personas.length === 0 ? (
                <p className="text-xs text-slate-500 italic">Sin personas registradas.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {detalle.personas.map((p, i) => (
                    <li key={p.id || i} className="bg-slate-50 p-2 rounded border border-slate-200">
                      <span className="font-bold text-slate-800">
                        [{p.situacion}] Cant: {p.cantidad}
                      </span>
                      {p.apellido_nombre && <span className="ml-2 text-slate-900">— {p.apellido_nombre}</span>}
                      {p.dni && <span className="ml-2 text-slate-600 font-mono">DNI {p.dni}</span>}
                      {p.observaciones && <div className="text-slate-500 mt-0.5">{p.observaciones}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Vehículos */}
            <div className="border border-slate-200 rounded p-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 mb-2">
                <Truck className="w-4 h-4 text-slate-600" />
                Vehículos ({detalle.vehiculos.reduce((acc, v) => acc + v.cantidad, 0)})
              </h4>
              {detalle.vehiculos.length === 0 ? (
                <p className="text-xs text-slate-500 italic">Sin vehículos secuestrados/depositados.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {detalle.vehiculos.map((v, i) => (
                    <li key={v.id || i} className="bg-slate-50 p-2 rounded border border-slate-200">
                      <span className="font-bold text-slate-900">
                        {v.cantidad}x {v.tipo_vehiculo}
                      </span>{' '}
                      <span className="text-blue-800 font-medium">({v.motivo})</span>
                      {(v.marca_modelo || v.dominio_patente) && (
                        <div className="text-slate-700 mt-0.5">
                          {v.marca_modelo || ''} {v.dominio_patente ? `• Dominio: ${v.dominio_patente}` : ''}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Animales */}
            <div className="border border-slate-200 rounded p-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Animales Secuestrados / Rescatados ({detalle.animales.reduce((acc, a) => acc + a.cantidad, 0)})
              </h4>
              {detalle.animales.length === 0 ? (
                <p className="text-xs text-slate-500 italic">Sin animales registrados.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {detalle.animales.map((an, i) => (
                    <li key={an.id || i} className="bg-slate-50 p-2 rounded border border-slate-200">
                      <span className="font-bold text-slate-900">
                        {an.cantidad}x {an.especie}
                      </span>{' '}
                      <span className="text-emerald-800 font-semibold">[{an.accion}]</span>
                      {an.origen && <span className="text-slate-500 ml-1">({an.origen})</span>}
                      {an.detalle_especie && <div className="text-slate-600 mt-0.5">{an.detalle_especie}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Pie */}
        <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 flex items-center justify-between">
          {onEliminar ? (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('¿Confirma eliminar definitivamente este registro operativo y sus anexos?')) {
                  onEliminar(detalle.id);
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 hover:text-red-900 px-2.5 py-1.5 rounded hover:bg-red-50"
            >
              <Trash2 className="w-4 h-4" />
              Eliminar Registro
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => onEditar(detalle)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded shadow-sm"
            >
              <Edit3 className="w-4 h-4" />
              Editar en Formulario Completo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
