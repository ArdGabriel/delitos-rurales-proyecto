export type ClaseRegistro = 'PROCEDIMIENTO' | 'HECHO_DENUNCIADO';
export type TipoProcedimiento = 'CAUSA' | 'INFRACCION';
export type EstadoHecho = 'ACTIVO' | 'EN_INVESTIGACION' | 'ESCLARECIDO' | 'ARCHIVADO';
export type TipoDatoUnidad = 'ENTERO' | 'DECIMAL';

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

export interface Allanamiento {
  id?: number;
  procedimiento_id?: number;
  resultado: ResultadoAllanamiento;
  domicilio_zona: string;
  latitud: number | null;
  longitud: number | null;
  juzgado_interviniente: string;
  observaciones: string;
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
}

export interface CatalogosPayload {
  dependencias: Dependencia[];
  unidades: UnidadMedida[];
  categoriasSecuestro: CategoriaSecuestro[];
  tipificaciones: TipificacionMapa[];
}

export interface MesColumna {
  key: string;       // Ej: "2026-11"
  anio: number;
  mes: number;
  etiqueta: string;  // Ej: "NOV 25" o "ENE"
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
  valoresMensuales: Record<string, number>; // key = "YYYY-MM"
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
