import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  BarChart3,
  ClipboardList,
  FilePlus2,
  KeyRound,
  LogOut,
  Map as MapIcon,
  Menu,
  RefreshCw,
  Settings,
  Users,
  X,
} from 'lucide-react';
import {
  CatalogosPayload,
  ProcedimientoDetalle,
} from './types/domain';
import { api, UsuarioSesion } from './services/api';
import { MapaOperativo } from './components/MapaOperativo';
import type { CoordenadasInicialesWizard } from './components/WizardCargaHecho';
import type { FiltrosInicialesEstadistica } from './components/TableroEstadisticaDelictual';
import { ModalDetalleProcedimiento } from './components/ModalDetalleProcedimiento';
import { ModalPassword } from './components/ModalPassword';
import { InstitutionalFooter } from './components/InstitutionalFooter';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { Login } from './components/Login';
import { Aviso, Morph, PageTransition, Toast } from './components/Motion';

const WizardCargaHecho = lazy(() =>
  import('./components/WizardCargaHecho').then((m) => ({ default: m.WizardCargaHecho }))
);
const LibroRegistroOperativo = lazy(() =>
  import('./components/LibroRegistroOperativo').then((m) => ({ default: m.LibroRegistroOperativo }))
);
const MatrizEstadisticas = lazy(() =>
  import('./components/MatrizEstadisticas').then((m) => ({ default: m.MatrizEstadisticas }))
);
const AdministracionCatalogos = lazy(() =>
  import('./components/AdministracionCatalogos').then((m) => ({ default: m.AdministracionCatalogos }))
);
const AdministracionUsuarios = lazy(() =>
  import('./components/AdministracionUsuarios').then((m) => ({ default: m.AdministracionUsuarios }))
);

type ModuloActivo = 'MAPA' | 'CARGA' | 'LIBRO' | 'ESTADISTICAS' | 'CATALOGOS' | 'USUARIOS';

const MODULOS: Array<{ id: ModuloActivo; label: string; seccion: string; icon: typeof MapIcon; soloAdmin?: boolean }> = [
  { id: 'MAPA', label: 'Mapa operativo', seccion: 'Operaciones', icon: MapIcon },
  { id: 'CARGA', label: 'Cargar hecho', seccion: 'Operaciones', icon: FilePlus2 },
  { id: 'LIBRO', label: 'Libro operativo', seccion: 'Operaciones', icon: ClipboardList },
  { id: 'ESTADISTICAS', label: 'Centro estadístico', seccion: 'Análisis', icon: BarChart3 },
  { id: 'CATALOGOS', label: 'Catálogos', seccion: 'Administración', icon: Settings, soloAdmin: true },
  { id: 'USUARIOS', label: 'Usuarios', seccion: 'Administración', icon: Users, soloAdmin: true },
];

