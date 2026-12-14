import {
  CatalogosPayload,
  DelitoCatalogo,
  ElementoSustraidoCatalogo,
  EstadisticaDelictualResponse,
  EstadoHecho,
  MatrizMensualResponse,
  ModusOperandiCatalogo,
  OpcionSimple,
  ProcedimientoDetalle,
  ProcedimientoResumen,
} from '../types/domain';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !url.includes('/api/auth/')) {
      window.dispatchEvent(new Event('dgdrya:sesion-expirada'));
    }
    throw new Error(data.error || `Error HTTP ${res.status}`);
  }
  return data as T;
}

export interface UsuarioSesion {
  id: number;
  username: string;
  nombre_completo: string;
  jerarquia_cargo: string | null;
  dependencia_id: number | null;
  dependencia_nombre: string | null;
  rol: 'ADMIN' | 'USUARIO';
}

export interface UsuarioAdmin extends UsuarioSesion {
  activo: boolean;
  creado_en: string;
}

export interface SolicitudRecuperacionClave {
  id: number;
  codigo: string;
  username_ingresado: string;
  usuario_id: number | null;
  usuario_username: string | null;
  nombre_completo: string | null;
  jerarquia_cargo: string | null;
  dependencia_nombre: string | null;
  usuario_activo: boolean | null;
  nota_contacto: string;
  estado: 'PENDIENTE' | 'RESUELTA' | 'DESCARTADA';
  resuelta_por: string | null;
  creado_en: string;
  resuelto_en: string | null;
}

