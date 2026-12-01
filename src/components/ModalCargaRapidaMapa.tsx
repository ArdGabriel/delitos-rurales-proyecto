import React, { useState } from 'react';
import { X, MapPin, ShieldCheck, AlertTriangle, ArrowRight, Save } from 'lucide-react';
import {
  CatalogosPayload,
  ClaseRegistro,
  EstadoHecho,
  ProcedimientoDetalle,
  TipoProcedimiento,
} from '../types/domain';
import { api } from '../services/api';
import { getNowLocalInputValue } from '../utils/formatters';

interface Props {
  latitud: number;
  longitud: number;
  catalogos: CatalogosPayload;
  onClose: () => void;
  onSaved: (nuevo: ProcedimientoDetalle) => void;
  onIrFormularioCompleto: (borrador: {
    clase_registro: ClaseRegistro;
    fecha_hora: string;
    nro_expediente_acta: string;
    dependencia_id: number | '';
    tipo_procedimiento: TipoProcedimiento;
    tipificacion_id: number | '';
    es_evasion_tributaria: boolean;
    ley_aplicada: string;
    localidad_paraje: string;
    latitud: number;
    longitud: number;
    estado_hecho: EstadoHecho;
    observaciones: string;
    usuario_carga: string;
  }) => void;
}

