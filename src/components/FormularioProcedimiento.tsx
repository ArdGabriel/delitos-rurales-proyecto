import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Save,
  Plus,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  Info,
  MapPin,
  Home,
  Users,
  Truck,
  Package,
  PawPrint,
  RotateCcw,
  ChevronDown,
  Check,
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
import { Collapse, Morph } from './Motion';

type SeccionAnexo = 'secuestros' | 'allanamientos' | 'personas' | 'vehiculos' | 'animales';

// Acordeón de anexos: el contenido queda montado (Collapse) para conservar valores y validación.
function Acordeon({
  id,
  icono,
  titulo,
  detalle,
  cantidad,
  abierto,
  onToggle,
  children,
}: {
  id: SeccionAnexo;
  icono: React.ReactNode;
  titulo: string;
  detalle: string;
  cantidad: number;
  abierto: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className={`accordion${abierto ? ' open' : ''}`} data-seccion={id}>
      <button
        type="button"
        className="accordion-head"
        aria-expanded={abierto}
        aria-controls={`anexo-${id}`}
        onClick={onToggle}
      >
        <span className="accordion-title">
          <ChevronDown size={18} aria-hidden="true" />
          {icono}
          <span>
            <strong>{titulo}</strong>
            <small>{detalle}</small>
          </span>
        </span>
        <span className={`accordion-count${cantidad > 0 ? ' done' : ''}`}>
          {cantidad > 0 && <Check size={14} aria-hidden="true" />}
          {cantidad === 0 ? 'Sin cargar' : `${cantidad} cargado${cantidad === 1 ? '' : 's'}`}
        </span>
      </button>
      <Collapse open={abierto} id={`anexo-${id}`}>
        <div className="accordion-body">{children}</div>
      </Collapse>
    </section>
  );
}

