import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Info } from 'lucide-react';
import { api, UsuarioSesion } from '../services/api';
import { InstitutionalFooter } from './InstitutionalFooter';
import { ThemeSwitcher } from './ThemeSwitcher';
import { Morph } from './Motion';

interface Props {
  aviso: string | null;
  onIngreso: (usuario: UsuarioSesion) => void;
}

export const Login: React.FC<Props> = ({ aviso, onIngreso }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ingresando, setIngresando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setIngresando(true);
    setError(null);
    try {
      const { user } = await api.login(username.trim(), password);
      onIngreso(user);
    } catch (err: any) {
      setError(err.message || 'No se pudo ingresar. Revisá el usuario y la contraseña.');
      setIngresando(false);
    }
  };

  return (
    <div className="login-shell">
      <main className="login-page">
        <section className="login-identity" aria-label="DGDRyA">
          <img className="login-identity-mark" src="/escudo-dgdrya.webp" alt="" aria-hidden="true" />
          <header className="rise" style={{ '--i': 0 } as React.CSSProperties}>
            <img src="/escudo-dgdrya.webp" alt="Escudo de Delitos Rurales y Ambientales" width={72} height={72} />
            <div>
              <strong>Policía de Tucumán</strong>
              <span>Dirección General de Delitos Rurales y Ambientales</span>
            </div>
          </header>
          <div>
            <h1 className="rise" style={{ '--i': 1 } as React.CSSProperties}>
              Delitos Rurales
              <span>y Ambientales</span>
            </h1>
            <p className="rise" style={{ '--i': 2, marginTop: 20 } as React.CSSProperties}>
              Registro de procedimientos y hechos denunciados, mapa delictivo y matriz estadística mensual de la provincia.
            </p>
          </div>
          <div className="login-facts rise" style={{ '--i': 3 } as React.CSSProperties}>
            <div>
              <strong>Mapa</strong>Procedimientos y hechos ubicados
            </div>
            <div>
              <strong>Libro</strong>Registro operativo y fichas
            </div>
            <div>
              <strong>Matriz</strong>Estadística mensual para la jefatura
            </div>
          </div>
        </section>

        <section className="login-form-side">
          <div className="login-theme">
            <ThemeSwitcher />
          </div>
          <form className="login-card" onSubmit={enviar} aria-labelledby="login-title">
            <img className="brand-mark rise" style={{ '--i': 2 } as React.CSSProperties} src="/escudo-dgdrya.webp" alt="" />
            <div className="rise" style={{ '--i': 3 } as React.CSSProperties}>
              <h2 id="login-title">Ingresar al sistema</h2>
              <p>Usá tu usuario de la DGDRyA.</p>
            </div>
            {aviso && !error && (
              <div className="notice warn fade-in" role="status">
                <Info size={18} aria-hidden="true" />
                <span>{aviso}</span>
              </div>
            )}
            {error && (
              <div className="error-box fade-in" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
            <label className="field rise" style={{ '--i': 4 } as React.CSSProperties}>
              <span className="field-label">Usuario</span>
              <input
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </label>
            <label className="field rise" style={{ '--i': 5 } as React.CSSProperties}>
              <span className="field-label">Contraseña</span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            <button type="submit" className="btn primary rise" style={{ '--i': 6 } as React.CSSProperties} disabled={ingresando}>
              <Morph id={ingresando ? 'ingresando' : 'ingresar'} className="button-label">
                {ingresando ? (
                  'Ingresando…'
                ) : (
                  <>
                    Ingresar <ArrowRight size={18} aria-hidden="true" />
                  </>
                )}
              </Morph>
            </button>
          </form>
        </section>
      </main>
      <InstitutionalFooter />
    </div>
  );
};
