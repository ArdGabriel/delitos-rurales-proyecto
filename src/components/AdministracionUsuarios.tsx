import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Power,
  RefreshCw,
  Wand2,
  XCircle,
} from 'lucide-react';
import { CatalogosPayload } from '../types/domain';
import { api, SolicitudRecuperacionClave, UsuarioAdmin } from '../services/api';
import { ModalPassword } from './ModalPassword';

interface Props {
  catalogos: CatalogosPayload;
  usuarioActualId: number;
  onAviso: (texto: string, tipo?: 'ok' | 'error') => void;
  onApiKeyActualizada?: () => Promise<void> | void;
  onSolicitudesActualizadas?: () => Promise<void> | void;
}

function generarClaveInicial(): string {
  const set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const arr = new Uint32Array(9);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => set[n % set.length]).join('') + '@9';
}

export const AdministracionUsuarios: React.FC<Props> = ({
  catalogos,
  usuarioActualId,
  onAviso,
  onSolicitudesActualizadas,
}) => {
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([]);
  const [solicitudes, setSolicitudes] = useState<SolicitudRecuperacionClave[]>([]);
  const [verHistorialSolicitudes, setVerHistorialSolicitudes] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetUsuario, setResetUsuario] = useState<UsuarioAdmin | null>(null);
  const [solicitudResolver, setSolicitudResolver] = useState<SolicitudRecuperacionClave | null>(null);

  const [username, setUsername] = useState('');
  const [nombre, setNombre] = useState('');
  const [jerarquia, setJerarquia] = useState('');
  const [depId, setDepId] = useState<string>('');
  const [rol, setRol] = useState<'ADMIN' | 'USUARIO'>('USUARIO');
  const [password, setPassword] = useState('');
  const [verPasswordAlta, setVerPasswordAlta] = useState(false);

  const cargar = async () => {
    try {
      const [u, sols] = await Promise.all([api.listarUsuarios(), api.listarSolicitudesClave()]);
      setUsuarios(u);
      setSolicitudes(sols);
    } catch (e: any) {
      setError(e.message || 'No se pudo cargar la administración de usuarios.');
    }
  };

  useEffect(() => {
    cargar();
  }, []);

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.crearUsuario({
        username,
        nombre_completo: nombre,
        jerarquia_cargo: jerarquia,
        dependencia_id: depId ? Number(depId) : null,
        password,
        rol,
      });
      setUsername('');
      setNombre('');
      setJerarquia('');
      setPassword('');
      setDepId('');
      setRol('USUARIO');
      setVerPasswordAlta(false);
      onAviso('Usuario creado correctamente');
      await cargar();
    } catch (err: any) {
      setError(err.message || 'No se pudo crear el usuario.');
    }
  };

  const patch = async (
    id: number,
    data: Parameters<typeof api.actualizarUsuario>[1],
    mensajeExito: string
  ) => {
    try {
      await api.actualizarUsuario(id, data);
      onAviso(mensajeExito);
      await cargar();
    } catch (err: any) {
      onAviso(err.message || 'No se pudo actualizar el usuario.', 'error');
    }
  };

  const descartarSolicitud = async (sol: SolicitudRecuperacionClave) => {
    try {
      await api.descartarSolicitudClave(sol.id);
      onAviso(`Solicitud ${sol.codigo} cerrada`);
      await cargar();
      await onSolicitudesActualizadas?.();
    } catch (err: any) {
      onAviso(err.message || 'No se pudo descartar la solicitud.', 'error');
    }
  };

  const pendientes = solicitudes.filter((s) => s.estado === 'PENDIENTE');
  const solicitudesVisibles = verHistorialSolicitudes ? solicitudes : pendientes;

  return (
    <div className="page-stack">
      <div className="page-title">
        <div>
          <h1>Usuarios, accesos y recuperación de claves</h1>
          <p>
            Alta de cuentas policiales, asignación de roles (Admin u Operador), dependencias y atención de solicitudes de contraseña olvidada.
          </p>
        </div>
        <div className="actions">
          <button type="button" className="btn sm" onClick={cargar}>
            <RefreshCw size={15} aria-hidden="true" />
            Actualizar bandeja
          </button>
        </div>
      </div>

      {error && (
        <div className="error-box" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* BANDEJA DE SOLICITUDES DE RECUPERACIÓN DE CONTRASEÑA */}
      {(pendientes.length > 0 || solicitudes.length > 0) && (
        <section
          className="panel flush"
          style={
            pendientes.length > 0
              ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 1px var(--accent-line)' }
              : undefined
          }
        >
          <div className="panel-heading">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <BellRing size={18} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h2>Solicitudes de recuperación de contraseña</h2>
                  <span className={`tag ${pendientes.length > 0 ? 'warn' : 'ok'}`}>
                    {pendientes.length > 0 ? `${pendientes.length} pendiente(s)` : 'Al día'}
                  </span>
                </div>
                <p>
                  Pedidos enviados desde la pantalla de Login por operadores que olvidaron su clave.
                </p>
              </div>
            </div>

            {solicitudes.length > pendientes.length && (
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => setVerHistorialSolicitudes((v) => !v)}
              >
                {verHistorialSolicitudes
                  ? 'Ver solo pendientes'
                  : `Ver historial (${solicitudes.length})`}
              </button>
            )}
          </div>

          {solicitudesVisibles.length === 0 ? (
            <div style={{ padding: '14px 18px', fontSize: '0.86rem', color: 'var(--text-2)' }}>
              No hay solicitudes pendientes en este momento. Pulsá &ldquo;Ver historial&rdquo; para revisar las anteriores.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Código / Fecha</th>
                    <th>Usuario solicitante</th>
                    <th>Contacto / Nota</th>
                    <th>Estado</th>
                    <th className="num">Acción del Administrador</th>
                  </tr>
                </thead>
                <tbody>
                  {solicitudesVisibles.map((s) => {
                    const cuentaExiste = Boolean(s.usuario_id || s.usuario_username);
                    return (
                      <tr key={s.id}>
                        <td>
                          <span className="cell-strong">{s.codigo}</span>
                          <span className="cell-secondary">{s.creado_en}</span>
                        </td>
                        <td>
                          {cuentaExiste ? (
                            <>
                              <span className="cell-strong">
                                {s.nombre_completo || s.username_ingresado}
                              </span>
                              <span className="cell-secondary">
                                @{s.usuario_username || s.username_ingresado}
                                {s.jerarquia_cargo ? ` · ${s.jerarquia_cargo}` : ''}
                                {s.dependencia_nombre ? ` · ${s.dependencia_nombre}` : ''}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="cell-strong">{s.username_ingresado}</span>
                              <span className="cell-secondary" style={{ color: 'var(--danger)' }}>
                                Usuario no encontrado en la base (verificar nombre o crear cuenta)
                              </span>
                            </>
                          )}
                        </td>
                        <td>{s.nota_contacto || '—'}</td>
                        <td>
                          {s.estado === 'PENDIENTE' ? (
                            <span className="tag warn">
                              <Clock size={12} aria-hidden="true" /> Pendiente
                            </span>
                          ) : s.estado === 'RESUELTA' ? (
                            <div>
                              <span className="tag ok">
                                <CheckCircle2 size={12} aria-hidden="true" /> Restablecida
                              </span>
                              {s.resuelto_en && (
                                <span className="cell-secondary">{s.resuelto_en}</span>
                              )}
                            </div>
                          ) : (
                            <span className="tag">Cerrada</span>
                          )}
                        </td>
                        <td className="num">
                          {s.estado === 'PENDIENTE' ? (
                            <div className="row-actions">
                              {cuentaExiste && (
                                <button
                                  type="button"
                                  className="btn primary sm"
                                  onClick={() => setSolicitudResolver(s)}
                                >
                                  <KeyRound size={14} aria-hidden="true" />
                                  Asignar nueva clave
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() => descartarSolicitud(s)}
                                title="Cerrar solicitud sin cambios"
                              >
                                <XCircle size={14} aria-hidden="true" />
                                Descartar
                              </button>
                            </div>
                          ) : (
                            <span className="cell-secondary">{s.resuelta_por || '—'}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <div className="catalogo-grid">
        <form onSubmit={crear} className="panel panel-form">
          <h2>Nuevo usuario</h2>
          <label className="field">
            <span className="field-label">
              Usuario o correo<span className="req">*</span>
            </span>
            <input
              type="text"
              required
              placeholder="jperez o correo@dominio.com"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">
              Apellido y nombre<span className="req">*</span>
            </span>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Jerarquía o cargo</span>
            <input
              type="text"
              placeholder="Ej.: Subcomisario"
              value={jerarquia}
              onChange={(e) => setJerarquia(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Dependencia asignada</span>
            <select value={depId} onChange={(e) => setDepId(e.target.value)}>
              <option value="">Sin dependencia específica</option>
              {catalogos.dependencias
                .filter((d) => d.activa)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombre}
                  </option>
                ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Rol en el sistema</span>
            <select
              value={rol}
              onChange={(e) => setRol(e.target.value as 'ADMIN' | 'USUARIO')}
            >
              <option value="USUARIO">Operador (Registrar datos, visualizar e informes PDF)</option>
              <option value="ADMIN">Administrador (Supervisión general y control total)</option>
            </select>
            <span className="field-hint">
              {rol === 'USUARIO'
                ? 'Puede registrar hechos/procedimientos, consultar Mapa y Libro y emitir Informes Estadísticos PDF.'
                : 'Supervisa cargas de operadores, edita/elimina registros, gestiona Elementos Sustraídos, Catálogos y Usuarios.'}
            </span>
          </label>

          <div className="field">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <label className="field-label" htmlFor="alta-user-pwd">
                Contraseña inicial (mín. 8)<span className="req">*</span>
              </label>
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  setPassword(generarClaveInicial());
                  setVerPasswordAlta(true);
                }}
              >
                <Wand2 size={13} aria-hidden="true" />
                Generar
              </button>
            </div>
            <div className="field-with-plus">
              <input
                id="alta-user-pwd"
                type={verPasswordAlta ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                className="btn sm"
                onClick={() => setVerPasswordAlta((v) => !v)}
                aria-label={verPasswordAlta ? 'Ocultar contraseña' : 'Ver contraseña'}
                title={verPasswordAlta ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                {verPasswordAlta ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                <span>{verPasswordAlta ? 'Ocultar' : 'Ver'}</span>
              </button>
            </div>
          </div>

          <button type="submit" className="btn primary">
            <Plus size={16} aria-hidden="true" />
            Crear usuario
          </button>
        </form>

        <div style={{ display: 'grid', gap: 20, minWidth: 0 }}>
          <div className="panel flush">
            <div className="table-wrap catalogo-tabla">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Usuario</th>
                    <th>Dependencia</th>
                    <th>Rol</th>
                    <th>Estado</th>
                    <th className="num">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {usuarios.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <span className="cell-strong">{u.nombre_completo}</span>
                        <span className="cell-secondary">
                          @{u.username}
                          {u.jerarquia_cargo ? ` · ${u.jerarquia_cargo}` : ''}
                        </span>
                      </td>
                      <td>
                        <select
                          aria-label={`Dependencia de ${u.nombre_completo}`}
                          value={u.dependencia_id ?? ''}
                          onChange={(e) =>
                            patch(
                              u.id,
                              { dependencia_id: e.target.value ? Number(e.target.value) : null },
                              'Dependencia actualizada'
                            )
                          }
                        >
                          <option value="">Sin dependencia</option>
                          {catalogos.dependencias.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.nombre}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          aria-label={`Rol de ${u.nombre_completo}`}
                          value={u.rol}
                          onChange={(e) =>
                            patch(
                              u.id,
                              { rol: e.target.value as 'ADMIN' | 'USUARIO' },
                              'Rol actualizado'
                            )
                          }
                        >
                          <option value="USUARIO">Usuario</option>
                          <option value="ADMIN">Admin</option>
                        </select>
                      </td>
                      <td>
                        <span className={`status ${u.activo ? 'ok' : 'muted'}`}>
                          {u.activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="num">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => setResetUsuario(u)}
                          >
                            <KeyRound size={14} aria-hidden="true" />
                            Clave
                          </button>
                          <button
                            type="button"
                            className="btn sm"
                            disabled={u.id === usuarioActualId}
                            onClick={() =>
                              patch(
                                u.id,
                                { activo: !u.activo },
                                u.activo ? 'Usuario desactivado' : 'Usuario activado'
                              )
                            }
                          >
                            <Power size={14} aria-hidden="true" />
                            {u.activo ? 'Desactivar' : 'Activar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {resetUsuario && (
        <ModalPassword
          titulo="Cambiar contraseña de usuario"
          subtitulo={`${resetUsuario.nombre_completo} (@${resetUsuario.username})`}
          onCerrar={() => setResetUsuario(null)}
          onConfirmar={async (_a, nueva) => {
            await api.resetPasswordUsuario(resetUsuario.id, nueva);
            setResetUsuario(null);
            onAviso(`Contraseña de ${resetUsuario.username} actualizada`);
          }}
        />
      )}

      {solicitudResolver && (
        <ModalPassword
          titulo={`Restablecer clave · ${solicitudResolver.codigo}`}
          subtitulo={`${solicitudResolver.nombre_completo || solicitudResolver.username_ingresado} (@${solicitudResolver.usuario_username || solicitudResolver.username_ingresado})`}
          onCerrar={() => setSolicitudResolver(null)}
          onConfirmar={async (_a, nueva) => {
            await api.resolverSolicitudClave(solicitudResolver.id, nueva);
            const targetName = solicitudResolver.usuario_username || solicitudResolver.username_ingresado;
            setSolicitudResolver(null);
            onAviso(`Nueva clave asignada a ${targetName}. Entregásela al operador para su ingreso.`);
            await cargar();
            await onSolicitudesActualizadas?.();
          }}
        />
      )}
    </div>
  );
};