const iniciales = (nombre?: string) =>
  (nombre || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

const horaAR = (d: Date | null) =>
  d
    ? new Intl.DateTimeFormat('es-AR', {
        timeZone: 'America/Argentina/Buenos_Aires',
        hour: '2-digit',
        minute: '2-digit',
      }).format(d)
    : '—';

export const App: React.FC = () => {
  // undefined: verificando la sesión; null: sin sesión.
  const [usuario, setUsuario] = useState<UsuarioSesion | null | undefined>(undefined);
  const [avisoLogin, setAvisoLogin] = useState<string | null>(null);

  const [modulo, setModulo] = useState<ModuloActivo>('MAPA');
  const [tabCatalogos, setTabCatalogos] = useState<
    'DEPENDENCIAS' | 'SUSTRAIDOS' | 'TIPIFICACIONES' | 'CATEGORIAS' | 'UNIDADES' | 'GOOGLE_MAPS'
  >('DEPENDENCIAS');
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState<string>(
    ((import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY as string) || ''
  );
  const [catalogos, setCatalogos] = useState<CatalogosPayload | null>(null);
  const [errorInicial, setErrorInicial] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);
  const [actualizando, setActualizando] = useState(false);
  const [sinRespuesta, setSinRespuesta] = useState(false);
  const [ultimaActualizacion, setUltimaActualizacion] = useState<Date | null>(null);
  const [flash, setFlash] = useState(0);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [menuMovil, setMenuMovil] = useState(false);
  const [mostrarModalClave, setMostrarModalClave] = useState(false);

  // Estados compartidos entre módulos
  const [detalleModal, setDetalleModal] = useState<ProcedimientoDetalle | null>(null);
  const [registroEditar, setRegistroEditar] = useState<ProcedimientoDetalle | null>(null);
  const [coordenadasCarga, setCoordenadasCarga] = useState<CoordenadasInicialesWizard | null>(null);
  const [focoMapa, setFocoMapa] = useState<{ lat: number; lng: number; id?: number } | null>(null);
  const [filtrosEstadisticaMapa, setFiltrosEstadisticaMapa] = useState<FiltrosInicialesEstadistica | undefined>(
    undefined
  );
  const [solicitudesClavePendientes, setSolicitudesClavePendientes] = useState<number>(0);

  const sidebarRef = useRef<HTMLElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  const mostrarAviso = useCallback((texto: string, tipo: Aviso['tipo'] = 'ok') => {
    setAviso({ id: Date.now(), texto, tipo });
  }, []);

  const marcarActualizado = () => {
    setUltimaActualizacion((prev) => {
      if (prev) setFlash((n) => n + 1);
      return new Date();
    });
    setSinRespuesta(false);
  };

  const refrescarSolicitudesClave = useCallback(async (rolActual?: string) => {
    if ((rolActual ?? usuario?.rol) !== 'ADMIN') {
      setSolicitudesClavePendientes(0);
      return;
    }
    try {
      const sols = await api.listarSolicitudesClave();
      setSolicitudesClavePendientes(sols.filter((s) => s.estado === 'PENDIENTE').length);
    } catch {
      // Silencioso si no hay conexión momentánea
    }
  }, [usuario?.rol]);

  const cargarInicial = async () => {
    setErrorInicial(null);
    try {
      const [cfg, cats] = await Promise.all([api.getConfig(), api.getCatalogos()]);
      setGoogleMapsApiKey(
        cfg.googleMapsApiKey || ((import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY as string) || ''
      );
      setCatalogos(cats);
      await refrescarSolicitudesClave(usuario?.rol);
      marcarActualizado();
    } catch (err: any) {
      setSinRespuesta(true);
      setErrorInicial(err.message || 'No se pudo conectar con el servidor operativo DGDRyA.');
    }
  };

  useEffect(() => {
    api
      .me()
      .then(({ user }) => setUsuario(user))
      .catch(() => setUsuario(null));
  }, []);

  useEffect(() => {
    if (usuario) {
      cargarInicial();
      // Precarga en segundo plano cuando el dispositivo queda libre para que cambiar de sección sea instantáneo
      const t = window.setTimeout(() => {
        import('./components/WizardCargaHecho').catch(() => {});
        import('./components/LibroRegistroOperativo').catch(() => {});
        import('./components/MatrizEstadisticas').catch(() => {});
      }, 900);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [usuario?.id]);

  useEffect(() => {
    const vencida = () => {
      setUsuario((actual) => {
        if (actual) setAvisoLogin('Tu sesión venció. Ingresá de nuevo para seguir trabajando.');
        return null;
      });
      setCatalogos(null);
      setDetalleModal(null);
      setMostrarModalClave(false);
    };
    window.addEventListener('dgdrya:sesion-expirada', vencida);
    return () => window.removeEventListener('dgdrya:sesion-expirada', vencida);
  }, []);

  useEffect(() => {
    if (usuario && usuario.rol !== 'ADMIN' && (modulo === 'CATALOGOS' || modulo === 'USUARIOS')) {
      setModulo('MAPA');
    }
  }, [usuario, modulo]);

  const salir = async () => {
    try {
      await api.logout();
    } catch {
      // Si el servidor no responde, la sesión local se cierra igual.
    }
    setUsuario(null);
    setAvisoLogin(null);
    setCatalogos(null);
    setModulo('MAPA');
    setDetalleModal(null);
    setRegistroEditar(null);
    setMostrarModalClave(false);
  };

  const recargarCatalogos = async () => {
    const cats = await api.getCatalogos();
    setCatalogos(cats);
    setRefreshTrigger((n) => n + 1);
    marcarActualizado();
  };

  const actualizarTodo = async () => {
    setActualizando(true);
    try {
      await cargarInicial();
      setRefreshTrigger((n) => n + 1);
    } catch (err: any) {
      setSinRespuesta(true);
      mostrarAviso(err.message || 'No se pudo actualizar. Revisá la conexión con el servidor.', 'error');
    } finally {
      setActualizando(false);
    }
  };

  const notificarCambioDatos = () => {
    setRefreshTrigger((n) => n + 1);
    marcarActualizado();
  };

  const abrirDetallePorId = async (id: number) => {
    try {
      const det = await api.obtenerProcedimiento(id);
      setDetalleModal(det);
    } catch (err: any) {
      mostrarAviso(err.message || 'No se pudo abrir la ficha del registro.', 'error');
    }
  };

  const abrirEdicionPorId = async (id: number) => {
    try {
      const det = await api.obtenerProcedimiento(id);
      setRegistroEditar(det);
      setDetalleModal(null);
      setModulo('CARGA');
    } catch (err: any) {
      mostrarAviso(err.message || 'No se pudo cargar el registro para editarlo.', 'error');
    }
  };

  const irA = (id: ModuloActivo) => {
    if (id === 'CARGA') {
      setRegistroEditar(null);
      setCoordenadasCarga(null);
    }
    if (id === 'ESTADISTICAS') {
      setFiltrosEstadisticaMapa(undefined);
    }
    if (id === 'CATALOGOS') {
      setTabCatalogos('DEPENDENCIAS');
    }
    setModulo(id);
    cerrarMenu();
  };

  const cerrarMenu = () => {
    if (!menuMovil) return;
    setMenuMovil(false);
    menuButtonRef.current?.focus();
  };

  useEffect(() => {
    const bp = window.matchMedia('(min-width: 981px)');
    const cambio = (e: MediaQueryListEvent) => {
      if (e.matches) setMenuMovil(false);
    };
    bp.addEventListener('change', cambio);
    return () => bp.removeEventListener('change', cambio);
  }, []);

  useEffect(() => {
    if (!menuMovil) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sidebarRef.current?.querySelector<HTMLElement>('button')?.focus();
    const teclado = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuMovil(false);
        menuButtonRef.current?.focus();
      }
      if (e.key === 'Tab' && sidebarRef.current) {
        const items = Array.from(sidebarRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')).filter(
          (el) => el.offsetParent !== null
        );
        const primero = items[0];
        const ultimo = items[items.length - 1];
        if (e.shiftKey && document.activeElement === primero) {
          e.preventDefault();
          ultimo?.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault();
          primero?.focus();
        }
      }
    };
    window.addEventListener('keydown', teclado);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', teclado);
    };
  }, [menuMovil]);

  if (usuario === undefined) {
    return (
      <div className="center-state" role="status" aria-busy="true">
        <span className="sr-only">Verificando la sesión</span>
        <div className="skeleton" style={{ width: 'min(400px, 90vw)', height: 320 }} />
      </div>
    );
  }

  if (usuario === null) {
    return (
      <Login
        aviso={avisoLogin}
        onIngreso={(u) => {
          setAvisoLogin(null);
          setModulo('MAPA');
          setUsuario(u);
        }}
      />
    );
  }

  const esAdmin = usuario.rol === 'ADMIN';
  const modulosVisibles = MODULOS.filter((m) => !m.soloAdmin || esAdmin);
  const actual = MODULOS.find((m) => m.id === modulo) ?? MODULOS[0];
  const titulo = modulo === 'CARGA' && registroEditar ? `Editar hecho #${registroEditar.id}` : actual.label;
  const estadoConexion = actualizando || (!catalogos && !errorInicial) ? 'loading' : sinRespuesta ? 'down' : 'ok';
  const textoConexion = estadoConexion === 'loading' ? 'Actualizando' : estadoConexion === 'down' ? 'Sin respuesta' : 'Conectado';
  const esMapa = modulo === 'MAPA' && Boolean(catalogos);
  const ocupaViewport = (modulo === 'MAPA' || modulo === 'CARGA') && Boolean(catalogos);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace">
        Saltar al contenido
      </a>
      {menuMovil && <button className="sidebar-backdrop" type="button" aria-label="Cerrar navegación" onClick={cerrarMenu} />}

      <aside
        ref={sidebarRef}
        id="main-navigation"
        className={`sidebar${menuMovil ? ' mobile-open' : ''}`}
        role={menuMovil ? 'dialog' : undefined}
        aria-modal={menuMovil || undefined}
        aria-label="Navegación principal"
      >
        <button className="btn ghost icon sidebar-close" type="button" aria-label="Cerrar menú" onClick={cerrarMenu}>
          <X size={20} />
        </button>
        <button type="button" className="brand" aria-label="DGDRyA, ir al mapa operativo" onClick={() => irA('MAPA')}>
          <img
            className="brand-mark"
            src="/escudo-dgdrya.webp"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/escudo-dgdrya.png';
            }}
            alt=""
            width={56}
            height={56}
          />
          <span className="brand-copy">
            <strong>Dirección General de Delitos Rurales y Ambientales</strong>
            <small>DGDRyA · Registro Operativo</small>
          </span>
        </button>

        <nav aria-label="Secciones del sistema">
          {modulosVisibles.map(({ id, label, seccion, icon: Icon }, idx) => {
            const activo = modulo === id;
            const mostrarSeccion = idx === 0 || modulosVisibles[idx - 1].seccion !== seccion;
            return (
              <React.Fragment key={id}>
                {mostrarSeccion && <div className="nav-section-label">{seccion}</div>}
                <button
                  type="button"
                  className={`nav-link${activo ? ' active' : ''}`}
                  aria-current={activo ? 'page' : undefined}
                  onClick={() => irA(id)}
                >
                  {activo && (
                    <motion.span
                      layoutId="nav-active"
                      className="nav-active-bg"
                      transition={{ type: 'spring', duration: 0.3, bounce: 0 }}
                    />
                  )}
                  <Icon size={18} aria-hidden="true" />
                  <span className="nav-label">{label}</span>
                  {id === 'USUARIOS' && solicitudesClavePendientes > 0 && (
                    <span
                      style={{
                        marginLeft: 'auto',
                        position: 'relative',
                        zIndex: 1,
                        padding: '1px 7px',
                        borderRadius: 999,
                        background: '#eab308',
                        color: '#1a1a1a',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                      }}
                      title={`${solicitudesClavePendientes} solicitud(es) de recuperación de clave pendiente(s)`}
                    >
                      {solicitudesClavePendientes}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-database">
            <span className={`status-dot ${estadoConexion === 'ok' ? '' : estadoConexion}`} aria-hidden="true" />
            <div>
              <strong>Base operativa</strong>
              <span>
                {estadoConexion === 'loading'
                  ? 'Consultando registros…'
                  : estadoConexion === 'down'
                    ? 'Servidor sin respuesta'
                    : 'Datos disponibles'}
              </span>
            </div>
          </div>
          <div className="sidebar-updated">
            <span>Última actualización</span>
            <time key={flash} className={flash ? 'flash' : ''}>
              {horaAR(ultimaActualizacion)}
            </time>
          </div>
        </div>
      </aside>

      <div className="main-panel">
        <header className="topbar">
          <div className="topbar-heading">
            <button
              ref={menuButtonRef}
              className="btn ghost icon mobile-menu-button"
              type="button"
              aria-label="Abrir menú"
              aria-controls="main-navigation"
              aria-expanded={menuMovil}
              onClick={() => setMenuMovil(true)}
            >
              <Menu size={20} />
            </button>
            <img
              className="topbar-mobile-shield"
              src="/escudo-dgdrya.webp"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = '/escudo-dgdrya.png';
              }}
              alt="Escudo DGDRyA"
              width={34}
              height={34}
              onClick={() => irA('MAPA')}
            />
            <div className="topbar-title">
              <small>Policía de Tucumán · DGDRyA</small>
              <strong>
                <Morph id={titulo}>{titulo}</Morph>
              </strong>
            </div>
          </div>
          <div className="topbar-controls">
            <span className="connection-status" role="status" aria-label={textoConexion}>
              <span className={`status-dot ${estadoConexion === 'ok' ? '' : estadoConexion}`} aria-hidden="true" />
              <span className="connection-label">{textoConexion}</span>
            </span>
            {esAdmin && solicitudesClavePendientes > 0 && (
              <button
                type="button"
                className="btn sm"
                onClick={() => irA('USUARIOS')}
                style={{
                  borderColor: 'var(--accent)',
                  background: 'var(--accent-soft)',
                  color: 'var(--accent-text)',
                  fontWeight: 700,
                }}
                title="Ver solicitudes de recuperación de contraseña pendientes"
              >
                <KeyRound size={15} aria-hidden="true" />
                <span>Recuperar clave ({solicitudesClavePendientes})</span>
              </button>
            )}
            <button
              className="btn ghost icon"
              type="button"
              aria-label="Actualizar datos"
              onClick={actualizarTodo}
              disabled={actualizando || !catalogos}
            >
              <RefreshCw size={18} className={actualizando ? 'refreshing' : ''} aria-hidden="true" />
            </button>
            <ThemeSwitcher />
            <div className="topbar-user">
              <span className="avatar" aria-hidden="true">
                {iniciales(usuario.nombre_completo)}
              </span>
              <div>
                <strong>{usuario.nombre_completo}</strong>
                <span>
                  {esAdmin
                    ? `${usuario.jerarquia_cargo ? `${usuario.jerarquia_cargo} · ` : ''}Admin Supervisor`
                    : `${usuario.jerarquia_cargo ? `${usuario.jerarquia_cargo} · ` : ''}Operador (Registro e Informes)`}
                </span>
              </div>
            </div>
            <button
              className="btn ghost"
              type="button"
              onClick={() => setMostrarModalClave(true)}
              aria-label="Cambiar mi contraseña"
              title="Cambiar mi contraseña"
            >
              <KeyRound size={16} aria-hidden="true" />
              <span className="logout-label">Mi clave</span>
            </button>
            <button className="btn ghost" type="button" onClick={salir} aria-label="Salir">
              <LogOut size={17} aria-hidden="true" />
              <span className="logout-label">Salir</span>
            </button>
          </div>
        </header>

        <main className={`page-content${ocupaViewport ? ' is-map' : ''}`} id="workspace" tabIndex={-1}>
          {errorInicial ? (
            <div className="page-stack">
              <div className="error-box" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>
                  <strong>No se pudo conectar con el servidor operativo.</strong> {errorInicial}
                </span>
                <button type="button" className="btn sm" onClick={cargarInicial}>
                  Reintentar
                </button>
              </div>
            </div>
          ) : !catalogos ? (
            <div className="skeleton-page" role="status" aria-busy="true">
              <span className="sr-only">Cargando catálogos y configuración</span>
              <div className="skeleton skeleton-title" />
              <div className="skeleton skeleton-band" />
              <div className="skeleton skeleton-block" />
            </div>
          ) : (
            <PageTransition id={modulo}>
              <Suspense
                fallback={
                  <div className="skeleton-page" role="status" aria-busy="true">
                    <div className="skeleton skeleton-title" />
                    <div className="skeleton skeleton-band" />
                    <div className="skeleton skeleton-block" />
                  </div>
                }
              >
                {modulo === 'MAPA' && (
                  <MapaOperativo
                    catalogos={catalogos}
                    esAdmin={esAdmin}
                    focoMapa={focoMapa}
                    onLimpiarFocoMapa={() => setFocoMapa(null)}
                    onAbrirDetalle={abrirDetallePorId}
                    onIrACargaConPunto={(coords) => {
                      setRegistroEditar(null);
                      setCoordenadasCarga(coords || null);
                      setModulo('CARGA');
                    }}
                    onIrAEstadisticas={(filtros) => {
                      setFiltrosEstadisticaMapa(filtros);
                      setModulo('ESTADISTICAS');
                    }}
                    refreshTrigger={refreshTrigger}
                    onDatosActualizados={notificarCambioDatos}
                    onAviso={mostrarAviso}
                  />
                )}

                {modulo === 'CARGA' && (
                  <WizardCargaHecho
                    catalogos={catalogos}
                    esAdmin={esAdmin}
                    coordenadasIniciales={coordenadasCarga}
                    registroEditar={registroEditar}
                    usuarioDependenciaId={usuario.dependencia_id}
                    onGuardado={(creado) => {
                      setRegistroEditar(null);
                      setCoordenadasCarga(null);
                      notificarCambioDatos();
                      if (creado.latitud !== null && creado.longitud !== null) {
                        setFocoMapa({ lat: creado.latitud, lng: creado.longitud, id: creado.id });
                      }
                      setModulo('MAPA');
                    }}
                    onCancelar={() => {
                      setRegistroEditar(null);
                      setCoordenadasCarga(null);
                      setModulo('MAPA');
                    }}
                    onRecargarCatalogos={recargarCatalogos}
                    onAviso={mostrarAviso}
                  />
                )}

                {modulo === 'LIBRO' && (
                  <LibroRegistroOperativo
                    catalogos={catalogos}
                    esAdmin={esAdmin}
                    refreshTrigger={refreshTrigger}
                    onAbrirDetalle={abrirDetallePorId}
                    onEditarRegistro={abrirEdicionPorId}
                    onVerEnMapa={(lat, lng, id) => {
                      setFocoMapa({ lat, lng, id });
                      setModulo('MAPA');
                    }}
                    onIrNuevoProcedimiento={() => irA('CARGA')}
                  />
                )}

                {modulo === 'ESTADISTICAS' && (
                  <MatrizEstadisticas
                    catalogos={catalogos}
                    refreshTrigger={refreshTrigger}
                    filtrosIniciales={filtrosEstadisticaMapa}
                  />
                )}

                {modulo === 'CATALOGOS' && esAdmin && (
                  <AdministracionCatalogos
                    catalogos={catalogos}
                    tabInicial={tabCatalogos}
                    onCatalogosActualizados={recargarCatalogos}
                    onApiKeyActualizada={cargarInicial}
                    onAviso={mostrarAviso}
                  />
                )}

                {modulo === 'USUARIOS' && esAdmin && (
                  <AdministracionUsuarios
                    catalogos={catalogos}
                    usuarioActualId={usuario.id}
                    onApiKeyActualizada={cargarInicial}
                    onSolicitudesActualizadas={() => refrescarSolicitudesClave('ADMIN')}
                    onAviso={mostrarAviso}
                  />
                )}
              </Suspense>
            </PageTransition>
          )}
        </main>
        {!esMapa && modulo !== 'CARGA' && <InstitutionalFooter />}

        {/* Barra de navegación inferior nativa para celulares */}
        <nav className="mobile-bottom-nav" aria-label="Acceso rápido móvil">
          {(
            [
              { id: 'MAPA' as ModuloActivo, corto: 'Mapa', icon: MapIcon },
              { id: 'CARGA' as ModuloActivo, corto: 'Cargar', icon: FilePlus2 },
              { id: 'LIBRO' as ModuloActivo, corto: 'Libro', icon: ClipboardList },
              { id: 'ESTADISTICAS' as ModuloActivo, corto: 'Estadística', icon: BarChart3 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const activo = modulo === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`mobile-nav-item${activo ? ' active' : ''}`}
                aria-current={activo ? 'page' : undefined}
                onClick={() => irA(item.id)}
              >
                {activo && (
                  <motion.span
                    layoutId="mobile-bottom-pill"
                    className="mobile-nav-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <Icon size={19} aria-hidden="true" />
                <span>{item.corto}</span>
              </button>
            );
          })}
          <button
            type="button"
            className={`mobile-nav-item${menuMovil ? ' active' : ''}`}
            onClick={() => setMenuMovil(true)}
            aria-label="Abrir menú completo"
          >
            <Menu size={19} aria-hidden="true" />
            <span>Menú</span>
          </button>
        </nav>
      </div>

      {/* Ficha completa del registro */}
      {detalleModal && (
        <ModalDetalleProcedimiento
          detalle={detalleModal}
          esAdmin={esAdmin}
          onClose={() => setDetalleModal(null)}
          onEditar={(det) => {
            setDetalleModal(null);
            setRegistroEditar(det);
            setModulo('CARGA');
          }}
          onCambiarEstado={async (id, nuevoEstado) => {
            const act = await api.cambiarEstadoProcedimiento(id, nuevoEstado);
            setDetalleModal(act);
            notificarCambioDatos();
          }}
          onEliminar={
            esAdmin
              ? async (id) => {
                  await api.eliminarProcedimiento(id);
                  setDetalleModal(null);
                  notificarCambioDatos();
                  mostrarAviso('Registro eliminado');
                }
              : undefined
          }
          onVerEnMapa={(lat, lng, id) => {
            setFocoMapa({ lat, lng, id });
            setModulo('MAPA');
          }}
        />
      )}

      {/* Modal de cambio de contraseña propia */}
      {mostrarModalClave && (
        <ModalPassword
          titulo="Cambiar mi contraseña"
          subtitulo={`Cuenta: ${usuario.username}`}
          pedirActual
          onCerrar={() => setMostrarModalClave(false)}
          onConfirmar={async (actual, nueva) => {
            await api.cambiarPassword(actual, nueva);
            setMostrarModalClave(false);
            mostrarAviso('Contraseña actualizada correctamente');
          }}
        />
      )}

      <Toast aviso={aviso} />
    </div>
  );
};
