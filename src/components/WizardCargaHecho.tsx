import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  FileUp,
  MapPin,
  Save,
  X,
} from 'lucide-react';
import {
  Allanamiento,
  AnimalInvolucrado,
  CatalogosPayload,
  CausanteFicha,
  EstadoHecho,
  PersonaFicha,
  ProcedimientoDetalle,
  SecuestroElemento,
  VehiculoSecuestrado,
} from '../types/domain';
import { api } from '../services/api';
import {
  calcularFranjaHoraria,
} from '../utils/wizardHelpers';
import { detectarJurisdiccionExacta } from '../utils/jurisdiccionesGeo';
import { EstadoPaso1, EstadoPaso2, Paso1Hecho, Paso2Delito } from './wizard/Pasos1y2';
import {
  crearPersonaVacia,
  Paso3ElementosSustraidos,
  PasoPersonaFicha,
} from './wizard/Pasos3a5';
import {
  crearCausanteVacio,
  Paso6Causante,
  Paso7Allanamiento,
  Paso8ElementosSecuestrados,
} from './wizard/Pasos6a8';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { easeOut, Modal, Morph } from './Motion';
import { ModalSelectorMapa } from './SelectorMapaUbicacion';

export interface CoordenadasInicialesWizard {
  lat: number;
  lng: number;
  direccion?: string;
  jurisdiccionId?: number | null;
}

interface Props {
  catalogos: CatalogosPayload;
  esAdmin?: boolean;
  esModal?: boolean;
  coordenadasIniciales?: CoordenadasInicialesWizard | null;
  registroEditar?: ProcedimientoDetalle | null;
  usuarioDependenciaId?: number | null;
  onGuardado: (registro: ProcedimientoDetalle) => void;
  onCancelar: () => void;
  onRecargarCatalogos: () => Promise<void>;
  onAviso?: (texto: string, tipo?: 'ok' | 'error') => void;
}

const PASOS = [
  { num: 1, titulo: 'Hecho' },
  { num: 2, titulo: 'Delito' },
  { num: 3, titulo: 'Elementos Sustraídos' },
  { num: 4, titulo: 'Víctima' },
  { num: 5, titulo: 'Denunciante' },
  { num: 6, titulo: 'Causante' },
  { num: 7, titulo: 'Allanamiento' },
  { num: 8, titulo: 'Elementos Secuestrados' },
] as const;

function hoyISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function horaActualHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function parseFechaHoraRegistro(iso?: string): { fecha: string; hora: string } {
  if (!iso) return { fecha: hoyISO(), hora: horaActualHHMM() };
  const s = iso.replace(' ', 'T');
  const [f, h] = s.split('T');
  return {
    fecha: f || hoyISO(),
    hora: h ? h.slice(0, 5) : '',
  };
}

function leerArchivoComoBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo PDF seleccionado.'));
    reader.readAsDataURL(file);
  });
}

