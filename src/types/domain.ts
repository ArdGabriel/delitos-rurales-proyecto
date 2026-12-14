export type ClaseRegistro = 'PROCEDIMIENTO' | 'HECHO_DENUNCIADO';
export type TipoProcedimiento = 'CAUSA' | 'INFRACCION';
export type EstadoHecho = 'ACTIVO' | 'EN_INVESTIGACION' | 'ESCLARECIDO' | 'ARCHIVADO';
export type TipoDatoUnidad = 'ENTERO' | 'DECIMAL';

export type TipoAltaHecho = 'HECHO_GENERAL' | 'DENUNCIA' | 'PROCEDIMIENTO' | 'OPERATIVO';
export type FranjaHoraria = 'MADRUGADA' | 'MANANA' | 'VESPERTINA' | 'SIESTA' | 'TARDE' | 'NOCHE';
export type SexoPersona = 'MASCULINO' | 'FEMENINO' | 'OTRO' | 'NO_CONSTA';
export type SituacionCausante = 'NO_CONSTA' | 'PROCESAL' | 'CONTRAVENCIONAL' | 'DEMORADO' | 'CAPTURA';

export type ResultadoAllanamiento = 'POSITIVO' | 'NEGATIVO';
export type SituacionPersona = 'PROCESAL' | 'CONTRAVENCIONAL' | 'DEMORADO' | 'CAPTURA';

export type TipoVehiculo =
  | 'MOTO'
  | 'AUTO'
  | 'CAMIONETA'
  | 'CAMION'
  | 'TRAILER'
  | 'CARRO_TRACCION_SANGRE'
  | 'BICICLETA'
  | 'ACOPLADO'
  | 'OTRO';

export type MotivoVehiculo =
  | 'PROCESAL'
  | 'PEDIDO_SECUESTRO_ART_289'
  | 'DEPOSITO'
  | 'INFRACCION';

export type AccionAnimal = 'SECUESTRADO' | 'RESCATADO';
export type OrigenAnimal = 'PROCESAL' | 'INFRACCION' | null;

export type EspecieAnimal =
  | 'VACUNO'
  | 'EQUINO'
  | 'PORCINO'
  | 'CAPRINO'
  | 'OVINO'
  | 'AVE'
  | 'PEZ'
  | 'REPTIL'
  | 'OTRO';

export type OrigenSecuestro = 'PROCESAL_CAUSA' | 'INFRACCION' | 'NO_APLICA';

export interface Dependencia {
  id: number;
  nombre: string;
  zona: string | null;
  activa: boolean;
}

export interface UnidadMedida {
  codigo: string;
  nombre: string;
  tipo_dato: TipoDatoUnidad;
}

export interface CategoriaSecuestro {
  id: number;
  rubro: string;
  subcategoria: string;
  permite_origen: boolean;
  unidad_defecto: string | null;
  activo: boolean;
}

export interface TipificacionMapa {
  id: number;
  nombre: string;
  color_pin: string;
  icono: string;
  activo: boolean;
}

export interface Jurisdiccion {
  id: number;
  nombre: string;
  unidad_regional?: string | null;
  latitud: number | null;
  longitud: number | null;
  activo: boolean;
}

export const UNIDADES_REGIONALES_TUCUMAN = [
  { codigo: 'UNIDAD REGIONAL CAPITAL', etiqueta: 'Regional Capital', corta: 'REGIONAL CAPITAL', color: '#E11D48' },
  { codigo: 'UNIDAD REGIONAL OESTE', etiqueta: 'Regional Oeste', corta: 'REGIONAL OESTE', color: '#9333EA' },
  { codigo: 'UNIDAD REGIONAL NORTE', etiqueta: 'Regional Norte', corta: 'REGIONAL NORTE', color: '#2563EB' },
  { codigo: 'UNIDAD REGIONAL SUR', etiqueta: 'Regional Sur', corta: 'REGIONAL SUR', color: '#D97706' },
  { codigo: 'UNIDAD REGIONAL ESTE', etiqueta: 'Regional Este', corta: 'REGIONAL ESTE', color: '#059669' },
] as const;

export function ordenRegional(ur?: string | null): number {
  if (!ur) return 99;
  const idx = UNIDADES_REGIONALES_TUCUMAN.findIndex((u) => u.codigo === ur || u.corta === ur);
  return idx >= 0 ? idx : 99;
}

export function etiquetaRegional(ur?: string | null): string {
  if (!ur) return '';
  const found = UNIDADES_REGIONALES_TUCUMAN.find((u) => u.codigo === ur || u.corta === ur);
  if (found) return found.etiqueta;
  return ur.replace(/^UNIDAD\s+/i, '');
}

export function colorRegional(ur?: string | null): string {
  if (!ur) return '#64748B';
  const found = UNIDADES_REGIONALES_TUCUMAN.find((u) => u.codigo === ur || u.corta === ur);
  return found ? found.color : '#64748B';
}