export const ModalCargaRapidaMapa: React.FC<Props> = ({
  latitud,
  longitud,
  catalogos,
  onClose,
  onSaved,
  onIrFormularioCompleto,
}) => {
  const depActivas = catalogos.dependencias.filter((d) => d.activa);
  const tipActivas = catalogos.tipificaciones.filter((t) => t.activo);

  const [claseRegistro, setClaseRegistro] = useState<ClaseRegistro>('HECHO_DENUNCIADO');
  const [fechaHora, setFechaHora] = useState<string>(getNowLocalInputValue());
  const [nroExpediente, setNroExpediente] = useState<string>('');
  const [dependenciaId, setDependenciaId] = useState<number | ''>(depActivas[0]?.id || '');
  const [tipoProcedimiento, setTipoProcedimiento] = useState<TipoProcedimiento>('CAUSA');
  const [tipificacionId, setTipificacionId] = useState<number | ''>(tipActivas[0]?.id || '');
  const [localidadParaje, setLocalidadParaje] = useState<string>('');
  const [estadoHecho, setEstadoHecho] = useState<EstadoHecho>('ACTIVO');
  const [esLey26735, setEsLey26735] = useState<boolean>(false);
  const [leyAplicada, setLeyAplicada] = useState<string>('');
  const [observaciones, setObservaciones] = useState<string>('');
  const [usuarioCarga, setUsuarioCarga] = useState<string>('Operador Guardia DGDRyA');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const latFixed = Number(latitud.toFixed(6));
  const lngFixed = Number(longitud.toFixed(6));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGuardando(true);
    try {
      const creado = await api.crearProcedimiento({
        clase_registro: claseRegistro,
        fecha_hora: fechaHora,
        nro_expediente_acta: nroExpediente || null,
        dependencia_id: dependenciaId || null,
        tipo_procedimiento: tipoProcedimiento,
        tipificacion_id: tipificacionId || null,
        es_evasion_tributaria: esLey26735,
        ley_aplicada: leyAplicada || (esLey26735 ? 'Ley 26.735 - Régimen Penal Tributario' : null),
        localidad_paraje: localidadParaje || null,
        latitud: latFixed,
        longitud: lngFixed,
        estado_hecho: estadoHecho,
        observaciones: observaciones || null,
        usuario_carga: usuarioCarga || 'Operador DGDRyA',
      });
      onSaved(creado);
    } catch (err: any) {
      setError(err.message || 'Error al registrar el punto en el mapa.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4">
      <div className="bg-white rounded-lg shadow-2xl border border-slate-300 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Cabecera */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-blue-400 shrink-0" />
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Carga Georreferenciada Directa en Mapa
              </h2>
              <p className="text-xs text-slate-300 tabular-nums">
                Coordenadas seleccionadas: Lat <span className="font-mono text-white">{latFixed}</span> | Lng{' '}
                <span className="font-mono text-white">{lngFixed}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded transition-colors"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3.5 py-2.5 rounded">
              {error}
            </div>
          )}

          {/* Selector Clase de Registro */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
              Clase de Registro Operativo
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setClaseRegistro('HECHO_DENUNCIADO');
                  setEstadoHecho('ACTIVO');
                }}
                className={`flex items-center gap-3 p-3 rounded-md border text-left transition-all ${
                  claseRegistro === 'HECHO_DENUNCIADO'
                    ? 'border-red-600 bg-red-50/70 ring-1 ring-red-600'
                    : 'border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="w-9 h-9 rounded-full bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">Hecho Denunciado / Tipificado</div>
                  <div className="text-xs text-slate-600">Alerta en mapa delictivo (no altera planilla de secuestros)</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setClaseRegistro('PROCEDIMIENTO');
                  setEstadoHecho('ESCLARECIDO');
                }}
                className={`flex items-center gap-3 p-3 rounded-md border text-left transition-all ${
                  claseRegistro === 'PROCEDIMIENTO'
                    ? 'border-blue-700 bg-blue-50/70 ring-1 ring-blue-700'
                    : 'border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-800 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">Procedimiento Realizado</div>
                  <div className="text-xs text-slate-600">Operativo policial efectivo (suma a estadísticas)</div>
                </div>
              </button>
            </div>
          </div>

          {/* Grilla de datos principales */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fecha y Hora *</label>
              <input
                type="datetime-local"
                required
                value={fechaHora}
                onChange={(e) => setFechaHora(e.target.value)}
                className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">N° Expediente / Acta / Denuncia</label>
              <input
                type="text"
                placeholder="Ej: DEN-2015/26 o ACTA-790/26"
                value={nroExpediente}
                onChange={(e) => setNroExpediente(e.target.value)}
                className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipificación del Hecho / Operativo *</label>
              <select
                required
                value={tipificacionId}
                onChange={(e) => setTipificacionId(e.target.value ? Number(e.target.value) : '')}
                className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm bg-white focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                {tipActivas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Dependencia Interviniente *</label>
              <select
                required
                value={dependenciaId}
                onChange={(e) => setDependenciaId(e.target.value ? Number(e.target.value) : '')}
                className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm bg-white focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                {depActivas.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Encuadre *</label>
                <select
                  value={tipoProcedimiento}
                  onChange={(e) => setTipoProcedimiento(e.target.value as TipoProcedimiento)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm bg-white focus:border-blue-600 focus:outline-none"
                >
                  <option value="CAUSA">CAUSA</option>
                  <option value="INFRACCION">INFRACCIÓN</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Estado *</label>
                <select
                  value={estadoHecho}
                  onChange={(e) => setEstadoHecho(e.target.value as EstadoHecho)}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm bg-white focus:border-blue-600 focus:outline-none"
                >
                  <option value="ACTIVO">ACTIVO</option>
                  <option value="EN_INVESTIGACION">EN INVESTIGACIÓN</option>
                  <option value="ESCLARECIDO">ESCLARECIDO</option>
                  <option value="ARCHIVADO">ARCHIVADO</option>
                </select>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Localidad / Paraje / Ruta y Km *</label>
              <input
                type="text"
                required
                placeholder="Ej: Paraje Las Piedritas, RP 304 Km 38 - Burruyacú"
                value={localidadParaje}
                onChange={(e) => setLocalidadParaje(e.target.value)}
                className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded px-3 py-2">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={esLey26735}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setEsLey26735(checked);
                    if (checked && !leyAplicada) {
                      setLeyAplicada('Ley 26.735 - Régimen Penal Tributario');
                    }
                  }}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600 w-4 h-4"
                />
                Aplicar Ley 26.735 (Evasión Tributaria / Carga Irregular)
              </label>

              <input
                type="text"
                placeholder="Ley / Artículo aplicado (opcional)"
                value={leyAplicada}
                onChange={(e) => setLeyAplicada(e.target.value)}
                className="flex-1 min-w-[210px] rounded border border-slate-300 px-2.5 py-1 text-xs bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Síntesis / Observaciones</label>
              <textarea
                rows={2}
                placeholder="Breve reseña del hecho denunciado o procedimiento efectuado..."
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Botonera inferior */}
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                onIrFormularioCompleto({
                  clase_registro: claseRegistro,
                  fecha_hora: fechaHora,
                  nro_expediente_acta: nroExpediente,
                  dependencia_id: dependenciaId,
                  tipo_procedimiento: tipoProcedimiento,
                  tipificacion_id: tipificacionId,
                  es_evasion_tributaria: esLey26735,
                  ley_aplicada: leyAplicada,
                  localidad_paraje: localidadParaje,
                  latitud: latFixed,
                  longitud: lngFixed,
                  estado_hecho: estadoHecho,
                  observaciones,
                  usuario_carga: usuarioCarga,
                })
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-2 rounded transition-colors"
            >
              Cargar con Secuestros / Detenidos / Vehículos
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded shadow-sm disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {guardando ? 'Guardando...' : 'Guardar en Mapa'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
