import React, { useState } from 'react';
import { AlertCircle, Check, Copy, Eye, EyeOff, KeyRound, Wand2, X } from 'lucide-react';
import { Modal } from './Motion';

interface Props {
  titulo: string;
  subtitulo?: string;
  pedirActual?: boolean;
  onCerrar: () => void;
  onConfirmar: (actual: string, nueva: string) => Promise<void>;
}

function generarClave(): string {
  const set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const arr = new Uint32Array(10);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => set[n % set.length]).join('') + '@7';
}

export const ModalPassword: React.FC<Props> = ({
  titulo,
  subtitulo,
  pedirActual,
  onCerrar,
  onConfirmar,
}) => {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [ver, setVer] = useState(false);
  const [copiada, setCopiada] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const copiarClave = async () => {
    if (!nueva) return;
    try {
      await navigator.clipboard.writeText(nueva);
      setCopiada(true);
      window.setTimeout(() => setCopiada(false), 2000);
    } catch {
      // Fallback silencioso si el navegador bloquea portapapeles
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (nueva.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (nueva !== repetir) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setGuardando(true);
    try {
      await onConfirmar(actual, nueva);
    } catch (err: any) {
      setError(err.message || 'No se pudo cambiar la contraseña.');
      setGuardando(false);
    }
  };

  return (
    <Modal onClose={onCerrar} labelledBy="pwd-modal-title" maxWidth={480}>
      <div className="modal-head">
        <div>
          <h2 id="pwd-modal-title">{titulo}</h2>
          {subtitulo && <p>{subtitulo}</p>}
        </div>
        <button type="button" className="btn ghost icon" onClick={onCerrar} aria-label="Cerrar">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={submit}>
        <div className="modal-body">
          {error && (
            <div className="error-box" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {pedirActual && (
            <label className="field">
              <span className="field-label">
                Contraseña actual<span className="req">*</span>
              </span>
              <input
                type={ver ? 'text' : 'password'}
                required
                value={actual}
                onChange={(e) => setActual(e.target.value)}
                autoComplete="current-password"
              />
            </label>
          )}

          <div className="field">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <label className="field-label" htmlFor="nueva-pwd">
                Nueva contraseña (mín. 8)<span className="req">*</span>
              </label>
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  const c = generarClave();
                  setNueva(c);
                  setRepetir(c);
                  setVer(true);
                }}
              >
                <Wand2 size={14} aria-hidden="true" />
                Generar segura
              </button>
            </div>
            <div className="field-with-plus">
              <input
                id="nueva-pwd"
                type={ver ? 'text' : 'password'}
                required
                minLength={8}
                value={nueva}
                onChange={(e) => setNueva(e.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                className="btn sm"
                onClick={() => setVer((v) => !v)}
                aria-label={ver ? 'Ocultar contraseña' : 'Ver contraseña'}
                title={ver ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                {ver ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                <span>{ver ? 'Ocultar' : 'Ver'}</span>
              </button>
              {nueva.length > 0 && (
                <button
                  type="button"
                  className="btn sm"
                  onClick={copiarClave}
                  title="Copiar contraseña para enviársela al usuario"
                >
                  {copiada ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                  <span>{copiada ? 'Copiada' : 'Copiar'}</span>
                </button>
              )}
            </div>
          </div>

          <label className="field">
            <span className="field-label">
              Repetir nueva contraseña<span className="req">*</span>
            </span>
            <input
              type={ver ? 'text' : 'password'}
              required
              value={repetir}
              onChange={(e) => setRepetir(e.target.value)}
              autoComplete="new-password"
            />
          </label>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn primary" disabled={guardando}>
            <KeyRound size={16} aria-hidden="true" />
            {guardando ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
