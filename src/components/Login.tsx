import React, { useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  EyeOff,
  HelpCircle,
  Info,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  RefreshCw,
  Send,
  ShieldCheck,
  User,
} from 'lucide-react';
import { api, UsuarioSesion } from '../services/api';
import { ThemeSwitcher } from './ThemeSwitcher';
import { easeOut, Morph } from './Motion';

interface Props {
  aviso: string | null;
  onIngreso: (usuario: UsuarioSesion) => void;
}

const PILARES = [
  {
    icon: MapPin,
    titulo: 'Mapa Delictual GIS',
    detalle: '130 jurisdicciones, geolocalización y calor',
  },
  {
    icon: ClipboardList,
    titulo: 'Libro y Carga Guiada',
    detalle: 'Sumarios, PDFs, víctimas y secuestros',
  },
  {
    icon: BarChart3,
    titulo: 'Centro Estadístico',
    detalle: 'Cuadros dinámicos e informes en PDF',
  },
];

export const Login: React.FC<Props> = ({ aviso, onIngreso }) => {
  const reduce = useReducedMotion();
  const [modoVista, setModoVista] = useState<'LOGIN' | 'RECUPERAR'>('LOGIN');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [capsActivo, setCapsActivo] = useState(false);
  const [campoFoco, setCampoFoco] = useState<'user' | 'pass' | 'rec_user' | 'rec_nota' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [ingresando, setIngresando] = useState(false);
  const [accesoOk, setAccesoOk] = useState(false);

  // Estado de recuperación de contraseña mediante el Administrador
  const [recUsuario, setRecUsuario] = useState('');
  const [recNota, setRecNota] = useState('');
  const [recEnviando, setRecEnviando] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const [recResultado, setRecResultado] = useState<{
    codigo: string;
    estado: 'PENDIENTE' | 'RESUELTA' | 'DESCARTADA';
    mensaje: string;
  } | null>(null);
  const [consultandoEstado, setConsultandoEstado] = useState(false);

  // Parallax suave con el cursor sobre el panel institucional
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 90, damping: 24, mass: 0.6 });
  const smoothY = useSpring(mouseY, { stiffness: 90, damping: 24, mass: 0.6 });
  const parallaxMarkX = useTransform(smoothX, [-0.5, 0.5], [16, -16]);
  const parallaxMarkY = useTransform(smoothY, [-0.5, 0.5], [14, -14]);
  const parallaxOrbX = useTransform(smoothX, [-0.5, 0.5], [-22, 22]);
  const parallaxOrbY = useTransform(smoothY, [-0.5, 0.5], [-18, 18]);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (reduce) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const verificarCaps = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsActivo(e.getModifierState('CapsLock'));
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ingresando || accesoOk) return;
    setIngresando(true);
    setError(null);
    try {
      const { user } = await api.login(username.trim(), password);
      setAccesoOk(true);
      window.setTimeout(() => {
        onIngreso(user);
      }, reduce ? 80 : 380);
    } catch (err: any) {
      setError(err.message || 'No se pudo ingresar. Revisá el usuario y la contraseña.');
      setShakeKey((k) => k + 1);
      setIngresando(false);
    }
  };

  const abrirRecuperacion = () => {
    setError(null);
    setRecError(null);
    setRecResultado(null);
    if (username.trim() && !recUsuario.trim()) {
      setRecUsuario(username.trim());
    }
    setModoVista('RECUPERAR');
  };

  const enviarRecuperacion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recEnviando) return;
    setRecEnviando(true);
    setRecError(null);
    try {
      const r = await api.solicitarRecuperacionClave(recUsuario.trim(), recNota.trim());
      setRecResultado({
        codigo: r.codigo,
        estado: 'PENDIENTE',
        mensaje:
          'Solicitud registrada y enviada a la bandeja del Administrador. Una vez procesada, el Administrador te entregará tu nueva clave de acceso.',
      });
    } catch (err: any) {
      setRecError(err.message || 'No se pudo registrar la solicitud.');
    } finally {
      setRecEnviando(false);
    }
  };

  const verificarEstadoSolicitud = async () => {
    const u = recUsuario.trim();
    if (!u) {
      setRecError('Ingresá tu usuario o correo para consultar el estado.');
      return;
    }
    setConsultandoEstado(true);
    setRecError(null);
    try {
      const est = await api.consultarEstadoRecuperacion(u);
      if (!est.encontrada) {
        setRecError('Aún no hay solicitudes registradas para ese usuario.');
      } else if (est.estado === 'RESUELTA') {
        setRecResultado({
          codigo: est.codigo || 'REC',
          estado: 'RESUELTA',
          mensaje: `El Administrador ya restableció tu contraseña (${est.resuelto_en || 'recientemente'}). Solicitala a tu superior/Admin y volvé al inicio de sesión.`,
        });
      } else if (est.estado === 'DESCARTADA') {
        setRecResultado({
          codigo: est.codigo || 'REC',
          estado: 'DESCARTADA',
          mensaje: 'La solicitud anterior fue cerrada por el Administrador. Si aún necesitás ayuda, podés enviar una nueva.',
        });
      } else {
        setRecResultado({
          codigo: est.codigo || 'REC',
          estado: 'PENDIENTE',
          mensaje: `La solicitud ${est.codigo} sigue PENDIENTE en la bandeja del Administrador (enviada: ${est.creado_en}).`,
        });
      }
    } catch (err: any) {
      setRecError(err.message || 'No se pudo consultar el estado.');
    } finally {
      setConsultandoEstado(false);
    }
  };

  return (
    <div className="login-shell">
      <main className="login-page">
        {/* PANEL IZQUIERDO INSTITUCIONAL CON AMBIENTE TÁCTICO ANIMADO */}
        <section
          className="login-identity"
          aria-label="DGDRyA"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          <div className="login-ambient-grid" aria-hidden="true" />
          <motion.div
            className="login-ambient-orb orb-1"
            aria-hidden="true"
            style={reduce ? undefined : { x: parallaxOrbX, y: parallaxOrbY }}
          />
          <div className="login-ambient-orb orb-2" aria-hidden="true" />

          <motion.div
            className="login-radar-wrap"
            aria-hidden="true"
            style={reduce ? undefined : { x: parallaxMarkX, y: parallaxMarkY }}
          >
            <span className="login-radar-ring ring-1" />
            <span className="login-radar-ring ring-2" />
            <span className="login-radar-ring ring-3" />
            <img
              className="login-identity-mark"
              src="/escudo-dgdrya.webp"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = '/escudo-dgdrya.png';
              }}
              alt=""
            />
          </motion.div>

          <motion.header
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: easeOut }}
          >
            <motion.div
              className="login-header-shield"
              whileHover={reduce ? undefined : { scale: 1.06, rotate: -2 }}
              transition={{ type: 'spring', stiffness: 320, damping: 18 }}
            >
              <img
                src="/escudo-dgdrya.webp"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/escudo-dgdrya.png';
                }}
                alt="Escudo de Delitos Rurales y Ambientales"
                width={72}
                height={72}
              />
            </motion.div>
            <div>
              <div className="login-live-pill">
                <span className="login-live-dot" aria-hidden="true" />
                <span>CONSOLA OPERATIVA · TUCUMÁN</span>
              </div>
              <strong>Policía de Tucumán</strong>
              <span>Dirección General de Delitos Rurales y Ambientales</span>
            </div>
          </motion.header>

          <div className="login-hero-copy">
            <motion.h1
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.52, delay: 0.08, ease: easeOut }}
            >
              Delitos Rurales
              <motion.span
                initial={reduce ? { opacity: 0 } : { opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.55, delay: 0.18, ease: easeOut }}
              >
                y Ambientales
              </motion.span>
            </motion.h1>

            <motion.p
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.24, ease: easeOut }}
              style={{ marginTop: 18 }}
            >
              Plataforma integral de geolocalización delictual, registro de procedimientos, análisis criminal e informes ejecutivos para la conducción operativa.
            </motion.p>
          </div>

          <motion.div
            className="login-pillars"
            initial="hidden"
            animate="visible"
            variants={{
              hidden: {},
              visible: {
                transition: { staggerChildren: reduce ? 0 : 0.09, delayChildren: 0.28 },
              },
            }}
          >
            {PILARES.map((p) => {
              const Icon = p.icon;
              return (
                <motion.div
                  key={p.titulo}
                  className="login-pillar-card"
                  variants={{
                    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 16 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.42, ease: easeOut } },
                  }}
                  whileHover={reduce ? undefined : { y: -4, transition: { duration: 0.18 } }}
                >
                  <span className="login-pillar-icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <div className="login-pillar-copy">
                    <strong>{p.titulo}</strong>
                    <span>{p.detalle}</span>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </section>

        {/* PANEL DERECHO: LOGIN / RECUPERACIÓN DE CONTRASEÑA CON ADMIN */}
        <section className="login-form-side">
          <div className="login-form-bg-glow" aria-hidden="true" />

          <motion.div
            className="login-theme"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.15, ease: easeOut }}
          >
            <ThemeSwitcher />
          </motion.div>

          <motion.div
            className="login-card-frame"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 22, scale: 0.975 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.48, delay: 0.1, ease: easeOut }}
          >
            <AnimatePresence mode="wait">
              {modoVista === 'LOGIN' ? (
                <motion.form
                  key={`login-${shakeKey}`}
                  className={`login-card login-card-modern${accesoOk ? ' is-success' : ''}`}
                  onSubmit={enviar}
                  aria-labelledby="login-title"
                  initial={reduce ? { opacity: 0 } : { opacity: 0, x: -14 }}
                  animate={
                    shakeKey > 0 && !reduce
                      ? { opacity: 1, x: [0, -9, 9, -6, 6, -3, 3, 0] }
                      : { opacity: 1, x: 0 }
                  }
                  exit={reduce ? { opacity: 0 } : { opacity: 0, x: -14 }}
                  transition={{ duration: 0.28, ease: easeOut }}
                >
                  <span className="login-card-shimmer" aria-hidden="true" />

                  <div className="login-badge-head">
                    <motion.div
                      className="login-shield-orb"
                      animate={reduce ? undefined : { y: [0, -4, 0] }}
                      transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
                    >
                      <span className="login-shield-ring" aria-hidden="true" />
                      <img
                        className="brand-mark"
                        src="/escudo-dgdrya.webp"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/escudo-dgdrya.png';
                        }}
                        alt="Escudo DGDRyA"
                      />
                    </motion.div>

                    <div className="login-title-block">
                      <span className="login-security-tag">
                        <ShieldCheck size={13} aria-hidden="true" />
                        Acceso autenticado DGDRyA
                      </span>
                      <h2 id="login-title">Ingresar al sistema</h2>
                      <p>Identificate con tus credenciales operativas.</p>
                    </div>
                  </div>

                  <AnimatePresence mode="sync">
                    {aviso && !error && (
                      <motion.div
                        key="aviso-box"
                        className="notice warn"
                        role="status"
                        initial={{ opacity: 0, y: -6, height: 0 }}
                        animate={{ opacity: 1, y: 0, height: 'auto' }}
                        exit={{ opacity: 0, y: -6, height: 0 }}
                        transition={{ duration: 0.22, ease: easeOut }}
                      >
                        <Info size={18} aria-hidden="true" />
                        <span>{aviso}</span>
                      </motion.div>
                    )}

                    {error && (
                      <motion.div
                        key="error-box"
                        className="error-box"
                        role="alert"
                        initial={{ opacity: 0, y: -6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.98 }}
                        transition={{ duration: 0.22, ease: easeOut }}
                      >
                        <AlertCircle size={18} aria-hidden="true" />
                        <span>{error}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Campo Usuario */}
                  <label className={`field login-field${campoFoco === 'user' ? ' is-focused' : ''}`}>
                    <span className="field-label">Usuario o correo institucional</span>
                    <div className="login-input-wrap">
                      <User size={17} className="login-input-icon" aria-hidden="true" />
                      <input
                        type="text"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder="usuario o correo@..."
                        value={username}
                        onFocus={() => setCampoFoco('user')}
                        onBlur={() => setCampoFoco((c) => (c === 'user' ? null : c))}
                        onChange={(e) => setUsername(e.target.value)}
                        disabled={ingresando || accesoOk}
                        required
                      />
                    </div>
                  </label>

                  {/* Campo Contraseña con botón claro para Ver / Ocultar */}
                  <div className={`field login-field${campoFoco === 'pass' ? ' is-focused' : ''}`}>
                    <div className="login-label-row">
                      <label className="field-label" htmlFor="login-password-input">
                        Contraseña
                      </label>
                      <AnimatePresence>
                        {capsActivo && (
                          <motion.span
                            className="login-caps-badge"
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.9 }}
                            transition={{ duration: 0.15 }}
                          >
                            <KeyRound size={11} aria-hidden="true" />
                            Bloq Mayús activo
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>

                    <div className="login-input-wrap has-toggle">
                      <Lock size={17} className="login-input-icon" aria-hidden="true" />
                      <input
                        id="login-password-input"
                        type={verClave ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="••••••••"
                        value={password}
                        onFocus={() => setCampoFoco('pass')}
                        onBlur={() => {
                          setCampoFoco((c) => (c === 'pass' ? null : c));
                          setCapsActivo(false);
                        }}
                        onKeyUp={verificarCaps}
                        onKeyDown={verificarCaps}
                        onChange={(e) => setPassword(e.target.value)}
                        disabled={ingresando || accesoOk}
                        required
                      />
                      <button
                        type="button"
                        className="login-eye-btn"
                        onClick={() => setVerClave((v) => !v)}
                        aria-label={verClave ? 'Ocultar contraseña' : 'Ver contraseña'}
                        aria-pressed={verClave}
                        title={verClave ? 'Ocultar contraseña' : 'Ver contraseña'}
                      >
                        {verClave ? <EyeOff size={15} /> : <Eye size={15} />}
                        <span>{verClave ? 'Ocultar' : 'Ver'}</span>
                      </button>
                    </div>

                    <div className="login-forgot-row">
                      <button
                        type="button"
                        className="login-forgot-link"
                        onClick={abrirRecuperacion}
                      >
                        <HelpCircle size={14} aria-hidden="true" />
                        ¿Olvidaste tu contraseña? Recuperar mediante el Admin
                      </button>
                    </div>
                  </div>

                  {/* Botón de Ingreso */}
                  <motion.button
                    type="submit"
                    className={`btn primary login-submit-btn${accesoOk ? ' is-granted' : ''}`}
                    disabled={ingresando || accesoOk}
                    whileHover={reduce || ingresando || accesoOk ? undefined : { y: -1.5 }}
                    whileTap={reduce || ingresando || accesoOk ? undefined : { scale: 0.985 }}
                  >
                    <span className="login-btn-sheen" aria-hidden="true" />
                    <Morph
                      id={accesoOk ? 'ok' : ingresando ? 'ingresando' : 'ingresar'}
                      className="button-label"
                    >
                      {accesoOk ? (
                        <>
                          <CheckCircle2 size={18} aria-hidden="true" />
                          Acceso concedido…
                        </>
                      ) : ingresando ? (
                        <>
                          <Loader2 size={18} className="login-spin" aria-hidden="true" />
                          Verificando credenciales…
                        </>
                      ) : (
                        <>
                          Ingresar al sistema
                          <ArrowRight size={18} className="login-arrow" aria-hidden="true" />
                        </>
                      )}
                    </Morph>
                  </motion.button>
                </motion.form>
              ) : (
                /* FLUJO DE RECUPERACIÓN DE CONTRASEÑA MEDIANTE EL ADMINISTRADOR */
                <motion.form
                  key="recuperar-clave"
                  className="login-card login-card-modern"
                  onSubmit={enviarRecuperacion}
                  aria-labelledby="recuperar-title"
                  initial={reduce ? { opacity: 0 } : { opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, x: 18 }}
                  transition={{ duration: 0.28, ease: easeOut }}
                >
                  <span className="login-card-shimmer" aria-hidden="true" />

                  <div className="login-badge-head">
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => setModoVista('LOGIN')}
                    >
                      <ArrowLeft size={15} aria-hidden="true" />
                      Volver al inicio de sesión
                    </button>

                    <div className="login-title-block">
                      <span className="login-security-tag">
                        <KeyRound size={13} aria-hidden="true" />
                        Asistencia del Administrador
                      </span>
                      <h2 id="recuperar-title">Recuperar contraseña</h2>
                      <p>
                        Enviá una solicitud al Administrador de la DGDRyA para que restablezca tu clave y te asigne una nueva.
                      </p>
                    </div>
                  </div>

                  <AnimatePresence mode="sync">
                    {recError && (
                      <motion.div
                        key="rec-err"
                        className="error-box"
                        role="alert"
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.2 }}
                      >
                        <AlertCircle size={18} aria-hidden="true" />
                        <span>{recError}</span>
                      </motion.div>
                    )}

                    {recResultado && (
                      <motion.div
                        key="rec-ok"
                        className={`notice ${recResultado.estado === 'RESUELTA' ? '' : 'warn'}`}
                        role="status"
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.22 }}
                        style={{ display: 'grid', gap: 6 }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                          {recResultado.estado === 'RESUELTA' ? (
                            <CheckCircle2 size={17} aria-hidden="true" />
                          ) : (
                            <Clock size={17} aria-hidden="true" />
                          )}
                          <span>
                            {recResultado.codigo} ·{' '}
                            {recResultado.estado === 'RESUELTA'
                              ? 'Clave restablecida'
                              : recResultado.estado === 'DESCARTADA'
                                ? 'Solicitud cerrada'
                                : 'Pendiente de aprobación'}
                          </span>
                        </div>
                        <span style={{ fontSize: '0.82rem', lineHeight: 1.45 }}>{recResultado.mensaje}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <label className={`field login-field${campoFoco === 'rec_user' ? ' is-focused' : ''}`}>
                    <span className="field-label">
                      Tu usuario o correo registrado<span className="req">*</span>
                    </span>
                    <div className="login-input-wrap">
                      <User size={17} className="login-input-icon" aria-hidden="true" />
                      <input
                        type="text"
                        required
                        placeholder="Ej.: operador1 o correo@..."
                        value={recUsuario}
                        onFocus={() => setCampoFoco('rec_user')}
                        onBlur={() => setCampoFoco((c) => (c === 'rec_user' ? null : c))}
                        onChange={(e) => setRecUsuario(e.target.value)}
                        disabled={recEnviando}
                      />
                    </div>
                  </label>

                  <label className={`field login-field${campoFoco === 'rec_nota' ? ' is-focused' : ''}`}>
                    <span className="field-label">Dependencia / Teléfono de contacto (opcional)</span>
                    <input
                      type="text"
                      placeholder="Ej.: División Sur · Cel 381-..."
                      value={recNota}
                      onFocus={() => setCampoFoco('rec_nota')}
                      onBlur={() => setCampoFoco((c) => (c === 'rec_nota' ? null : c))}
                      onChange={(e) => setRecNota(e.target.value)}
                      disabled={recEnviando}
                      style={{ minHeight: 42, borderRadius: 11 }}
                    />
                  </label>

                  <div style={{ display: 'grid', gap: 8 }}>
                    <motion.button
                      type="submit"
                      className="btn primary login-submit-btn"
                      disabled={recEnviando}
                      whileHover={reduce || recEnviando ? undefined : { y: -1.5 }}
                      whileTap={reduce || recEnviando ? undefined : { scale: 0.985 }}
                    >
                      <span className="login-btn-sheen" aria-hidden="true" />
                      {recEnviando ? (
                        <>
                          <Loader2 size={17} className="login-spin" aria-hidden="true" />
                          Enviando solicitud…
                        </>
                      ) : (
                        <>
                          <Send size={16} aria-hidden="true" />
                          Solicitar nueva clave al Admin
                        </>
                      )}
                    </motion.button>

                    <button
                      type="button"
                      className="btn sm"
                      onClick={verificarEstadoSolicitud}
                      disabled={consultandoEstado || !recUsuario.trim()}
                      style={{ justifyContent: 'center', minHeight: 38, borderRadius: 10 }}
                    >
                      <RefreshCw size={14} className={consultandoEstado ? 'login-spin' : ''} aria-hidden="true" />
                      Consultar si el Admin ya restableció mi clave
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            <div className="login-side-credit">
              <span>Dirección General de Delitos Rurales y Ambientales · Policía de Tucumán</span>
              <small>Sistema Oficial de Registro Operativo · © {new Date().getFullYear()}</small>
            </div>
          </motion.div>
        </section>
      </main>
    </div>
  );
};