function EntradaCabecera({ titulo, onQuitar }: { titulo: string; onQuitar: () => void }) {
  return (
    <div className="entry-head">
      <strong>{titulo}</strong>
      <button type="button" className="btn ghost danger icon sm" onClick={onQuitar} aria-label={`Quitar ${titulo.toLowerCase()}`}>
        <Trash2 size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

function Vacio({ texto }: { texto: string }) {
  return <p className="entry-empty">{texto}</p>;
}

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
  onAviso: (texto: string, tipo?: 'ok' | 'error') => void;
}

export const FormularioProcedimiento: React.FC<Props> = ({
  catalogos,
  registroEditar,
  borradorMapa,
  onGuardadoExitoso,
  onCancelarEdicion,
  onAviso,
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
  const [guardado, setGuardado] = useState(false);
  // Acordeones de anexos: sin decisión del usuario, abierto si tiene filas cargadas.
  const [abiertas, setAbiertas] = useState<Partial<Record<SeccionAnexo, boolean>>>({});
  const formRef = useRef<HTMLFormElement | null>(null);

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
    setAbiertas({});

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


  // Ayudantes de filas de anexos.
  const editar = <T,>(set: React.Dispatch<React.SetStateAction<T[]>>, idx: number, cambio: Partial<T>) =>
    set((prev) => prev.map((r, i) => (i === idx ? { ...r, ...cambio } : r)));
  const quitar = <T,>(set: React.Dispatch<React.SetStateAction<T[]>>, idx: number) =>
    set((prev) => prev.filter((_, i) => i !== idx));

  const cantidades: Record<SeccionAnexo, number> = {
    secuestros: secuestros.length,
    allanamientos: allanamientos.length,
    personas: personas.reduce((a, b) => a + Number(b.cantidad || 0), 0),
    vehiculos: vehiculos.reduce((a, b) => a + Number(b.cantidad || 0), 0),
    animales: animales.reduce((a, b) => a + Number(b.cantidad || 0), 0),
  };
  const filas: Record<SeccionAnexo, number> = {
    secuestros: secuestros.length,
    allanamientos: allanamientos.length,
    personas: personas.length,
    vehiculos: vehiculos.length,
    animales: animales.length,
  };
  const estaAbierta = (s: SeccionAnexo) => abiertas[s] ?? filas[s] > 0;
  const alternar = (s: SeccionAnexo) => setAbiertas((prev) => ({ ...prev, [s]: !estaAbierta(s) }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // La validación nativa no puede enfocar campos de un acordeón cerrado: se abre primero y después se avisa.
    const form = formRef.current;
    if (form && !form.checkValidity()) {
      const invalido = form.querySelector<HTMLElement>('input:invalid, select:invalid, textarea:invalid');
      const seccion = invalido?.closest<HTMLElement>('[data-seccion]')?.dataset.seccion as SeccionAnexo | undefined;
      if (seccion) setAbiertas((prev) => ({ ...prev, [seccion]: true }));
      window.setTimeout(() => form.reportValidity(), seccion ? 260 : 0);
      return;
    }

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
        onAviso(`Registro N° ${resultado.id} actualizado`);
      } else {
        resultado = await api.crearProcedimiento(payload);
        onAviso(
          `${resultado.clase_registro === 'PROCEDIMIENTO' ? 'Procedimiento' : 'Hecho denunciado'} N° ${resultado.id} guardado`
        );
        resetearFormularioNuevo();
      }
      setGuardado(true);
      window.setTimeout(() => setGuardado(false), 1600);
      onGuardadoExitoso(resultado);
    } catch (err: any) {
      setErrorMsg(err.message || 'No se pudo guardar el procedimiento.');
    } finally {
      setGuardando(false);
    }
  };

  const etiquetaGuardar = registroEditar ? 'Guardar cambios' : 'Guardar registro';

  return (
    <div className="page-stack">
      <div className="page-title">
        <div>
          <h1>{registroEditar ? `Editar registro N° ${registroEditar.id}` : 'Cargar procedimiento'}</h1>
          <p>Cabecera, ubicación en el mapa y anexos: secuestros, allanamientos, personas, vehículos y animales.</p>
        </div>
        {(registroEditar || borradorMapa) && (
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                resetearFormularioNuevo();
                onCancelarEdicion();
              }}
            >
              <RotateCcw size={16} aria-hidden="true" />
              {registroEditar ? 'Cancelar edición' : 'Descartar datos del mapa'}
            </button>
          </div>
        )}
      </div>

      {borradorMapa && !registroEditar && (
        <div className="notice" role="status">
          <Info size={18} aria-hidden="true" />
          <span>Los datos del punto elegido en el mapa ya están cargados. Completá los anexos y guardá.</span>
        </div>
      )}

      {errorMsg && (
        <div className="error-box" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form ref={formRef} onSubmit={handleSubmit} noValidate className="form-stack">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Datos del registro</h2>
              <p>Los campos con * son obligatorios.</p>
            </div>
          </div>

          <div className="form-sections">
            <div className="option-grid" role="group" aria-label="Clase de registro">
              <button
                type="button"
                className="option-card"
                aria-pressed={claseRegistro === 'PROCEDIMIENTO'}
                onClick={() => setClaseRegistro('PROCEDIMIENTO')}
              >
                <span className="option-icon">
                  <ShieldCheck size={18} aria-hidden="true" />
                </span>
                <span>
                  <strong>Procedimiento realizado</strong>
                  <small>Operativo efectuado. Cuenta en la matriz estadística mensual.</small>
                </span>
              </button>
              <button
                type="button"
                className="option-card danger-kind"
                aria-pressed={claseRegistro === 'HECHO_DENUNCIADO'}
                onClick={() => setClaseRegistro('HECHO_DENUNCIADO')}
              >
                <span className="option-icon">
                  <AlertTriangle size={18} aria-hidden="true" />
                </span>
                <span>
                  <strong>Hecho denunciado</strong>
                  <small>Denuncia o ilícito reportado para el mapa del delito y las zonas calientes.</small>
                </span>
              </button>
            </div>

            <div className="form-grid cols-4">
              <label className="field">
                <span className="field-label">
                  Fecha y hora<span className="req">*</span>
                </span>
                <input type="datetime-local" required value={fechaHora} onChange={(e) => setFechaHora(e.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">N° de expediente, acta o sumario</span>
                <input
                  type="text"
                  placeholder="SUM-790/26-BUR"
                  value={nroExpediente}
                  onChange={(e) => setNroExpediente(e.target.value)}
                />
              </label>
              <label className="field span-2">
                <span className="field-label">
                  Dependencia interviniente<span className="req">*</span>
                </span>
                <select
                  required
                  value={dependenciaId}
                  onChange={(e) => setDependenciaId(e.target.value ? Number(e.target.value) : '')}
                >
                  <option value="">Elegí la dependencia</option>
                  {depActivas.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">
                  Encuadre<span className="req">*</span>
                </span>
                <select value={tipoProcedimiento} onChange={(e) => setTipoProcedimiento(e.target.value as TipoProcedimiento)}>
                  <option value="CAUSA">Causa judicial o penal</option>
                  <option value="INFRACCION">Infracción (ley especial)</option>
                </select>
              </label>
              <label className="field span-2">
                <span className="field-label">
                  Tipificación<span className="req">*</span>
                </span>
                <select
                  required
                  value={tipificacionId}
                  onChange={(e) => setTipificacionId(e.target.value ? Number(e.target.value) : '')}
                >
                  <option value="">Elegí la tipificación</option>
                  {tipActivas.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">
                  Estado<span className="req">*</span>
                </span>
                <select value={estadoHecho} onChange={(e) => setEstadoHecho(e.target.value as EstadoHecho)}>
                  <option value="ACTIVO">Activo</option>
                  <option value="EN_INVESTIGACION">En investigación</option>
                  <option value="ESCLARECIDO">Esclarecido</option>
                  <option value="ARCHIVADO">Archivado</option>
                </select>
              </label>
              <label className="field span-2">
                <span className="field-label">
                  Localidad, paraje, ruta y km<span className="req">*</span>
                </span>
                <input
                  type="text"
                  required
                  placeholder="RP 304 km 48, Paraje El Naranjito, Burruyacú"
                  value={localidadParaje}
                  onChange={(e) => setLocalidadParaje(e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">Ley o normativa aplicada</span>
                <input
                  type="text"
                  placeholder="Art. 167 ter C.P."
                  value={leyAplicada}
                  onChange={(e) => setLeyAplicada(e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">Oficial o usuario de carga</span>
                <input type="text" value={usuarioCarga} onChange={(e) => setUsuarioCarga(e.target.value)} />
              </label>
            </div>

            <div className="inline-band">
              <label className="check-field">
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
                />
                Ley 26.735: evasión tributaria o carga irregular
              </label>
              <span className="field-hint">
                Marcalo cuando intervengan DGR o ARCA por transporte de carga sin respaldo documental.
              </span>
            </div>

            <div className="form-subsection">
              <h3 className="section-label">Ubicación</h3>
              <div className="coord-row">
                <label className="field">
                  <span className="field-label">Latitud</span>
                  <input
                    type="number"
                    step="0.000001"
                    placeholder="-26.824100"
                    value={latitud}
                    onChange={(e) => setLatitud(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Longitud</span>
                  <input
                    type="number"
                    step="0.000001"
                    placeholder="-65.222600"
                    value={longitud}
                    onChange={(e) => setLongitud(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="btn"
                  aria-expanded={mostrarMapaSelector}
                  onClick={() => setMostrarMapaSelector((v) => !v)}
                >
                  <MapPin size={16} aria-hidden="true" />
                  {mostrarMapaSelector ? 'Ocultar mapa' : 'Elegir en el mapa'}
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

            <label className="field">
              <span className="field-label">Relato u observaciones</span>
              <textarea
                rows={3}
                placeholder="Actuaciones realizadas, fiscalía o juzgado interviniente, circunstancias del hallazgo"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
              />
            </label>
          </div>
        </section>

        <div className="accordion-stack">
          <Acordeon
            id="secuestros"
            icono={<Package size={18} aria-hidden="true" />}
            titulo="Secuestros"
            detalle="Carne, armas, forestal, áridos, agroquímicos y otros elementos"
            cantidad={cantidades.secuestros}
            abierto={estaAbierta('secuestros')}
            onToggle={() => alternar('secuestros')}
          >
            {secuestros.length === 0 && <Vacio texto="Sin elementos secuestrados." />}
            {secuestros.map((item, idx) => {
              const subcatsDelRubro = catalogos.categoriasSecuestro.filter(
                (c) => (c.activo || c.id === item.categoria_id) && c.rubro === item.rubro_ui
              );
              const catActual = catalogos.categoriasSecuestro.find((c) => c.id === item.categoria_id);
              const unidadActual = catalogos.unidades.find((u) => u.codigo === item.unidad_codigo);
              const esEntero = unidadActual?.tipo_dato === 'ENTERO';

              return (
                <div key={idx} className="entry-row">
                  <EntradaCabecera titulo={`Elemento ${idx + 1}`} onQuitar={() => quitar(setSecuestros, idx)} />
                  <div className="form-grid cols-4">
                    <label className="field span-2">
                      <span className="field-label">Rubro</span>
                      <select
                        value={item.rubro_ui}
                        onChange={(e) => {
                          const nuevoRubro = e.target.value;
                          const primeraSub = catalogos.categoriasSecuestro.find(
                            (c) => c.activo && c.rubro === nuevoRubro
                          );
                          if (!primeraSub) return;
                          editar(setSecuestros, idx, {
                            rubro_ui: nuevoRubro,
                            categoria_id: primeraSub.id,
                            unidad_codigo: primeraSub.unidad_defecto || 'UNID',
                            origen: primeraSub.permite_origen
                              ? tipoProcedimiento === 'CAUSA'
                                ? 'PROCESAL_CAUSA'
                                : 'INFRACCION'
                              : 'NO_APLICA',
                          });
                        }}
                      >
                        {rubrosUnicos.map((rub) => (
                          <option key={rub} value={rub}>
                            {rub}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field span-2">
                      <span className="field-label">Subcategoría</span>
                      <select
                        value={item.categoria_id}
                        onChange={(e) => {
                          const nuevoCatId = Number(e.target.value);
                          const catSel = catalogos.categoriasSecuestro.find((c) => c.id === nuevoCatId);
                          if (!catSel) return;
                          editar(setSecuestros, idx, {
                            categoria_id: nuevoCatId,
                            unidad_codigo: catSel.unidad_defecto || item.unidad_codigo,
                            origen: catSel.permite_origen
                              ? item.origen === 'NO_APLICA'
                                ? tipoProcedimiento === 'CAUSA'
                                  ? 'PROCESAL_CAUSA'
                                  : 'INFRACCION'
                                : item.origen
                              : 'NO_APLICA',
                          });
                        }}
                      >
                        {subcatsDelRubro.map((sc) => (
                          <option key={sc.id} value={sc.id}>
                            {sc.subcategoria}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span className="field-label">
                        Cantidad<span className="req">*</span>
                      </span>
                      <input
                        type="number"
                        min="0"
                        step={esEntero ? '1' : '0.01'}
                        required
                        value={item.cantidad}
                        onChange={(e) =>
                          editar(setSecuestros, idx, { cantidad: e.target.value === '' ? 0 : Number(e.target.value) })
                        }
                      />
                      <span className="field-hint">{esEntero ? 'Número entero' : 'Admite decimales'}</span>
                    </label>
                    <label className="field">
                      <span className="field-label">Unidad</span>
                      <select
                        value={item.unidad_codigo}
                        onChange={(e) => editar(setSecuestros, idx, { unidad_codigo: e.target.value })}
                      >
                        {catalogos.unidades.map((u) => (
                          <option key={u.codigo} value={u.codigo}>
                            {u.codigo} · {u.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span className="field-label">Origen legal</span>
                      <select
                        value={item.origen}
                        disabled={!catActual?.permite_origen}
                        onChange={(e) => editar(setSecuestros, idx, { origen: e.target.value as OrigenSecuestro })}
                      >
                        {catActual?.permite_origen ? (
                          <>
                            <option value="PROCESAL_CAUSA">Causa o procesal</option>
                            <option value="INFRACCION">Infracción</option>
                          </>
                        ) : (
                          <option value="NO_APLICA">No aplica</option>
                        )}
                      </select>
                    </label>
                    <label className="field">
                      <span className="field-label">Valor estimado en $</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Opcional"
                        value={item.valor_estimado_ars ?? ''}
                        onChange={(e) =>
                          editar(setSecuestros, idx, {
                            valor_estimado_ars: e.target.value === '' ? null : Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label className="field span-all">
                      <span className="field-label">Detalle</span>
                      <input
                        type="text"
                        placeholder="Marca, calibre, estado bromatológico"
                        value={item.descripcion_detalle}
                        onChange={(e) => editar(setSecuestros, idx, { descripcion_detalle: e.target.value })}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
            <button type="button" className="btn add-entry" onClick={agregarSecuestro}>
              <Plus size={16} aria-hidden="true" />
              Agregar elemento secuestrado
            </button>
          </Acordeon>

          <Acordeon
            id="allanamientos"
            icono={<Home size={18} aria-hidden="true" />}
            titulo="Allanamientos"
            detalle="Domicilio o zona, juzgado y resultado"
            cantidad={cantidades.allanamientos}
            abierto={estaAbierta('allanamientos')}
            onToggle={() => alternar('allanamientos')}
          >
            {allanamientos.length === 0 && <Vacio texto="Sin allanamientos vinculados." />}
            {allanamientos.map((al, idx) => (
              <div key={idx} className="entry-row">
                <EntradaCabecera titulo={`Allanamiento ${idx + 1}`} onQuitar={() => quitar(setAllanamientos, idx)} />
                <div className="form-grid cols-4">
                  <label className="field">
                    <span className="field-label">Resultado</span>
                    <select
                      value={al.resultado}
                      onChange={(e) => editar(setAllanamientos, idx, { resultado: e.target.value as ResultadoAllanamiento })}
                    >
                      <option value="POSITIVO">Positivo</option>
                      <option value="NEGATIVO">Negativo</option>
                    </select>
                  </label>
                  <label className="field span-2">
                    <span className="field-label">Domicilio, finca o zona</span>
                    <input
                      type="text"
                      value={al.domicilio_zona}
                      onChange={(e) => editar(setAllanamientos, idx, { domicilio_zona: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Juzgado interviniente</span>
                    <input
                      type="text"
                      value={al.juzgado_interviniente}
                      onChange={(e) => editar(setAllanamientos, idx, { juzgado_interviniente: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Latitud</span>
                    <input
                      type="number"
                      step="0.000001"
                      placeholder="Opcional"
                      value={al.latitud ?? ''}
                      onChange={(e) =>
                        editar(setAllanamientos, idx, { latitud: e.target.value === '' ? null : Number(e.target.value) })
                      }
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Longitud</span>
                    <input
                      type="number"
                      step="0.000001"
                      placeholder="Opcional"
                      value={al.longitud ?? ''}
                      onChange={(e) =>
                        editar(setAllanamientos, idx, { longitud: e.target.value === '' ? null : Number(e.target.value) })
                      }
                    />
                  </label>
                  <label className="field span-2">
                    <span className="field-label">Observaciones</span>
                    <input
                      type="text"
                      value={al.observaciones}
                      onChange={(e) => editar(setAllanamientos, idx, { observaciones: e.target.value })}
                    />
                  </label>
                </div>
              </div>
            ))}
            <button type="button" className="btn add-entry" onClick={agregarAllanamiento}>
              <Plus size={16} aria-hidden="true" />
              Agregar allanamiento
            </button>
          </Acordeon>

          <Acordeon
            id="personas"
            icono={<Users size={18} aria-hidden="true" />}
            titulo="Personas"
            detalle="Aprehendidos, infractores, demorados y capturas"
            cantidad={cantidades.personas}
            abierto={estaAbierta('personas')}
            onToggle={() => alternar('personas')}
          >
            {personas.length === 0 && <Vacio texto="Sin detenidos, demorados ni infractores." />}
            {personas.map((pe, idx) => (
              <div key={idx} className="entry-row">
                <EntradaCabecera titulo={`Persona ${idx + 1}`} onQuitar={() => quitar(setPersonas, idx)} />
                <div className="form-grid cols-4">
                  <label className="field span-2">
                    <span className="field-label">Situación</span>
                    <select
                      value={pe.situacion}
                      onChange={(e) => editar(setPersonas, idx, { situacion: e.target.value as SituacionPersona })}
                    >
                      <option value="PROCESAL">Procesal (aprehendido o detenido)</option>
                      <option value="CONTRAVENCIONAL">Contravencional o infractor</option>
                      <option value="DEMORADO">Demorado (averiguación)</option>
                      <option value="CAPTURA">Captura o paradero</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">
                      Cantidad<span className="req">*</span>
                    </span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={pe.cantidad}
                      onChange={(e) => editar(setPersonas, idx, { cantidad: Math.max(1, Number(e.target.value || 1)) })}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">Edad</span>
                    <input
                      type="number"
                      min="10"
                      max="110"
                      placeholder="Opcional"
                      value={pe.edad ?? ''}
                      onChange={(e) => editar(setPersonas, idx, { edad: e.target.value === '' ? null : Number(e.target.value) })}
                    />
                  </label>
                  <label className="field span-2">
                    <span className="field-label">Apellido y nombre</span>
                    <input
                      type="text"
                      placeholder="Opcional"
                      value={pe.apellido_nombre}
                      onChange={(e) => editar(setPersonas, idx, { apellido_nombre: e.target.value })}
                    />
                  </label>
                  <label className="field span-2">
                    <span className="field-label">DNI</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={pe.dni}
                      onChange={(e) => editar(setPersonas, idx, { dni: e.target.value })}
                    />
                  </label>
                  <label className="field span-all">
                    <span className="field-label">Observaciones o fiscalía</span>
                    <input
                      type="text"
                      value={pe.observaciones}
                      onChange={(e) => editar(setPersonas, idx, { observaciones: e.target.value })}
                    />
                  </label>
                </div>
              </div>
            ))}
            <button type="button" className="btn add-entry" onClick={agregarPersona}>
              <Plus size={16} aria-hidden="true" />
              Agregar persona
            </button>
          </Acordeon>

          <Acordeon
            id="vehiculos"
            icono={<Truck size={18} aria-hidden="true" />}
            titulo="Vehículos"
            detalle="Secuestrados o depositados"
            cantidad={cantidades.vehiculos}
            abierto={estaAbierta('vehiculos')}
            onToggle={() => alternar('vehiculos')}
          >
            {vehiculos.length === 0 && <Vacio texto="Sin vehículos vinculados." />}
            {vehiculos.map((v, idx) => (
              <div key={idx} className="entry-row">
                <EntradaCabecera titulo={`Vehículo ${idx + 1}`} onQuitar={() => quitar(setVehiculos, idx)} />
                <div className="form-grid cols-4">
                  <label className="field">
                    <span className="field-label">Tipo</span>
                    <select
                      value={v.tipo_vehiculo}
                      onChange={(e) => editar(setVehiculos, idx, { tipo_vehiculo: e.target.value as TipoVehiculo })}
                    >
                      <option value="MOTO">Moto</option>
                      <option value="AUTO">Auto</option>
                      <option value="CAMIONETA">Camioneta</option>
                      <option value="CAMION">Camión</option>
                      <option value="TRAILER">Tráiler</option>
                      <option value="ACOPLADO">Acoplado</option>
                      <option value="CARRO_TRACCION_SANGRE">Carro de tracción a sangre</option>
                      <option value="BICICLETA">Bicicleta</option>
                      <option value="OTRO">Otro</option>
                    </select>
                  </label>
                  <label className="field span-2">
                    <span className="field-label">Motivo</span>
                    <select
                      value={v.motivo}
                      onChange={(e) => editar(setVehiculos, idx, { motivo: e.target.value as MotivoVehiculo })}
                    >
                      <option value="PROCESAL">Procesal (causa)</option>
                      <option value="PEDIDO_SECUESTRO_ART_289">Pedido de secuestro o art. 289</option>
                      <option value="DEPOSITO">Depósito</option>
                      <option value="INFRACCION">Infracción</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">
                      Cantidad<span className="req">*</span>
                    </span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={v.cantidad}
                      onChange={(e) => editar(setVehiculos, idx, { cantidad: Math.max(1, Number(e.target.value || 1)) })}
                    />
                  </label>
                  <label className="field span-2">
                    <span className="field-label">Marca y modelo</span>
                    <input
                      type="text"
                      placeholder="Toyota Hilux"
                      value={v.marca_modelo}
                      onChange={(e) => editar(setVehiculos, idx, { marca_modelo: e.target.value })}
                    />
                  </label>
                  <label className="field span-2">
                    <span className="field-label">Dominio</span>
                    <input
                      type="text"
                      autoCapitalize="characters"
                      value={v.dominio_patente}
                      onChange={(e) => editar(setVehiculos, idx, { dominio_patente: e.target.value.toUpperCase() })}
                    />
                  </label>
                  <label className="field span-all">
                    <span className="field-label">Observaciones</span>
                    <input
                      type="text"
                      placeholder="Motor adulterado, falta documentación"
                      value={v.observaciones}
                      onChange={(e) => editar(setVehiculos, idx, { observaciones: e.target.value })}
                    />
                  </label>
                </div>
              </div>
            ))}
            <button type="button" className="btn add-entry" onClick={agregarVehiculo}>
              <Plus size={16} aria-hidden="true" />
              Agregar vehículo
            </button>
          </Acordeon>

          <Acordeon
            id="animales"
            icono={<PawPrint size={18} aria-hidden="true" />}
            titulo="Animales"
            detalle="Secuestrados o rescatados"
            cantidad={cantidades.animales}
            abierto={estaAbierta('animales')}
            onToggle={() => alternar('animales')}
          >
            {animales.length === 0 && <Vacio texto="Sin animales secuestrados ni rescatados." />}
            {animales.map((an, idx) => (
              <div key={idx} className="entry-row">
                <EntradaCabecera titulo={`Animal ${idx + 1}`} onQuitar={() => quitar(setAnimales, idx)} />
                <div className="form-grid cols-4">
                  <label className="field">
                    <span className="field-label">Acción</span>
                    <select value={an.accion} onChange={(e) => editar(setAnimales, idx, { accion: e.target.value as AccionAnimal })}>
                      <option value="SECUESTRADO">Secuestrado</option>
                      <option value="RESCATADO">Rescatado</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">Especie</span>
                    <select value={an.especie} onChange={(e) => editar(setAnimales, idx, { especie: e.target.value as EspecieAnimal })}>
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
                  </label>
                  <label className="field">
                    <span className="field-label">Origen</span>
                    <select
                      value={an.origen ?? ''}
                      onChange={(e) => editar(setAnimales, idx, { origen: (e.target.value || null) as OrigenAnimal })}
                    >
                      <option value="PROCESAL">Procesal</option>
                      <option value="INFRACCION">Infracción</option>
                      <option value="">Sin especificar</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">
                      Cantidad<span className="req">*</span>
                    </span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={an.cantidad}
                      onChange={(e) => editar(setAnimales, idx, { cantidad: Math.max(1, Number(e.target.value || 1)) })}
                    />
                  </label>
                  <label className="field span-all">
                    <span className="field-label">Detalle de especie, pelaje o marca</span>
                    <input
                      type="text"
                      placeholder="Novillos Braford, cardenal copete rojo, dorado"
                      value={an.detalle_especie}
                      onChange={(e) => editar(setAnimales, idx, { detalle_especie: e.target.value })}
                    />
                  </label>
                </div>
              </div>
            ))}
            <button type="button" className="btn add-entry" onClick={agregarAnimal}>
              <Plus size={16} aria-hidden="true" />
              Agregar animal
            </button>
          </Acordeon>
        </div>

        <div className="sticky-actions">
          <span className="sticky-note">
            {claseRegistro === 'PROCEDIMIENTO'
              ? 'Se cuenta en la matriz estadística mensual.'
              : 'Aparece en el mapa delictivo como hecho denunciado; no suma a la planilla de secuestros.'}
          </span>
          <button type="button" className="btn" onClick={resetearFormularioNuevo}>
            Limpiar campos
          </button>
          <button type="submit" className="btn primary" disabled={guardando}>
            <Morph id={guardando ? 'guardando' : guardado ? 'guardado' : 'guardar'} className="button-label">
              {guardando ? (
                'Guardando…'
              ) : guardado ? (
                <>
                  <Check size={16} aria-hidden="true" />
                  Guardado
                </>
              ) : (
                <>
                  <Save size={16} aria-hidden="true" />
                  {etiquetaGuardar}
                </>
              )}
            </Morph>
          </button>
        </div>
      </form>
    </div>
  );
};