export interface OpcionSimple {
  id: number;
  nombre: string;
  activo: boolean;
}

export interface DelitoCatalogo {
  id: number;
  nombre: string;
  tipificacion_id: number | null;
  activo: boolean;
}

export interface ModusOperandiCatalogo {
  id: number;
  delito_id: number;
  nombre: string;
  activo: boolean;
}

export interface ElementoSustraidoCatalogo {
  id: number;
  nombre: string;
  es_personalizado: boolean;
  activo: boolean;
}

export interface PersonaFicha {
  id?: number;
  apellido_nombre: string;
  sexo: SexoPersona;
  edad: number | null;
  dni: string;
  direccion: string;
}

export interface CausanteFicha {
  id?: number;
  apellido_nombre: string;
  alias: string;
  sexo: SexoPersona;
  edad: number | null;
  dni: string;
  direccion: string;
  situacion_procesal: SituacionCausante;
  descripcion: string;
}

export interface Allanamiento {
  id?: number;
  procedimiento_id?: number;
  resultado: ResultadoAllanamiento;
  domicilio_zona: string;
  latitud: number | null;
  longitud: number | null;
  juzgado_interviniente: string;
  observaciones: string;
  jurisdiccion_id?: number | null;
  jurisdiccion_nombre?: string | null;
  jurisdiccion_regional?: string | null;
  dependencia_id?: number | null;
  dependencia_nombre?: string | null;
  id_allanamiento?: string | null;
  fecha_allanamiento?: string | null;
  hora_allanamiento?: string | null;
  lugar_hecho_id?: number | null;
  lugar_hecho_nombre?: string | null;
  detalle_lugar_id?: number | null;
  detalle_lugar_nombre?: string | null;
}

export interface PersonaInvolucrada {
  id?: number;
  procedimiento_id?: number;
  situacion: SituacionPersona;
  cantidad: number;
  apellido_nombre: string;
  dni: string;
  edad: number | null;
  observaciones: string;
}

export interface VehiculoSecuestrado {
  id?: number;
  procedimiento_id?: number;
  tipo_vehiculo: TipoVehiculo;
  motivo: MotivoVehiculo;
  cantidad: number;
  marca_modelo: string;
  dominio_patente: string;
  observaciones: string;
}

export interface AnimalInvolucrado {
  id?: number;
  procedimiento_id?: number;
  accion: AccionAnimal;
  origen: OrigenAnimal;
  especie: EspecieAnimal;
  cantidad: number;
  detalle_especie: string;
}

export interface SecuestroElemento {
  id?: number;
  procedimiento_id?: number;
  categoria_id: number;
  rubro?: string;
  subcategoria?: string;
  origen: OrigenSecuestro;
  cantidad: number;
  unidad_codigo: string;
  unidad_nombre?: string;
  valor_estimado_ars: number | null;
  descripcion_detalle: string;
}

export interface ProcedimientoResumen {
  id: number;
  clase_registro: ClaseRegistro;
  fecha_hora: string;
  anio_estadistico: number;
  mes_estadistico: number;
  nro_expediente_acta: string | null;
  dependencia_id: number | null;
  dependencia_nombre?: string | null;
  dependencia_zona?: string | null;
  tipo_procedimiento: TipoProcedimiento;
  tipificacion_id: number | null;
  tipificacion_nombre?: string | null;
  color_pin?: string | null;
  icono?: string | null;
  ley_aplicada: string | null;
  es_evasion_tributaria: boolean;
  localidad_paraje: string | null;
  latitud: number | null;
  longitud: number | null;
  estado_hecho: EstadoHecho;
  observaciones: string | null;
  usuario_carga: string | null;
  creado_en: string;
  tipo_alta?: TipoAltaHecho | null;
  es_procedimiento_denuncia?: boolean;
  jurisdiccion_id?: number | null;
  jurisdiccion_nombre?: string | null;
  unidad_regional?: string | null;
  direccion_hecho?: string | null;
  dia_semana?: string | null;
  franja_horaria?: FranjaHoraria | null;
  lugar_hecho_id?: number | null;
  lugar_hecho_nombre?: string | null;
  detalle_lugar_id?: number | null;
  detalle_lugar_nombre?: string | null;
  resuelto?: boolean | null;
  resuelto_por?: string[];
  delito_id?: number | null;
  delito_nombre?: string | null;
  modus_operandi_id?: number | null;
  modus_operandi_nombre?: string | null;
  vehiculos_utilizados?: string[];
  desc_vehiculos_utilizados?: string | null;
  armas_utilizadas?: string[];
  detalle_arma?: string | null;
  detalle_elementos_sustraidos?: string | null;
  detalle_elementos_secuestrados?: string | null;
  pdf_nombre?: string | null;
  pdf_archivo?: string | null;
  tiene_pdf?: boolean;
  total_allanamientos?: number;
  total_personas?: number;
  total_vehiculos?: number;
  total_animales?: number;
  total_secuestros?: number;
}