export const WizardCargaHecho: React.FC<Props> = ({
  catalogos,
  esAdmin = false,
  esModal = false,
  coordenadasIniciales,
  registroEditar,
  usuarioDependenciaId,
  onGuardado,
  onCancelar,
  onRecargarCatalogos,
  onAviso,
}) => {
  const esEdicion = Boolean(registroEditar);
  const reduce = useReducedMotion();
  const [paso, setPaso] = useState<number>(1);
  const [dirPaso, setDirPaso] = useState<1 | -1>(1);
  const irAPaso = (nuevo: number) => {
    const destino = Math.max(1, Math.min(PASOS.length, nuevo));
    setDirPaso(destino >= paso ? 1 : -1);
    setPaso(destino);
  };
  const [mostrarModalMapa, setMostrarModalMapa] = useState<boolean>(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cabecera: PDF de denuncia + opción Sin PDF
  const [sinPdf, setSinPdf] = useState<boolean>(
    registroEditar ? !registroEditar.tiene_pdf : false
  );
  const [pdfNombre, setPdfNombre] = useState<string>(registroEditar?.pdf_nombre || '');
  const [pdfArchivoServidor, setPdfArchivoServidor] = useState<string | null>(
    registroEditar?.pdf_archivo || null
  );
  const [pdfArchivoNuevo, setPdfArchivoNuevo] = useState<File | null>(null);
  const [subiendoPdf, setSubiendoPdf] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Inicialización de Paso 1
  const initPaso1 = (): EstadoPaso1 => {
    if (registroEditar) {
      const { fecha, hora } = parseFechaHoraRegistro(registroEditar.fecha_hora);
      return {
        tipo_alta: registroEditar.tipo_alta || (registroEditar.clase_registro === 'PROCEDIMIENTO' ? 'PROCEDIMIENTO' : 'HECHO_GENERAL'),
        tipo_procedimiento: registroEditar.tipo_procedimiento || 'CAUSA',
        es_evasion_tributaria: Boolean(registroEditar.es_evasion_tributaria),
        nro_expediente_acta: registroEditar.nro_expediente_acta || '',
        jurisdiccion_id: registroEditar.jurisdiccion_id || '',
        dependencia_id: registroEditar.dependencia_id || '',
        fecha_delito: fecha,
        hora_delito: hora,
        franja_horaria: registroEditar.franja_horaria || calcularFranjaHoraria(hora),
        direccion_hecho: registroEditar.direccion_hecho || registroEditar.localidad_paraje || '',
        latitud: registroEditar.latitud !== null && registroEditar.latitud !== undefined ? String(registroEditar.latitud) : '',
        longitud: registroEditar.longitud !== null && registroEditar.longitud !== undefined ? String(registroEditar.longitud) : '',
        lugar_hecho_id: registroEditar.lugar_hecho_id || '',
        detalle_lugar_id: registroEditar.detalle_lugar_id || '',
        resuelto: registroEditar.resuelto ? 'SI' : 'NO',
        resuelto_por: Array.isArray(registroEditar.resuelto_por) ? registroEditar.resuelto_por : [],
      };
    }

    const lat = coordenadasIniciales?.lat;
    const lng = coordenadasIniciales?.lng;
    const jurDetectada =
      coordenadasIniciales?.jurisdiccionId ||
      (lat !== undefined && lng !== undefined
        ? detectarJurisdiccionExacta(lat, lng, catalogos.jurisdicciones).id
        : null);
    const hora = horaActualHHMM();

    return {
      tipo_alta: 'HECHO_GENERAL',
      tipo_procedimiento: 'CAUSA',
      es_evasion_tributaria: false,
      nro_expediente_acta: '',
      jurisdiccion_id: jurDetectada || '',
      dependencia_id: usuarioDependenciaId || '',
      fecha_delito: hoyISO(),
      hora_delito: hora,
      franja_horaria: calcularFranjaHoraria(hora),
      direccion_hecho: coordenadasIniciales?.direccion || '',
      latitud: lat !== undefined ? String(lat) : '',
      longitud: lng !== undefined ? String(lng) : '',
      lugar_hecho_id: '',
      detalle_lugar_id: '',
      resuelto: 'NO',
      resuelto_por: [],
    };
  };

  // Inicialización de Paso 2
  const initPaso2 = (): EstadoPaso2 => {
    if (registroEditar) {
      return {
        delito_id: registroEditar.delito_id || '',
        modus_operandi_id: registroEditar.modus_operandi_id || '',
        observaciones: registroEditar.observaciones || '',
        vehiculos_utilizados: Array.isArray(registroEditar.vehiculos_utilizados)
          ? registroEditar.vehiculos_utilizados
          : [],
        desc_vehiculos_utilizados: registroEditar.desc_vehiculos_utilizados || '',
        armas_utilizadas: Array.isArray(registroEditar.armas_utilizadas)
          ? registroEditar.armas_utilizadas.filter((a) => String(a || '').toLowerCase() !== 'no consta')
          : [],
        detalle_arma: registroEditar.detalle_arma || '',
      };
    }
    return {
      delito_id: '',
      modus_operandi_id: '',
      observaciones: '',
      vehiculos_utilizados: [],
      desc_vehiculos_utilizados: '',
      armas_utilizadas: [],
      detalle_arma: '',
    };
  };

  const [paso1, setPaso1] = useState<EstadoPaso1>(initPaso1);
  const [paso2, setPaso2] = useState<EstadoPaso2>(initPaso2);

  // Paso 3: Elementos Sustraídos
  const [elementosSustraidos, setElementosSustraidos] = useState<string[]>(
    registroEditar?.elementos_sustraidos || []
  );
  const [detalleSustraidos, setDetalleSustraidos] = useState<string>(
    registroEditar?.detalle_elementos_sustraidos || ''
  );

  // Paso 4 y 5: Víctimas y Denunciantes
  const [victimas, setVictimas] = useState<PersonaFicha[]>(
    registroEditar?.victimas && registroEditar.victimas.length > 0
      ? registroEditar.victimas
      : [crearPersonaVacia()]
  );
  const [denunciantes, setDenunciantes] = useState<PersonaFicha[]>(
    registroEditar?.denunciantes && registroEditar.denunciantes.length > 0
      ? registroEditar.denunciantes
      : [crearPersonaVacia()]
  );

  // Paso 6: Causantes
  const [causantes, setCausantes] = useState<CausanteFicha[]>(
    registroEditar?.causantes && registroEditar.causantes.length > 0
      ? registroEditar.causantes
      : [crearCausanteVacio()]
  );

  // Paso 7: Allanamientos
  const [allanamientos, setAllanamientos] = useState<Allanamiento[]>(
    registroEditar?.allanamientos || []
  );

  // Paso 8: Secuestros + Vehículos + Animales
  const [secuestros, setSecuestros] = useState<SecuestroElemento[]>(
    registroEditar?.secuestros || []
  );
  const [detalleSecuestros, setDetalleSecuestros] = useState<string>(
    registroEditar?.detalle_elementos_secuestrados || ''
  );
  const [vehiculos, setVehiculos] = useState<VehiculoSecuestrado[]>(
    registroEditar?.vehiculos || []
  );
  const [animales, setAnimales] = useState<AnimalInvolucrado[]>(
    registroEditar?.animales || []
  );

  // Si cambia registroEditar o coordenadasIniciales al abrir de nuevo
  useEffect(() => {
    setPaso1(initPaso1());
    setPaso2(initPaso2());
    setSinPdf(registroEditar ? !registroEditar.tiene_pdf : false);
    setPdfNombre(registroEditar?.pdf_nombre || '');
    setPdfArchivoServidor(registroEditar?.pdf_archivo || null);
    setPdfArchivoNuevo(null);
    setElementosSustraidos(registroEditar?.elementos_sustraidos || []);
    setDetalleSustraidos(registroEditar?.detalle_elementos_sustraidos || '');
    setVictimas(
      registroEditar?.victimas && registroEditar.victimas.length > 0
        ? registroEditar.victimas
        : [crearPersonaVacia()]
    );
    setDenunciantes(
      registroEditar?.denunciantes && registroEditar.denunciantes.length > 0
        ? registroEditar.denunciantes
        : [crearPersonaVacia()]
    );
    setCausantes(
      registroEditar?.causantes && registroEditar.causantes.length > 0
        ? registroEditar.causantes
        : [crearCausanteVacio()]
    );
    setAllanamientos(registroEditar?.allanamientos || []);
    setSecuestros(registroEditar?.secuestros || []);
    setDetalleSecuestros(registroEditar?.detalle_elementos_secuestrados || '');
    setVehiculos(registroEditar?.vehiculos || []);
    setAnimales(registroEditar?.animales || []);
    setPaso(1);
    setError(null);
  }, [registroEditar?.id, coordenadasIniciales?.lat, coordenadasIniciales?.lng]);

  const handleSeleccionarPdf = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setError('Solo se permiten archivos en formato PDF.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('El archivo PDF supera el límite de 20 MB.');
      return;
    }
    setError(null);
    setSinPdf(false);
    setPdfArchivoNuevo(file);
    setPdfNombre(file.name);
  };

  const intercambiarVictimaDenunciante = () => {
    setVictimas(denunciantes.map((d) => ({ ...d })));
    setDenunciantes(victimas.map((v) => ({ ...v })));
    onAviso?.('Datos intercambiados entre Víctima y Denunciante');
  };

  const copiarVictimaADenunciante = () => {
    setDenunciantes(victimas.map((v) => ({ ...v })));
    onAviso?.('Datos de Víctima copiados a Denunciante');
  };

  const copiarDenuncianteAVictima = () => {
    setVictimas(denunciantes.map((d) => ({ ...d })));
    onAviso?.('Datos de Denunciante copiados a Víctima');
  };

  // Indicadores de completitud por paso para el stepper
  const completitudPasos = useMemo(() => {
    const p1Ok = Boolean(
      paso1.jurisdiccion_id &&
        paso1.dependencia_id &&
        paso1.fecha_delito &&
        paso1.direccion_hecho.trim()
    );
    const p2Ok = Boolean(paso2.delito_id && paso2.modus_operandi_id);
    const p3Ok = elementosSustraidos.length > 0 || Boolean(detalleSustraidos.trim());
    const p4Ok = victimas.some((v) => v.apellido_nombre.trim() || v.dni?.trim());
    const p5Ok = denunciantes.some((d) => d.apellido_nombre.trim() || d.dni?.trim());
    const p6Ok = causantes.some(
      (c) => c.apellido_nombre.trim() || c.alias?.trim() || c.situacion_procesal !== 'NO_CONSTA'
    );
    const p7Ok = allanamientos.length > 0;
    const p8Ok = secuestros.length > 0 || vehiculos.length > 0 || animales.length > 0;
    return [p1Ok, p2Ok, p3Ok, p4Ok, p5Ok, p6Ok, p7Ok, p8Ok];
  }, [
    paso1,
    paso2,
    elementosSustraidos,
    detalleSustraidos,
    victimas,
    denunciantes,
    causantes,
    allanamientos,
    secuestros,
    vehiculos,
    animales,
  ]);

  const progresoPct = Math.round((paso / PASOS.length) * 100);

  const validarObligatorios = (): { mensaje: string; irAPaso?: number } | null => {
    if (!esEdicion && !sinPdf && !pdfArchivoNuevo && !pdfArchivoServidor) {
      return {
        mensaje: 'Debés cargar el PDF de denuncia (*) o activar la opción "Sin PDF" antes de guardar.',
      };
    }
    if (!paso1.jurisdiccion_id) {
      return { mensaje: 'Completá la Jurisdicción donde tuvo lugar (*) en el Paso 1.', irAPaso: 1 };
    }
    if (!paso1.dependencia_id) {
      return { mensaje: 'Completá la Dependencia interviniente (*) en el Paso 1.', irAPaso: 1 };
    }
    if (!paso1.fecha_delito) {
      return { mensaje: 'Completá la Fecha del delito (*) en el Paso 1.', irAPaso: 1 };
    }
    if (!paso1.direccion_hecho.trim()) {
      return { mensaje: 'Completá la Dirección del hecho (*) en el Paso 1.', irAPaso: 1 };
    }
    if (!paso2.delito_id) {
      return { mensaje: 'Seleccioná el Delito cometido (*) en el Paso 2.', irAPaso: 2 };
    }
    if (!paso2.modus_operandi_id) {
      return { mensaje: 'Seleccioná el Modus operandi (*) en el Paso 2.', irAPaso: 2 };
    }
    return null;
  };

  const guardarHecho = async () => {
    setError(null);
    const falla = validarObligatorios();
    if (falla) {
      setError(falla.mensaje);
      if (falla.irAPaso) setPaso(falla.irAPaso);
      return;
    }

    setGuardando(true);
    try {
      let nombrePdfFinal = sinPdf ? null : pdfNombre || null;
      let archivoPdfFinal = sinPdf ? null : pdfArchivoServidor || null;

      if (!sinPdf && pdfArchivoNuevo) {
        setSubiendoPdf(true);
        const base64 = await leerArchivoComoBase64(pdfArchivoNuevo);
        const subido = await api.subirPdfDenuncia(pdfArchivoNuevo.name, base64);
        nombrePdfFinal = subido.pdf_nombre;
        archivoPdfFinal = subido.pdf_archivo;
        setPdfArchivoServidor(subido.pdf_archivo);
        setSubiendoPdf(false);
      }

      const delitoObj = catalogos.delitos.find((d) => d.id === paso2.delito_id);
      const jurObj = catalogos.jurisdicciones.find((j) => j.id === paso1.jurisdiccion_id);

      const claseRegistro =
        paso1.tipo_alta === 'PROCEDIMIENTO' ? 'PROCEDIMIENTO' : 'HECHO_DENUNCIADO';

      const estadoHecho: EstadoHecho =
        paso1.resuelto === 'SI'
          ? 'ESCLARECIDO'
          : registroEditar?.estado_hecho || 'ACTIVO';

      const fechaHoraISO = `${paso1.fecha_delito}T${paso1.hora_delito || '00:00'}`;
      const latNum = paso1.latitud.trim() !== '' ? Number(paso1.latitud) : null;
      const lngNum = paso1.longitud.trim() !== '' ? Number(paso1.longitud) : null;

      const victimasValidas = victimas.filter(
        (v) => v.apellido_nombre.trim() || v.dni?.trim() || v.direccion?.trim()
      );
      const denunciantesValidos = denunciantes.filter(
        (d) => d.apellido_nombre.trim() || d.dni?.trim() || d.direccion?.trim()
      );
      const causantesValidos = causantes.filter(
        (c) =>
          c.apellido_nombre.trim() ||
          c.alias?.trim() ||
          c.dni?.trim() ||
          c.descripcion?.trim() ||
          c.situacion_procesal !== 'NO_CONSTA'
      );

      const payload: Record<string, unknown> = {
        clase_registro: claseRegistro,
        tipo_alta: paso1.tipo_alta,
        es_procedimiento_denuncia: false,
        fecha_hora: fechaHoraISO,
        nro_expediente_acta: paso1.nro_expediente_acta.trim() || null,
        dependencia_id: paso1.dependencia_id || null,
        jurisdiccion_id: paso1.jurisdiccion_id || null,
        tipo_procedimiento: paso1.tipo_procedimiento,
        tipificacion_id: delitoObj?.tipificacion_id || registroEditar?.tipificacion_id || null,
        delito_id: paso2.delito_id || null,
        modus_operandi_id: paso2.modus_operandi_id || null,
        es_evasion_tributaria: paso1.es_evasion_tributaria,
        localidad_paraje: paso1.direccion_hecho.trim() || jurObj?.nombre || null,
        direccion_hecho: paso1.direccion_hecho.trim() || null,
        franja_horaria: paso1.franja_horaria || calcularFranjaHoraria(paso1.hora_delito) || null,
        lugar_hecho_id: paso1.lugar_hecho_id || null,
        detalle_lugar_id: paso1.detalle_lugar_id || null,
        resuelto: paso1.resuelto === 'SI',
        resuelto_por: paso1.resuelto === 'SI' ? paso1.resuelto_por : [],
        latitud: latNum !== null && Number.isFinite(latNum) ? latNum : null,
        longitud: lngNum !== null && Number.isFinite(lngNum) ? lngNum : null,
        estado_hecho: estadoHecho,
        observaciones: paso2.observaciones.trim() || null,
        vehiculos_utilizados: paso2.vehiculos_utilizados,
        desc_vehiculos_utilizados: paso2.desc_vehiculos_utilizados.trim() || null,
        armas_utilizadas: paso2.armas_utilizadas,
        detalle_arma: paso2.detalle_arma.trim() || null,
        detalle_elementos_sustraidos: detalleSustraidos.trim() || null,
        detalle_elementos_secuestrados: detalleSecuestros.trim() || null,
        pdf_nombre: nombrePdfFinal,
        pdf_archivo: archivoPdfFinal,
        elementos_sustraidos: elementosSustraidos,
        victimas: victimasValidas,
        denunciantes: denunciantesValidos,
        causantes: causantesValidos,
        allanamientos,
        secuestros,
        vehiculos,
        animales,
        personas: registroEditar?.personas || [],
      };

      const resultado =
        esEdicion && registroEditar
          ? await api.actualizarProcedimiento(registroEditar.id, payload)
          : await api.crearProcedimiento(payload);

      onAviso?.(
        esEdicion
          ? `Registro #${resultado.id} actualizado correctamente`
          : `Hecho #${resultado.id} guardado correctamente`
      );
      onGuardado(resultado);
    } catch (err: any) {
      setSubiendoPdf(false);
      setError(err?.message || 'No se pudo guardar el hecho. Revisá los datos e intentá nuevamente.');
    } finally {
      setGuardando(false);
    }
  };

  const coordsTexto =
    paso1.latitud && paso1.longitud
      ? `${Number(paso1.latitud).toFixed(5)}, ${Number(paso1.longitud).toFixed(5)}`
      : 'Sin coordenadas seleccionadas';

  const contenido = (
    <div className="wizard-shell">
      {/* CABECERA FIJA */}
      <div className="wizard-head">
        <div className="wizard-head-main">
          <div className="wizard-head-title" style={{ minWidth: 0 }}>
            <h2 id="wizard-titulo">
              {esEdicion && registroEditar ? `Editar hecho #${registroEditar.id}` : 'Agregar nuevo hecho'}
            </h2>
            <p>Carga guiada de información para el mapa del delito</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="tag">
              Paso {paso} de {PASOS.length}
            </span>
            {esModal && (
              <button
                type="button"
                className="btn ghost icon sm"
                onClick={onCancelar}
                aria-label="Cerrar asistente"
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="wizard-head-bar">
          <div className="wizard-head-group">
            <span
              className="wizard-coord-box"
              title="Coordenadas geográficas del hecho"
              style={
                paso1.latitud && paso1.longitud
                  ? { borderColor: 'var(--accent)', background: 'var(--accent-soft)' }
                  : undefined
              }
            >
              <span className="wizard-coord-text">
                <MapPin
                  size={15}
                  aria-hidden="true"
                  style={{ color: paso1.latitud && paso1.longitud ? 'var(--accent)' : 'var(--text-3)' }}
                />
                <span>{coordsTexto}</span>
              </span>
              <button
                type="button"
                className="wizard-coord-action"
                onClick={() => setMostrarModalMapa(true)}
                title="Abrir mapa para marcar o ajustar la ubicación"
              >
                {paso1.latitud && paso1.longitud ? 'Cambiar punto' : 'Marcar en el mapa'}
              </button>
            </span>
          </div>

          <div className="wizard-head-group">
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              style={{ display: 'none' }}
              onChange={handleSeleccionarPdf}
            />
            <button
              type="button"
              className={`btn ${pdfNombre || sinPdf ? '' : 'primary'}`}
              onClick={() => pdfInputRef.current?.click()}
              disabled={guardando || subiendoPdf || sinPdf}
            >
              <FileUp size={15} aria-hidden="true" />
              {sinPdf ? 'Cargar PDF de denuncia' : 'Cargar PDF de denuncia *'}
            </button>

            <span
              className="wizard-pill-h10"
              style={{
                maxWidth: 230,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                opacity: sinPdf ? 0.65 : 1,
                borderColor: !sinPdf && pdfNombre ? 'var(--accent)' : undefined,
                background: !sinPdf && pdfNombre ? 'var(--accent-soft)' : undefined,
              }}
              title={sinPdf ? 'Carga sin PDF activada' : pdfNombre || 'Ningún PDF cargado'}
            >
              <FileText size={15} aria-hidden="true" />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {sinPdf ? 'Sin PDF adjunto' : pdfNombre || 'Ningún PDF cargado'}
              </span>
            </span>

            {esEdicion && !sinPdf && registroEditar?.tiene_pdf && !pdfArchivoNuevo && (
              <a
                href={`/api/procedimientos/${registroEditar.id}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                title="Abrir PDF actual"
              >
                <ExternalLink size={14} aria-hidden="true" />
                Ver PDF
              </a>
            )}

            <label className="filter-chip" title="Activar para guardar el hecho sin adjuntar PDF de denuncia">
              <input
                type="checkbox"
                className="sr-only"
                checked={sinPdf}
                onChange={(e) => {
                  const activo = e.target.checked;
                  setSinPdf(activo);
                  if (activo) {
                    setPdfArchivoNuevo(null);
                    setPdfNombre('');
                    if (pdfInputRef.current) pdfInputRef.current.value = '';
                  }
                }}
              />
              <span className="check-box" aria-hidden="true">
                <Check size={12} strokeWidth={3} />
              </span>
              Sin PDF
            </label>
          </div>
        </div>

        {/* STEPPER HORIZONTAL DE 8 PASOS */}
        <nav className="wizard-stepper" aria-label="Pasos de carga">
          {PASOS.map((p, idx) => {
            const activo = paso === p.num;
            const completo = completitudPasos[idx];
            return (
              <button
                key={p.num}
                type="button"
                className={`wizard-step-btn${activo ? ' active' : ''}${completo && !activo ? ' done' : ''}`}
                aria-current={activo ? 'step' : undefined}
                onClick={() => irAPaso(p.num)}
              >
                <span className="wizard-step-num" aria-hidden="true">
                  {completo && !activo ? <Check size={12} strokeWidth={3} /> : p.num}
                </span>
                <span>{p.titulo}</span>
              </button>
            );
          })}
        </nav>

        {/* BARRA DE PROGRESO */}
        <div className="wizard-progress-track" aria-hidden="true">
          <div className="wizard-progress-fill" style={{ width: `${progresoPct}%` }} />
        </div>
      </div>

      {/* CUERPO DEL PASO ACTIVO */}
      <div className="wizard-body">
        <div className="wizard-body-inner">
        {error && (
          <div className="error-box" role="alert" style={{ marginBottom: 16 }}>
            <AlertCircle size={18} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={paso}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: dirPaso * 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: dirPaso * -12 }}
            transition={{ duration: 0.18, ease: easeOut }}
          >
        {paso === 1 && (
          <Paso1Hecho
            catalogos={catalogos}
            esAdmin={esAdmin}
            datos={paso1}
            onAbrirMapa={() => setMostrarModalMapa(true)}
            onChange={(parcial) => setPaso1((prev) => ({ ...prev, ...parcial }))}
            onRecargarCatalogos={onRecargarCatalogos}
          />
        )}

        {paso === 2 && (
          <Paso2Delito
            catalogos={catalogos}
            esAdmin={esAdmin}
            datos={paso2}
            onChange={(parcial) => setPaso2((prev) => ({ ...prev, ...parcial }))}
            onRecargarCatalogos={onRecargarCatalogos}
          />
        )}

        {paso === 3 && (
          <Paso3ElementosSustraidos
            catalogos={catalogos}
            esAdmin={esAdmin}
            elementosSeleccionados={elementosSustraidos}
            detalleSustraidos={detalleSustraidos}
            onChange={(nuevos, det) => {
              setElementosSustraidos(nuevos);
              setDetalleSustraidos(det);
            }}
            onRecargarCatalogos={onRecargarCatalogos}
          />
        )}

        {paso === 4 && (
          <PasoPersonaFicha
            modo="VICTIMA"
            lista={victimas}
            onChange={setVictimas}
            onIntercambiar={intercambiarVictimaDenunciante}
            onCopiarAlOtro={copiarVictimaADenunciante}
          />
        )}

        {paso === 5 && (
          <PasoPersonaFicha
            modo="DENUNCIANTE"
            lista={denunciantes}
            onChange={setDenunciantes}
            onIntercambiar={intercambiarVictimaDenunciante}
            onCopiarAlOtro={copiarDenuncianteAVictima}
          />
        )}

        {paso === 6 && <Paso6Causante causantes={causantes} onChange={setCausantes} />}

        {paso === 7 && (
          <Paso7Allanamiento
            catalogos={catalogos}
            allanamientos={allanamientos}
            fechaBase={paso1.fecha_delito}
            onChange={setAllanamientos}
          />
        )}

        {paso === 8 && (
          <Paso8ElementosSecuestrados
            catalogos={catalogos}
            tipoProcedimiento={paso1.tipo_procedimiento}
            secuestros={secuestros}
            detalleSecuestros={detalleSecuestros}
            vehiculos={vehiculos}
            animales={animales}
            onChangeSecuestros={setSecuestros}
            onChangeDetalle={setDetalleSecuestros}
            onChangeVehiculos={setVehiculos}
            onChangeAnimales={setAnimales}
          />
        )}
          </motion.div>
        </AnimatePresence>
        </div>
      </div>

      {/* PIE FIJO */}
      <div className="wizard-foot">
        <span className="field-hint" style={{ margin: 0 }}>
          Completá los campos obligatorios marcados con <strong>*</strong> · Paso {paso} de {PASOS.length}
        </span>

        <div className="actions" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="btn sm"
            onClick={() => irAPaso(paso - 1)}
            disabled={paso === 1 || guardando}
          >
            <ChevronLeft size={15} aria-hidden="true" />
            Anterior
          </button>

          {paso < PASOS.length && (
            <button
              type="button"
              className="btn sm"
              onClick={() => irAPaso(paso + 1)}
              disabled={guardando}
            >
              Siguiente
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          )}

          <button type="button" className="btn ghost" onClick={onCancelar} disabled={guardando}>
            CANCELAR
          </button>

          <button type="button" className="btn primary" onClick={guardarHecho} disabled={guardando}>
            <Save size={16} aria-hidden="true" />
            <Morph id={guardando ? 'guardando' : 'guardar'} className="button-label">
              {subiendoPdf ? 'Subiendo PDF…' : guardando ? 'Guardando…' : 'GUARDAR HECHO'}
            </Morph>
          </button>
        </div>
      </div>

      {mostrarModalMapa && (
        <ModalSelectorMapa
          latitudInicial={paso1.latitud}
          longitudInicial={paso1.longitud}
          jurisdicciones={catalogos.jurisdicciones}
          onCerrar={() => setMostrarModalMapa(false)}
          onConfirmar={({ latitud, longitud, jurisdiccionId, direccion }) => {
            setPaso1((prev) => ({
              ...prev,
              latitud,
              longitud,
              ...(jurisdiccionId ? { jurisdiccion_id: jurisdiccionId } : {}),
              ...(!prev.direccion_hecho.trim() && direccion ? { direccion_hecho: direccion } : {}),
            }));
            setMostrarModalMapa(false);
          }}
        />
      )}
    </div>
  );

  if (esModal) {
    return (
      <Modal onClose={onCancelar} labelledBy="wizard-titulo" maxWidth={1120}>
        {contenido}
      </Modal>
    );
  }

  return contenido;
};
