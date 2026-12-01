import React, { useEffect, useMemo, useState } from 'react';
import {
  Save,
  Plus,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  MapPin,
  Home,
  Users,
  Truck,
  Package,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import {
  AccionAnimal,
  Allanamiento,
  AnimalInvolucrado,
  CatalogosPayload,
  ClaseRegistro,
  EspecieAnimal,
  EstadoHecho,
  MotivoVehiculo,
  OrigenAnimal,
  OrigenSecuestro,
  PersonaInvolucrada,
  ProcedimientoDetalle,
  ResultadoAllanamiento,
  SecuestroElemento,
  SituacionPersona,
  TipoProcedimiento,
  TipoVehiculo,
  VehiculoSecuestrado,
} from '../types/domain';
import { api } from '../services/api';
import { getNowLocalInputValue, toInputDatetimeLocal } from '../utils/formatters';
import { SelectorMapaUbicacion } from './SelectorMapaUbicacion';

interface SecuestroFormRow extends SecuestroElemento {
  rubro_ui: string;
}

interface Props {
  catalogos: CatalogosPayload;
  registroEditar: ProcedimientoDetalle | null;
  borradorMapa: {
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
  } | null;
  onGuardadoExitoso: (guardado: ProcedimientoDetalle) => void;
  onCancelarEdicion: () => void;
}

export const FormularioProcedimiento: React.FC<Props> = ({
  catalogos,
  registroEditar,
  borradorMapa,
  onGuardadoExitoso,
  onCancelarEdicion,
}) => {
  const depActivas = useMemo(
    () => catalogos.dependencias.filter((d) => d.activa || d.id === registroEditar?.dependencia_id),
    [catalogos.dependencias, registroEditar]
  );

  const tipActivas = useMemo(
    () => catalogos.tipificaciones.filter((t) => t.activo || t.id === registroEditar?.tipificacion_id),
    [catalogos.tipificaciones, registroEditar]
  );

  const categoriasActivas = useMemo(
    () => catalogos.categoriasSecuestro.filter((c) => c.activo),
    [catalogos.categoriasSecuestro]
  );

  const rubrosUnicos = useMemo(() => {
    const s = new Set<string>();
    for (const c of catalogos.categoriasSecuestro) {
      if (c.activo) s.add(c.rubro);
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'es'));
  }, [catalogos.categoriasSecuestro]);

  // Estado cabecera
  const [claseRegistro, setClaseRegistro] = useState<ClaseRegistro>('PROCEDIMIENTO');
  const [fechaHora, setFechaHora] = useState<string>(getNowLocalInputValue());
  const [nroExpediente, setNroExpediente] = useState<string>('');
  const [dependenciaId, setDependenciaId] = useState<number | ''>(depActivas[0]?.id || '');
  const [tipoProcedimiento, setTipoProcedimiento] = useState<TipoProcedimiento>('CAUSA');
  const [tipificacionId, setTipificacionId] = useState<number | ''>(tipActivas[0]?.id || '');
  const [localidadParaje, setLocalidadParaje] = useState<string>('');
  const [latitud, setLatitud] = useState<string>('');
  const [longitud, setLongitud] = useState<string>('');
  const [mostrarMapaSelector, setMostrarMapaSelector] = useState<boolean>(true);
  const [esLey26735, setEsLey26735] = useState<boolean>(false);
  const [leyAplicada, setLeyAplicada] = useState<string>('');
  const [estadoHecho, setEstadoHecho] = useState<EstadoHecho>('ACTIVO');
  const [usuarioCarga, setUsuarioCarga] = useState<string>('Operador DGDRyA');
  const [observaciones, setObservaciones] = useState<string>('');

  // Bloques dinámicos
  const [allanamientos, setAllanamientos] = useState<Allanamiento[]>([]);
  const [personas, setPersonas] = useState<PersonaInvolucrada[]>([]);
  const [vehiculos, setVehiculos] = useState<VehiculoSecuestrado[]>([]);
  const [animales, setAnimales] = useState<AnimalInvolucrado[]>([]);
  const [secuestros, setSecuestros] = useState<SecuestroFormRow[]>([]);

  const [guardando, setGuardando] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exitoMsg, setExitoMsg] = useState<string | null>(null);

  const resetearFormularioNuevo = () => {
    setClaseRegistro('PROCEDIMIENTO');
    setFechaHora(getNowLocalInputValue());
    setNroExpediente('');
    setDependenciaId(depActivas[0]?.id || '');
    setTipoProcedimiento('CAUSA');
    setTipificacionId(tipActivas[0]?.id || '');
    setLocalidadParaje('');
    setLatitud('');
    setLongitud('');
    setEsLey26735(false);
    setLeyAplicada('');
    setEstadoHecho('ACTIVO');
    setUsuarioCarga('Operador DGDRyA');
    setObservaciones('');
    setAllanamientos([]);
    setPersonas([]);
    setVehiculos([]);
    setAnimales([]);
    setSecuestros([]);
    setErrorMsg(null);
  };

  // Poblar datos si viene de edición o borrador de mapa
  useEffect(() => {
    setErrorMsg(null);
    setExitoMsg(null);

    if (registroEditar) {
      setClaseRegistro(registroEditar.clase_registro);
      setFechaHora(toInputDatetimeLocal(registroEditar.fecha_hora));
      setNroExpediente(registroEditar.nro_expediente_acta || '');
      setDependenciaId(registroEditar.dependencia_id || '');
      setTipoProcedimiento(registroEditar.tipo_procedimiento);
      setTipificacionId(registroEditar.tipificacion_id || '');
      setLocalidadParaje(registroEditar.localidad_paraje || '');
      setLatitud(registroEditar.latitud !== null ? String(registroEditar.latitud) : '');
      setLongitud(registroEditar.longitud !== null ? String(registroEditar.longitud) : '');
      setEsLey26735(Boolean(registroEditar.es_evasion_tributaria));
      setLeyAplicada(registroEditar.ley_aplicada || '');
      setEstadoHecho(registroEditar.estado_hecho);
      setUsuarioCarga(registroEditar.usuario_carga || 'Operador DGDRyA');
      setObservaciones(registroEditar.observaciones || '');

      setAllanamientos(
        registroEditar.allanamientos.map((a) => ({
          resultado: a.resultado,
          domicilio_zona: a.domicilio_zona || '',
          latitud: a.latitud,
          longitud: a.longitud,
          juzgado_interviniente: a.juzgado_interviniente || '',
          observaciones: a.observaciones || '',
        }))
      );

      setPersonas(
        registroEditar.personas.map((p) => ({
          situacion: p.situacion,
          cantidad: p.cantidad,
          apellido_nombre: p.apellido_nombre || '',
          dni: p.dni || '',
          edad: p.edad,
          observaciones: p.observaciones || '',
        }))
      );

      setVehiculos(
        registroEditar.vehiculos.map((v) => ({
          tipo_vehiculo: v.tipo_vehiculo,
          motivo: v.motivo,
          cantidad: v.cantidad,
          marca_modelo: v.marca_modelo || '',
          dominio_patente: v.dominio_patente || '',
          observaciones: v.observaciones || '',
        }))
      );

      setAnimales(
        registroEditar.animales.map((an) => ({
          accion: an.accion,
          origen: an.origen,
          especie: an.especie,
          cantidad: an.cantidad,
          detalle_especie: an.detalle_especie || '',
        }))
      );

      setSecuestros(
        registroEditar.secuestros.map((s) => {
          const cat = catalogos.categoriasSecuestro.find((c) => c.id === s.categoria_id);
          return {
            categoria_id: s.categoria_id,
            rubro_ui: s.rubro || cat?.rubro || rubrosUnicos[0] || '',
            origen: s.origen,
            cantidad: s.cantidad,
            unidad_codigo: s.unidad_codigo,
            valor_estimado_ars: s.valor_estimado_ars,
            descripcion_detalle: s.descripcion_detalle || '',
          };
        })
      );
      return;
    }

    if (borradorMapa) {
      setClaseRegistro(borradorMapa.clase_registro);
      setFechaHora(borradorMapa.fecha_hora);
      setNroExpediente(borradorMapa.nro_expediente_acta);
      setDependenciaId(borradorMapa.dependencia_id);
      setTipoProcedimiento(borradorMapa.tipo_procedimiento);
      setTipificacionId(borradorMapa.tipificacion_id);
      setEsLey26735(borradorMapa.es_evasion_tributaria);
      setLeyAplicada(borradorMapa.ley_aplicada);
      setLocalidadParaje(borradorMapa.localidad_paraje);
      setLatitud(String(borradorMapa.latitud));
      setLongitud(String(borradorMapa.longitud));
      setEstadoHecho(borradorMapa.estado_hecho);
      setObservaciones(borradorMapa.observaciones);
      setUsuarioCarga(borradorMapa.usuario_carga);
      setAllanamientos([]);
      setPersonas([]);
      setVehiculos([]);
      setAnimales([]);
      setSecuestros([]);
      return;
    }
  }, [registroEditar, borradorMapa]);

  // Handlers bloques dinámicos
  const agregarAllanamiento = () => {
    setAllanamientos((prev) => [
      ...prev,
      {
        resultado: 'POSITIVO',
        domicilio_zona: localidadParaje || '',
        latitud: latitud ? Number(latitud) : null,
        longitud: longitud ? Number(longitud) : null,
        juzgado_interviniente: '',
        observaciones: '',
      },
    ]);
  };

  const agregarPersona = () => {
    setPersonas((prev) => [
      ...prev,
      {
        situacion: tipoProcedimiento === 'CAUSA' ? 'PROCESAL' : 'CONTRAVENCIONAL',
        cantidad: 1,
        apellido_nombre: '',
        dni: '',
        edad: null,
        observaciones: '',
      },
    ]);
  };

  const agregarVehiculo = () => {
    setVehiculos((prev) => [
      ...prev,
      {
        tipo_vehiculo: 'CAMIONETA',
        motivo: tipoProcedimiento === 'CAUSA' ? 'PROCESAL' : 'INFRACCION',
        cantidad: 1,
        marca_modelo: '',
        dominio_patente: '',
        observaciones: '',
      },
    ]);
  };

  const agregarAnimal = () => {
    setAnimales((prev) => [
      ...prev,
      {
        accion: 'SECUESTRADO',
        origen: tipoProcedimiento === 'CAUSA' ? 'PROCESAL' : 'INFRACCION',
        especie: 'VACUNO',
        cantidad: 1,
        detalle_especie: '',
      },
    ]);
  };

  const agregarSecuestro = () => {
    const rubroInicial = esLey26735
      ? 'EVASION TRIBUTARIA (LEY 26735)'
      : rubrosUnicos[0] || 'CARNE SECUESTRADA';
    const primeraCat =
      categoriasActivas.find((c) => c.rubro === rubroInicial) || categoriasActivas[0];

    if (!primeraCat) return;

    const origenInicial: OrigenSecuestro = primeraCat.permite_origen
      ? tipoProcedimiento === 'CAUSA'
        ? 'PROCESAL_CAUSA'
        : 'INFRACCION'
      : 'NO_APLICA';

    setSecuestros((prev) => [
      ...prev,
      {
        rubro_ui: primeraCat.rubro,
        categoria_id: primeraCat.id,
        origen: origenInicial,
        cantidad: 1,
        unidad_codigo: primeraCat.unidad_defecto || 'UNID',
        valor_estimado_ars: null,
        descripcion_detalle: '',
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setExitoMsg(null);
    setGuardando(true);

    try {
      const payload = {
        clase_registro: claseRegistro,
        fecha_hora: fechaHora,
        nro_expediente_acta: nroExpediente || null,
        dependencia_id: dependenciaId || null,
        tipo_procedimiento: tipoProcedimiento,
        tipificacion_id: tipificacionId || null,
        es_evasion_tributaria: esLey26735,
        ley_aplicada: leyAplicada || (esLey26735 ? 'Ley 26.735 - Régimen Penal Tributario' : null),
        localidad_paraje: localidadParaje || null,
        latitud: latitud !== '' ? Number(latitud) : null,
        longitud: longitud !== '' ? Number(longitud) : null,
        estado_hecho: estadoHecho,
        observaciones: observaciones || null,
        usuario_carga: usuarioCarga || 'Operador DGDRyA',
        allanamientos,
        personas,
        vehiculos,
        animales,
        secuestros: secuestros.map((s) => ({
          categoria_id: s.categoria_id,
          origen: s.origen,
          cantidad: Number(s.cantidad),
          unidad_codigo: s.unidad_codigo,
          valor_estimado_ars: s.valor_estimado_ars,
          descripcion_detalle: s.descripcion_detalle,
        })),
      };

      let resultado: ProcedimientoDetalle;
      if (registroEditar) {
        resultado = await api.actualizarProcedimiento(registroEditar.id, payload);
        setExitoMsg(`Registro #${resultado.id} actualizado correctamente.`);
      } else {
        resultado = await api.crearProcedimiento(payload);
        setExitoMsg(
          `Registro #${resultado.id} (${resultado.clase_registro === 'PROCEDIMIENTO' ? 'Procedimiento' : 'Hecho Denunciado'}) guardado con éxito.`
        );
        resetearFormularioNuevo();
      }
      onGuardadoExitoso(resultado);
    } catch (err: any) {
      setErrorMsg(err.message || 'No se pudo guardar el procedimiento.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-100 p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Encabezado de pantalla */}
        <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900">
                {registroEditar
                  ? `Edición de Registro Operativo #${registroEditar.id}`
                  : 'Carga Completa de Procedimiento / Hecho Georreferenciado'}
              </h1>
              {registroEditar && (
                <span className="text-xs font-mono bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded font-semibold">
                  MODO EDICIÓN
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Registre cabecera, ubicación exacta en mapa y los anexos operativos (allanamientos, personas, vehículos, animales y elementos secuestrados).
            </p>
          </div>

          <div className="flex items-center gap-2">
            {(registroEditar || borradorMapa) && (
              <button
                type="button"
                onClick={() => {
                  resetearFormularioNuevo();
                  onCancelarEdicion();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Cancelar y Limpiar
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="bg-red-50 border border-red-300 text-red-800 px-4 py-3 rounded-md text-sm font-medium">
            {errorMsg}
          </div>
        )}

        {exitoMsg && (
          <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-md text-sm font-medium flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>{exitoMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* ================================================================
              SECCIÓN 1: CABECERA Y GEORREFERENCIACIÓN
          ================================================================ */}
          <section className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider">
                1. Datos de Cabecera y Ubicación Geográfica
              </h2>
              <span className="text-[11px] text-slate-300">Campos con (*) son obligatorios</span>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {/* Selector de Clase de Registro */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setClaseRegistro('PROCEDIMIENTO')}
                  className={`flex items-center gap-3 p-3 rounded-md border text-left transition-all ${
                    claseRegistro === 'PROCEDIMIENTO'
                      ? 'border-blue-700 bg-blue-50/80 ring-1 ring-blue-700'
                      : 'border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="w-9 h-9 rounded-full bg-blue-700 text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900">PROCEDIMIENTO REALIZADO</div>
                    <div className="text-xs text-slate-600">
                      Operativo policial efectuado — computa en la Matriz Estadística Mensual
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setClaseRegistro('HECHO_DENUNCIADO')}
                  className={`flex items-center gap-3 p-3 rounded-md border text-left transition-all ${
                    claseRegistro === 'HECHO_DENUNCIADO'
                      ? 'border-red-600 bg-red-50/80 ring-1 ring-red-600'
                      : 'border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="w-9 h-9 rounded-full bg-red-600 text-white flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900">HECHO DENUNCIADO / TIPIFICADO</div>
                    <div className="text-xs text-slate-600">
                      Denuncia / ilícito reportado para mapa del delito y zonas calientes
                    </div>
                  </div>
                </button>
              </div>

              {/* Grilla de campos cabecera */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha y Hora *</label>
                  <input
                    type="datetime-local"
                    required
                    value={fechaHora}
                    onChange={(e) => setFechaHora(e.target.value)}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    N° Expediente / Acta / Sumario
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: SUM-790/26-BUR"
                    value={nroExpediente}
                    onChange={(e) => setNroExpediente(e.target.value)}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Dependencia Policial Interviniente *
                  </label>
                  <select
                    required
                    value={dependenciaId}
                    onChange={(e) => setDependenciaId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Seleccione dependencia...</option>
                    {depActivas.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipo (Causa / Infracción) *
                  </label>
                  <select
                    value={tipoProcedimiento}
                    onChange={(e) => setTipoProcedimiento(e.target.value as TipoProcedimiento)}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="CAUSA">CAUSA JUDICIAL / PENAL</option>
                    <option value="INFRACCION">INFRACCIÓN (LEY ESPECIAL)</option>
                  </select>
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipificación del Hecho / Operativo *
                  </label>
                  <select
                    required
                    value={tipificacionId}
                    onChange={(e) => setTipificacionId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Seleccione tipificación...</option>
                    {tipActivas.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Estado del Registro *</label>
                  <select
                    value={estadoHecho}
                    onChange={(e) => setEstadoHecho(e.target.value as EstadoHecho)}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="ACTIVO">ACTIVO</option>
                    <option value="EN_INVESTIGACION">EN INVESTIGACIÓN</option>
                    <option value="ESCLARECIDO">ESCLARECIDO</option>
                    <option value="ARCHIVADO">ARCHIVADO</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Localidad / Paraje / Ruta y Km *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: RP N° 304 Km 48 - Paraje El Naranjito, Burruyacú"
                    value={localidadParaje}
                    onChange={(e) => setLocalidadParaje(e.target.value)}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ley / Normativa Aplicada
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Art. 167 ter C.P. / Ley 6.292"
                    value={leyAplicada}
                    onChange={(e) => setLeyAplicada(e.target.value)}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Oficial / Usuario de Carga
                  </label>
                  <input
                    type="text"
                    value={usuarioCarga}
                    onChange={(e) => setUsuarioCarga(e.target.value)}
                    className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Checkbox Ley 26.735 */}
              <div className="bg-purple-50/70 border border-purple-200 rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-purple-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={esLey26735}
                    onChange={(e) => {
                      const c = e.target.checked;
                      setEsLey26735(c);
                      if (c && !leyAplicada) {
                        setLeyAplicada('Ley 26.735 - Régimen Penal Tributario');
                      }
                    }}
                    className="w-4 h-4 rounded border-purple-400 text-purple-700 focus:ring-purple-600"
                  />
                  <span>Infracción / Operativo Ley N° 26.735 (Evasión Tributaria - Carga Irregular)</span>
                </label>
                <span className="text-xs text-purple-800">
                  Marcar cuando intervenga DGR / AFIP-ARCA por transporte de carga sin respaldo documental
                </span>
              </div>

              {/* Coordenadas + Selector en mapa */}
              <div className="border-t border-slate-200 pt-4 space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="w-44">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Latitud (Decimal)</label>
                    <input
                      type="number"
                      step="0.000001"
                      placeholder="-26.824100"
                      value={latitud}
                      onChange={(e) => setLatitud(e.target.value)}
                      className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="w-44">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Longitud (Decimal)</label>
                    <input
                      type="number"
                      step="0.000001"
                      placeholder="-65.222600"
                      value={longitud}
                      onChange={(e) => setLongitud(e.target.value)}
                      className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setMostrarMapaSelector((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded h-[34px]"
                  >
                    <MapPin className="w-4 h-4" />
                    {mostrarMapaSelector ? 'Ocultar Selector de Mapa' : 'Seleccionar Ubicación en el Mapa'}
                  </button>
                </div>

                {mostrarMapaSelector && (
                  <SelectorMapaUbicacion
                    latitud={latitud}
                    longitud={longitud}
                    onChange={(lat, lng) => {
                      setLatitud(lat);
                      setLongitud(lng);
                    }}
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Relato Sintético / Observaciones Operativas
                </label>
                <textarea
                  rows={2}
                  placeholder="Detalle de las actuaciones realizadas, fiscalía o juzgado interviniente, circunstancias del hallazgo..."
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* ================================================================
              SECCIÓN 2: SECUESTROS DE ELEMENTOS (Rubro -> Subcategoría -> Cantidad -> Unidad -> Origen -> Detalle)
          ================================================================ */}
          <section className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-slate-800 text-white px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-blue-300" />
                <h2 className="text-xs font-bold uppercase tracking-wider">
                  2. Secuestros de Elementos, Carne, Armas, Forestal, Áridos, Agroquímicos ({secuestros.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={agregarSecuestro}
                className="inline-flex items-center gap-1 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3 py-1 rounded"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar Elemento Secuestrado
              </button>
            </div>

            <div className="p-4">
              {secuestros.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-2">
                  No se agregaron elementos secuestrados. Presione &laquo;Agregar Elemento Secuestrado&raquo; para cargar ítems por rubro y unidad de medida.
                </p>
              ) : (
                <div className="space-y-3">
                  {secuestros.map((item, idx) => {
                    const subcatsDelRubro = catalogos.categoriasSecuestro.filter(
                      (c) => (c.activo || c.id === item.categoria_id) && c.rubro === item.rubro_ui
                    );
                    const catActual = catalogos.categoriasSecuestro.find(
                      (c) => c.id === item.categoria_id
                    );
                    const unidadActual = catalogos.unidades.find(
                      (u) => u.codigo === item.unidad_codigo
                    );
                    const esEntero = unidadActual?.tipo_dato === 'ENTERO';

                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-slate-50 border border-slate-200 rounded-md p-3 items-end"
                      >
                        {/* Rubro */}
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Rubro
                          </label>
                          <select
                            value={item.rubro_ui}
                            onChange={(e) => {
                              const nuevoRubro = e.target.value;
                              const primeraSub = catalogos.categoriasSecuestro.find(
                                (c) => c.activo && c.rubro === nuevoRubro
                              );
                              setSecuestros((prev) =>
                                prev.map((row, i) => {
                                  if (i !== idx || !primeraSub) return row;
                                  return {
                                    ...row,
                                    rubro_ui: nuevoRubro,
                                    categoria_id: primeraSub.id,
                                    unidad_codigo: primeraSub.unidad_defecto || 'UNID',
                                    origen: primeraSub.permite_origen
                                      ? tipoProcedimiento === 'CAUSA'
                                        ? 'PROCESAL_CAUSA'
                                        : 'INFRACCION'
                                      : 'NO_APLICA',
                                  };
                                })
                              );
                            }}
                            className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs bg-white"
                          >
                            {rubrosUnicos.map((rub) => (
                              <option key={rub} value={rub}>
                                {rub}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Subcategoría */}
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Subcategoría
                          </label>
                          <select
                            value={item.categoria_id}
                            onChange={(e) => {
                              const nuevoCatId = Number(e.target.value);
                              const catSel = catalogos.categoriasSecuestro.find(
                                (c) => c.id === nuevoCatId
                              );
                              setSecuestros((prev) =>
                                prev.map((row, i) => {
                                  if (i !== idx || !catSel) return row;
                                  return {
                                    ...row,
                                    categoria_id: nuevoCatId,
                                    unidad_codigo: catSel.unidad_defecto || row.unidad_codigo,
                                    origen: catSel.permite_origen
                                      ? row.origen === 'NO_APLICA'
                                        ? tipoProcedimiento === 'CAUSA'
                                          ? 'PROCESAL_CAUSA'
                                          : 'INFRACCION'
                                        : row.origen
                                      : 'NO_APLICA',
                                  };
                                })
                              );
                            }}
                            className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs bg-white"
                          >
                            {subcatsDelRubro.map((sc) => (
                              <option key={sc.id} value={sc.id}>
                                {sc.subcategoria}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Cantidad */}
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Cantidad ({esEntero ? 'Entero' : 'Decimal'}) *
                          </label>
                          <input
                            type="number"
                            min="0"
                            step={esEntero ? '1' : '0.01'}
                            required
                            value={item.cantidad}
                            onChange={(e) => {
                              const val = e.target.value === '' ? 0 : Number(e.target.value);
                              setSecuestros((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, cantidad: val } : row))
                              );
                            }}
                            className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-bold tabular-nums bg-white"
                          />
                        </div>

                        {/* Unidad de Medida */}
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Unidad de Medida
                          </label>
                          <select
                            value={item.unidad_codigo}
                            onChange={(e) => {
                              const cod = e.target.value;
                              setSecuestros((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, unidad_codigo: cod } : row
                                )
                              );
                            }}
                            className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs bg-white font-medium"
                          >
                            {catalogos.unidades.map((u) => (
                              <option key={u.codigo} value={u.codigo}>
                                {u.codigo} - {u.nombre}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Origen */}
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Origen Legal
                          </label>
                          <select
                            value={item.origen}
                            disabled={!catActual?.permite_origen}
                            onChange={(e) => {
                              const orig = e.target.value as OrigenSecuestro;
                              setSecuestros((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, origen: orig } : row))
                              );
                            }}
                            className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs bg-white disabled:bg-slate-200 disabled:text-slate-500"
                          >
                            {catActual?.permite_origen ? (
                              <>
                                <option value="PROCESAL_CAUSA">Causa / Procesal</option>
                                <option value="INFRACCION">Infracción</option>
                              </>
                            ) : (
                              <option value="NO_APLICA">No aplica (General)</option>
                            )}
                          </select>
                        </div>

                        {/* Segunda línea del ítem: Valuación + Detalle + Botón quitar */}
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Valor Estimado ARS (Opcional)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="$ 0.00"
                            value={item.valor_estimado_ars ?? ''}
                            onChange={(e) => {
                              const v = e.target.value === '' ? null : Number(e.target.value);
                              setSecuestros((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, valor_estimado_ars: v } : row
                                )
                              );
                            }}
                            className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white tabular-nums"
                          />
                        </div>

                        <div className="sm:col-span-8">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Detalle descriptivo (marca, calibre, estado bromatológico, etc.)
                          </label>
                          <input
                            type="text"
                            placeholder="Ej: Cortes vacunos sin sello sanitario / Escopeta cal. 16 / Vainas servidas..."
                            value={item.descripcion_detalle}
                            onChange={(e) => {
                              const txt = e.target.value;
                              setSecuestros((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, descripcion_detalle: txt } : row
                                )
                              );
                            }}
                            className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                          />
                        </div>

                        <div className="sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              setSecuestros((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-2 text-red-600 hover:bg-red-50 rounded border border-transparent hover:border-red-200"
                            title="Quitar ítem"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* ================================================================
              SECCIÓN 3: ALLANAMIENTOS Y PERSONAS INVOLUCRADAS
          ================================================================ */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Allanamientos */}
            <section className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
              <div className="bg-slate-800 text-white px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Home className="w-4 h-4 text-blue-300" />
                  <h2 className="text-xs font-bold uppercase tracking-wider">
                    3. Allanamientos ({allanamientos.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={agregarAllanamiento}
                  className="inline-flex items-center gap-1 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-2.5 py-1 rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar
                </button>
              </div>

              <div className="p-4 space-y-3">
                {allanamientos.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    Sin allanamientos vinculados.
                  </p>
                ) : (
                  allanamientos.map((al, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-50 border border-slate-200 rounded p-3 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1">
                          <label className="font-semibold text-slate-700">Resultado:</label>
                          <select
                            value={al.resultado}
                            onChange={(e) => {
                              const res = e.target.value as ResultadoAllanamiento;
                              setAllanamientos((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, resultado: res } : r))
                              );
                            }}
                            className="border border-slate-300 rounded px-2 py-1 bg-white font-semibold"
                          >
                            <option value="POSITIVO">POSITIVO</option>
                            <option value="NEGATIVO">NEGATIVO</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAllanamientos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-red-600 hover:text-red-800 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Domicilio / Finca / Zona allanada"
                          value={al.domicilio_zona}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAllanamientos((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, domicilio_zona: val } : r))
                            );
                          }}
                          className="border border-slate-300 rounded px-2.5 py-1.5 bg-white sm:col-span-2"
                        />
                        <input
                          type="text"
                          placeholder="Juzgado / Colegio de Jueces interviniente"
                          value={al.juzgado_interviniente}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAllanamientos((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, juzgado_interviniente: val } : r
                              )
                            );
                          }}
                          className="border border-slate-300 rounded px-2.5 py-1.5 bg-white sm:col-span-2"
                        />
                        <input
                          type="number"
                          step="0.000001"
                          placeholder="Latitud (opcional)"
                          value={al.latitud ?? ''}
                          onChange={(e) => {
                            const val = e.target.value === '' ? null : Number(e.target.value);
                            setAllanamientos((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, latitud: val } : r))
                            );
                          }}
                          className="border border-slate-300 rounded px-2.5 py-1.5 bg-white font-mono"
                        />
                        <input
                          type="number"
                          step="0.000001"
                          placeholder="Longitud (opcional)"
                          value={al.longitud ?? ''}
                          onChange={(e) => {
                            const val = e.target.value === '' ? null : Number(e.target.value);
                            setAllanamientos((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, longitud: val } : r))
                            );
                          }}
                          className="border border-slate-300 rounded px-2.5 py-1.5 bg-white font-mono"
                        />
                        <input
                          type="text"
                          placeholder="Observaciones de la medida..."
                          value={al.observaciones}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAllanamientos((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, observaciones: val } : r))
                            );
                          }}
                          className="border border-slate-300 rounded px-2.5 py-1.5 bg-white sm:col-span-2"
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Personas Involucradas */}
            <section className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
              <div className="bg-slate-800 text-white px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-300" />
                  <h2 className="text-xs font-bold uppercase tracking-wider">
                    4. Personas Involucradas ({personas.reduce((a, b) => a + Number(b.cantidad || 0), 0)})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={agregarPersona}
                  className="inline-flex items-center gap-1 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-2.5 py-1 rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar
                </button>
              </div>

              <div className="p-4 space-y-3">
                {personas.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    Sin detenidos, demorados ni infractores cargados.
                  </p>
                ) : (
                  personas.map((pe, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-50 border border-slate-200 rounded p-3 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="grid grid-cols-3 gap-2 flex-1">
                          <select
                            value={pe.situacion}
                            onChange={(e) => {
                              const sit = e.target.value as SituacionPersona;
                              setPersonas((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, situacion: sit } : r))
                              );
                            }}
                            className="col-span-2 border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                          >
                            <option value="PROCESAL">PROCESAL (Aprehendido / Detenido)</option>
                            <option value="CONTRAVENCIONAL">CONTRAVENCIONAL / INFRACTOR</option>
                            <option value="DEMORADO">DEMORADO (Averiguación)</option>
                            <option value="CAPTURA">CAPTURA / PARADERO</option>
                          </select>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            required
                            placeholder="Cant."
                            value={pe.cantidad}
                            onChange={(e) => {
                              const c = Math.max(1, Number(e.target.value || 1));
                              setPersonas((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, cantidad: c } : r))
                              );
                            }}
                            className="border border-slate-300 rounded px-2 py-1.5 bg-white font-bold tabular-nums"
                            title="Cantidad de personas en esta situación"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setPersonas((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-600 hover:text-red-800 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="text"
                          placeholder="Apellido y Nombre (opcional)"
                          value={pe.apellido_nombre}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPersonas((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, apellido_nombre: val } : r))
                            );
                          }}
                          className="sm:col-span-2 border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                        />
                        <input
                          type="text"
                          placeholder="DNI"
                          value={pe.dni}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPersonas((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, dni: val } : r))
                            );
                          }}
                          className="border border-slate-300 rounded px-2.5 py-1.5 bg-white font-mono"
                        />
                        <input
                          type="number"
                          min="10"
                          max="110"
                          placeholder="Edad"
                          value={pe.edad ?? ''}
                          onChange={(e) => {
                            const val = e.target.value === '' ? null : Number(e.target.value);
                            setPersonas((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, edad: val } : r))
                            );
                          }}
                          className="border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Observaciones / Fiscalía..."
                          value={pe.observaciones}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPersonas((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, observaciones: val } : r))
                            );
                          }}
                          className="sm:col-span-4 border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* ================================================================
              SECCIÓN 4: VEHÍCULOS Y ANIMALES
          ================================================================ */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Vehículos */}
            <section className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
              <div className="bg-slate-800 text-white px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-blue-300" />
                  <h2 className="text-xs font-bold uppercase tracking-wider">
                    5. Vehículos Secuestrados / Depositados ({vehiculos.reduce((a, b) => a + Number(b.cantidad || 0), 0)})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={agregarVehiculo}
                  className="inline-flex items-center gap-1 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-2.5 py-1 rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar
                </button>
              </div>

              <div className="p-4 space-y-3">
                {vehiculos.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    Sin vehículos vinculados.
                  </p>
                ) : (
                  vehiculos.map((v, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-50 border border-slate-200 rounded p-3 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="grid grid-cols-5 gap-2 flex-1">
                          <select
                            value={v.tipo_vehiculo}
                            onChange={(e) => {
                              const tv = e.target.value as TipoVehiculo;
                              setVehiculos((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, tipo_vehiculo: tv } : r))
                              );
                            }}
                            className="col-span-2 border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                          >
                            <option value="MOTO">MOTO</option>
                            <option value="AUTO">AUTO</option>
                            <option value="CAMIONETA">CAMIONETA</option>
                            <option value="CAMION">CAMIÓN</option>
                            <option value="TRAILER">TRÁILER</option>
                            <option value="ACOPLADO">ACOPLADO</option>
                            <option value="CARRO_TRACCION_SANGRE">CARRO TRACCIÓN A SANGRE</option>
                            <option value="BICICLETA">BICICLETA</option>
                            <option value="OTRO">OTRO</option>
                          </select>

                          <select
                            value={v.motivo}
                            onChange={(e) => {
                              const mot = e.target.value as MotivoVehiculo;
                              setVehiculos((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, motivo: mot } : r))
                              );
                            }}
                            className="col-span-2 border border-slate-300 rounded px-2 py-1.5 bg-white"
                          >
                            <option value="PROCESAL">PROCESAL (Causa)</option>
                            <option value="PEDIDO_SECUESTRO_ART_289">PEDIDO SECUESTRO / ART. 289</option>
                            <option value="DEPOSITO">DEPÓSITO</option>
                            <option value="INFRACCION">INFRACCIÓN</option>
                          </select>

                          <input
                            type="number"
                            min="1"
                            step="1"
                            required
                            value={v.cantidad}
                            onChange={(e) => {
                              const c = Math.max(1, Number(e.target.value || 1));
                              setVehiculos((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, cantidad: c } : r))
                              );
                            }}
                            className="border border-slate-300 rounded px-2 py-1.5 bg-white font-bold tabular-nums"
                            title="Cantidad"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setVehiculos((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-600 hover:text-red-800 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          placeholder="Marca y Modelo (ej: Toyota Hilux)"
                          value={v.marca_modelo}
                          onChange={(e) => {
                            const val = e.target.value;
                            setVehiculos((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, marca_modelo: val } : r))
                            );
                          }}
                          className="sm:col-span-2 border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Dominio / Patente"
                          value={v.dominio_patente}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            setVehiculos((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, dominio_patente: val } : r))
                            );
                          }}
                          className="border border-slate-300 rounded px-2.5 py-1.5 bg-white font-mono uppercase"
                        />
                        <input
                          type="text"
                          placeholder="Observaciones (ej: motor adulterado, falta documentación...)"
                          value={v.observaciones}
                          onChange={(e) => {
                            const val = e.target.value;
                            setVehiculos((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, observaciones: val } : r))
                            );
                          }}
                          className="sm:col-span-3 border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Animales */}
            <section className="bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden">
              <div className="bg-slate-800 text-white px-4 py-2.5 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider">
                  6. Animales Secuestrados / Rescatados ({animales.reduce((a, b) => a + Number(b.cantidad || 0), 0)})
                </h2>
                <button
                  type="button"
                  onClick={agregarAnimal}
                  className="inline-flex items-center gap-1 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-2.5 py-1 rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar
                </button>
              </div>

              <div className="p-4 space-y-3">
                {animales.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    Sin animales secuestrados ni rescatados.
                  </p>
                ) : (
                  animales.map((an, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-50 border border-slate-200 rounded p-3 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="grid grid-cols-4 gap-2 flex-1">
                          <select
                            value={an.accion}
                            onChange={(e) => {
                              const acc = e.target.value as AccionAnimal;
                              setAnimales((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, accion: acc } : r))
                              );
                            }}
                            className="border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                          >
                            <option value="SECUESTRADO">SECUESTRADO</option>
                            <option value="RESCATADO">RESCATADO</option>
                          </select>

                          <select
                            value={an.especie}
                            onChange={(e) => {
                              const esp = e.target.value as EspecieAnimal;
                              setAnimales((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, especie: esp } : r))
                              );
                            }}
                            className="border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                          >
                            <option value="VACUNO">VACUNO</option>
                            <option value="EQUINO">EQUINO</option>
                            <option value="PORCINO">PORCINO</option>
                            <option value="CAPRINO">CAPRINO</option>
                            <option value="OVINO">OVINO</option>
                            <option value="AVE">AVE</option>
                            <option value="PEZ">PEZ</option>
                            <option value="REPTIL">REPTIL</option>
                            <option value="OTRO">OTRO</option>
                          </select>

                          <select
                            value={an.origen ?? ''}
                            onChange={(e) => {
                              const orig = (e.target.value || null) as OrigenAnimal;
                              setAnimales((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, origen: orig } : r))
                              );
                            }}
                            className="border border-slate-300 rounded px-2 py-1.5 bg-white"
                          >
                            <option value="PROCESAL">Procesal</option>
                            <option value="INFRACCION">Infracción</option>
                            <option value="">Sin especificar</option>
                          </select>

                          <input
                            type="number"
                            min="1"
                            step="1"
                            required
                            value={an.cantidad}
                            onChange={(e) => {
                              const c = Math.max(1, Number(e.target.value || 1));
                              setAnimales((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, cantidad: c } : r))
                              );
                            }}
                            className="border border-slate-300 rounded px-2 py-1.5 bg-white font-bold tabular-nums"
                            title="Cantidad de ejemplares / cabezas"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setAnimales((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-600 hover:text-red-800 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <input
                        type="text"
                        placeholder="Detalle de especie / pelaje / marca (ej: Novillos Braford, Cardenal copete rojo, Dorado...)"
                        value={an.detalle_especie}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAnimales((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, detalle_especie: val } : r))
                          );
                        }}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                      />
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Barra fija de guardado */}
          <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              {claseRegistro === 'PROCEDIMIENTO'
                ? 'Este registro se contabilizará automáticamente en la Matriz Mensual Oficial.'
                : 'Este registro impactará como Hecho Denunciado en el Mapa Delictivo sin sumar a la planilla de secuestros.'}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={resetearFormularioNuevo}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
              >
                Limpiar Campos
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded shadow disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {guardando
                  ? 'Guardando...'
                  : registroEditar
                    ? 'Guardar Cambios del Registro'
                    : 'Registrar en Base de Datos'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
