import React, { useEffect, useState } from 'react';
import { AlertCircle, Globe, KeyRound, Plus, Power, Save } from 'lucide-react';
import { CatalogosPayload } from '../types/domain';
import { api, UsuarioAdmin } from '../services/api';
import { ModalPassword } from './ModalPassword';

interface Props {
  catalogos: CatalogosPayload;
  usuarioActualId: number;
  onAviso: (texto: string, tipo?: 'ok' | 'error') => void;
  onApiKeyActualizada?: () => Promise<void> | void;
}

export const AdministracionUsuarios: React.FC<Props> = ({
  catalogos,
  usuarioActualId,
  onAviso,
  onApiKeyActualizada,
}) => {
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [resetUsuario, setResetUsuario] = useState<UsuarioAdmin | null>(null);

  const [username, setUsername] = useState('');
  const [nombre, setNombre] = useState('');
  const [jerarquia, setJerarquia] = useState('');
  const [depId, setDepId] = useState<string>('');
  const [rol, setRol] = useState<'ADMIN' | 'USUARIO'>('USUARIO');
  const [password, setPassword] = useState('');

  const [ajustes, setAjustes] = useState<{
    googleMapsConfigurada: boolean;
    googleMapsKeyEnmascarada: string;
    origen: string;
  } | null>(null);
  const [apiKey, setApiKey] = useState('');

  const cargar = async () => {
    try {
      const [u, a] = await Promise.all([api.listarUsuarios(), api.getAjustes()]);
      setUsuarios(u);
      setAjustes(a);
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
      onAviso('Usuario creado');
      cargar();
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
      cargar();
    } catch (err: any) {
      onAviso(err.message || 'No se pudo actualizar el usuario.', 'error');
    }
  };

  const guardarKey = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.guardarGoogleMapsKey(apiKey.trim());
      localStorage.setItem('dgdrya_motor_mapa', apiKey.trim() ? 'GOOGLE' : 'LEAFLET');
      setApiKey('');
      await cargar();
      await onApiKeyActualizada?.();
      onAviso(apiKey.trim() ? 'API Key de Google Maps guardada' : 'API Key de Google Maps eliminada');
    } catch (err: any) {
      onAviso(err.message || 'No se pudo guardar la clave.', 'error');
    }
  };

  return (
    <div className="page-stack">
      <div className="page-title">
        <div>
          <h1>Usuarios y accesos</h1>
          <p>Alta de cuentas policiales, asignación de roles (Admin u Operador), dependencias y reseteo de claves.</p>
        </div>
      </div>

      {error && (
        <div className="error-box" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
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
              <option value="USUARIO">Usuario (Operador)</option>
              <option value="ADMIN">Administrador (Acceso total)</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">
              Contraseña inicial (mín. 8)<span className="req">*</span>
            </span>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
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
    </div>
  );
};