export const api = {
  login: (username: string, password: string) =>
    requestJson<{ user: UsuarioSesion }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  me: () => requestJson<{ user: UsuarioSesion }>('/api/auth/me'),
  cambiarPassword: (actual: string, nueva: string) =>
    requestJson('/api/auth/cambiar-password', {
      method: 'POST',
      body: JSON.stringify({ actual, nueva }),
    }),
  solicitarRecuperacionClave: (username: string, nota_contacto?: string) =>
    requestJson<{ ok: boolean; solicitudId: number; codigo: string }>('/api/auth/recuperar-clave', {
      method: 'POST',
      body: JSON.stringify({ username, nota_contacto }),
    }),
  consultarEstadoRecuperacion: (username: string) =>
    requestJson<{
      encontrada: boolean;
      codigo?: string;
      estado?: 'PENDIENTE' | 'RESUELTA' | 'DESCARTADA';
      creado_en?: string;
      resuelto_en?: string | null;
    }>(`/api/auth/estado-recuperacion?username=${encodeURIComponent(username)}`),

  listarUsuarios: () => requestJson<UsuarioAdmin[]>('/api/usuarios'),
  listarSolicitudesClave: () => requestJson<SolicitudRecuperacionClave[]>('/api/usuarios/solicitudes-clave'),
  resolverSolicitudClave: (id: number, password: string) =>
    requestJson<{ ok: boolean }>(`/api/usuarios/solicitudes-clave/${id}/resolver`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  descartarSolicitudClave: (id: number) =>
    requestJson<{ ok: boolean }>(`/api/usuarios/solicitudes-clave/${id}/descartar`, {
      method: 'POST',
    }),
  crearUsuario: (payload: {
    username: string;
    nombre_completo: string;
    jerarquia_cargo?: string;
    dependencia_id?: number | null;
    password: string;
    rol: 'ADMIN' | 'USUARIO';
  }) => requestJson<UsuarioAdmin>('/api/usuarios', { method: 'POST', body: JSON.stringify(payload) }),
  actualizarUsuario: (
    id: number,
    payload: Partial<{
      nombre_completo: string;
      jerarquia_cargo: string | null;
      dependencia_id: number | null;
      rol: 'ADMIN' | 'USUARIO';
      activo: boolean;
    }>
  ) => requestJson<UsuarioAdmin>(`/api/usuarios/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  resetPasswordUsuario: (id: number, password: string) =>
    requestJson(`/api/usuarios/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  getAjustes: () =>
    requestJson<{ googleMapsConfigurada: boolean; googleMapsKeyEnmascarada: string; origen: string }>(
      '/api/ajustes'
    ),
  guardarGoogleMapsKey: (apiKey: string) =>
    requestJson('/api/ajustes/google-maps', { method: 'PUT', body: JSON.stringify({ apiKey }) }),
  getConfig: () =>
    requestJson<{ googleMapsApiKey: string; institucion: string; provincia: string }>('/api/config'),

  getCatalogos: () => requestJson<CatalogosPayload>('/api/catalogos'),

  crearDependencia: (payload: { nombre: string; zona?: string; activa?: boolean }) =>
    requestJson('/api/catalogos/dependencias', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  actualizarDependencia: (id: number, payload: Partial<{ nombre: string; zona: string | null; activa: boolean }>) =>
    requestJson(`/api/catalogos/dependencias/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  crearTipificacion: (payload: { nombre: string; color_pin: string; icono: string; activo?: boolean }) =>
    requestJson('/api/catalogos/tipificaciones', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  actualizarTipificacion: (
    id: number,
    payload: Partial<{ nombre: string; color_pin: string; icono: string; activo: boolean }>
  ) =>
    requestJson(`/api/catalogos/tipificaciones/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  crearCategoriaSecuestro: (payload: {
    rubro: string;
    subcategoria: string;
    permite_origen: boolean;
    unidad_defecto: string;
    activo?: boolean;
  }) =>
    requestJson('/api/catalogos/categorias-secuestro', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  actualizarCategoriaSecuestro: (
    id: number,
    payload: Partial<{
      rubro: string;
      subcategoria: string;
      permite_origen: boolean;
      unidad_defecto: string;
      activo: boolean;
    }>
  ) =>
    requestJson(`/api/catalogos/categorias-secuestro/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  crearUnidadMedida: (payload: { codigo: string; nombre: string; tipo_dato: 'ENTERO' | 'DECIMAL' }) =>
    requestJson('/api/catalogos/unidades', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  crearDetalleLugar: (nombre: string) =>
    requestJson<OpcionSimple>('/api/catalogos/detalles-lugar', {
      method: 'POST',
      body: JSON.stringify({ nombre }),
    }),

  crearDelito: (nombre: string, tipificacion_id?: number | null) =>
    requestJson<DelitoCatalogo>('/api/catalogos/delitos', {
      method: 'POST',
      body: JSON.stringify({ nombre, tipificacion_id }),
    }),

  crearModusOperandi: (delito_id: number, nombre: string) =>
    requestJson<ModusOperandiCatalogo>('/api/catalogos/modus-operandi', {
      method: 'POST',
      body: JSON.stringify({ delito_id, nombre }),
    }),

  crearElementoSustraido: (nombre: string) =>
    requestJson<ElementoSustraidoCatalogo>('/api/catalogos/elementos-sustraidos', {
      method: 'POST',
      body: JSON.stringify({ nombre }),
    }),

  eliminarElementoSustraido: (id: number) =>
    requestJson<{ ok: boolean; id: number; nombre: string }>(`/api/catalogos/elementos-sustraidos/${id}`, {
      method: 'DELETE',
    }),

  subirPdfDenuncia: (nombre: string, base64: string) =>
    requestJson<{ pdf_nombre: string; pdf_archivo: string }>('/api/procedimientos/pdf', {
      method: 'POST',
      body: JSON.stringify({ nombre, base64 }),
    }),

  listarProcedimientos: (filtros?: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    if (filtros) {
      Object.entries(filtros).forEach(([k, v]) => {
        if (v !== undefined && v !== '') {
          qs.set(k, String(v));
        }
      });
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<ProcedimientoResumen[]>(`/api/procedimientos${suffix}`);
  },

  obtenerProcedimiento: (id: number) =>
    requestJson<ProcedimientoDetalle>(`/api/procedimientos/${id}`),

  crearProcedimiento: (payload: any) =>
    requestJson<ProcedimientoDetalle>('/api/procedimientos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  actualizarProcedimiento: (id: number, payload: any) =>
    requestJson<ProcedimientoDetalle>(`/api/procedimientos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  cambiarEstadoProcedimiento: (id: number, estado_hecho: EstadoHecho) =>
    requestJson<ProcedimientoDetalle>(`/api/procedimientos/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ estado_hecho }),
    }),

  eliminarProcedimiento: (id: number) =>
    requestJson<{ ok: boolean; id: number }>(`/api/procedimientos/${id}`, {
      method: 'DELETE',
    }),

  obtenerMatrizMensual: (params: {
    modo: 'CICLO_NOV_OCT' | 'CALENDARIO';
    anio: number;
    dependencia_id?: number | string;
    incluir_sin_movimiento?: boolean;
  }) => {
    const qs = new URLSearchParams();
    qs.set('modo', params.modo);
    qs.set('anio', String(params.anio));
    if (params.dependencia_id) qs.set('dependencia_id', String(params.dependencia_id));
    if (params.incluir_sin_movimiento) qs.set('incluir_sin_movimiento', 'true');
    return requestJson<MatrizMensualResponse>(`/api/estadisticas/matriz?${qs.toString()}`);
  },

  obtenerEstadisticaDelictual: (params?: {
    fecha_desde?: string;
    fecha_hasta?: string;
    comp_desde?: string;
    comp_hasta?: string;
    dependencia_id?: number | string;
    delito_id?: number | string;
    clase_registro?: string;
    unidad_regional?: string;
    jurisdiccion_ids?: string;
    regional_label?: string;
    delito_label?: string;
    franja_label?: string;
    lugar_label?: string;
    arma_label?: string;
    vehiculo_label?: string;
    sustraido_label?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== '') qs.set(k, String(v));
      });
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<EstadisticaDelictualResponse>(`/api/estadisticas/delictual${suffix}`);
  },
};