export interface ProcedimientoDetalle extends ProcedimientoResumen {
  allanamientos: Allanamiento[];
  personas: PersonaInvolucrada[];
  vehiculos: VehiculoSecuestrado[];
  animales: AnimalInvolucrado[];
  secuestros: SecuestroElemento[];
  elementos_sustraidos: string[];
  victimas: PersonaFicha[];
  denunciantes: PersonaFicha[];
  causantes: CausanteFicha[];
}

export interface CatalogosPayload {
  dependencias: Dependencia[];
  unidades: UnidadMedida[];
  categoriasSecuestro: CategoriaSecuestro[];
  tipificaciones: TipificacionMapa[];
  jurisdicciones: Jurisdiccion[];
  lugaresHecho: OpcionSimple[];
  detallesLugar: OpcionSimple[];
  delitos: DelitoCatalogo[];
  modusOperandi: ModusOperandiCatalogo[];
  elementosSustraidos: ElementoSustraidoCatalogo[];
}

export interface MesColumna {
  key: string;
  anio: number;
  mes: number;
  etiqueta: string;
  nombreLargo: string;
}

export interface FilaMatrizMensual {
  id: string;
  bloque: 'OPERATIVIDAD' | 'ALLANAMIENTOS' | 'PERSONAS' | 'VEHICULOS' | 'ANIMALES' | 'SECUESTROS';
  rubro: string;
  concepto: string;
  origen: string;
  unidad_codigo: string;
  unidad_nombre: string;
  tipo_dato: TipoDatoUnidad;
  valoresMensuales: Record<string, number>;
  total: number;
  procedimientosAsociados?: number;
}

export interface MatrizMensualResponse {
  modoPeriodo: 'CICLO_NOV_OCT' | 'CALENDARIO';
  anioBase: number;
  etiquetaPeriodo: string;
  dependenciaId: number | null;
  dependenciaNombre: string;
  meses: MesColumna[];
  resumenTarjetas: {
    totalProcedimientos: number;
    totalCausas: number;
    totalInfracciones: number;
    totalLey26735: number;
    totalAllanamientosPositivos: number;
    totalPersonasAfectadas: number;
    totalVehiculosSecuestrados: number;
    totalAnimalesSecuestradosRescatados: number;
  };
  filas: FilaMatrizMensual[];
}


// ============================================================================
// ESTADÍSTICA DELICTUAL Y COMPARATIVA (MAPA -> ESTADÍSTICA)
// ============================================================================

export interface ItemEstadistico {
  etiqueta: string;
  cantidad: number;
  porcentaje: number;
  color?: string;
}

export interface DelitoAgrupadoEstadistico extends ItemEstadistico {
  modus: ItemEstadistico[];
}

export interface MencionadoEstadisticoRow {
  id: string;
  procedimiento_id: number;
  nro_expediente_acta: string | null;
  fecha_hora: string;
  delito: string;
  jurisdiccion: string;
  apellido_nombre: string;
  alias: string;
  dni: string;
  edad: number | null;
  sexo: string;
  situacion_procesal: string;
  direccion: string;
  descripcion: string;
}

export interface BloqueEstadisticaDelictual {
  kpis: {
    total: number;
    procedimientos: number;
    hechos: number;
    esclarecidos: number;
    enInvestigacion: number;
    activos: number;
    archivados: number;
    tasaEsclarecimiento: number;
    totalMencionados: number;
    totalElementosSustraidos: number;
  };
  franjaHoraria: ItemEstadistico[];
  lugarHecho: ItemEstadistico[];
  detalleLugar: ItemEstadistico[];
  delitosAgrupados: DelitoAgrupadoEstadistico[];
  delitoModus: ItemEstadistico[];
  armaUtilizada: ItemEstadistico[];
  vehiculoUtilizado: ItemEstadistico[];
  elementosSustraidos: ItemEstadistico[];
  dependencias: ItemEstadistico[];
  regionales?: ItemEstadistico[];
  jurisdicciones: ItemEstadistico[];
  mencionados: {
    total: number;
    porSituacion: ItemEstadistico[];
    porSexo: ItemEstadistico[];
    porRangoEdad: ItemEstadistico[];
    listado: MencionadoEstadisticoRow[];
  };
  evolucionMensual: Array<{
    clave: string;
    label: string;
    proc: number;
    hecho: number;
    total: number;
  }>;
}

export interface EstadisticaDelictualResponse {
  actual: BloqueEstadisticaDelictual;
  comparacion: BloqueEstadisticaDelictual | null;
}
