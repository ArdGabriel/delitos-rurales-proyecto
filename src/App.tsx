import React, { useEffect, useState } from 'react';
import {
  Map as MapIcon,
  FilePlus2,
  ClipboardList,
  BarChart3,
  Settings,
  Shield,
} from 'lucide-react';
import {
  CatalogosPayload,
  ClaseRegistro,
  EstadoHecho,
  ProcedimientoDetalle,
  TipoProcedimiento,
} from './types/domain';
import { api } from './services/api';
import { MapaOperativo } from './components/MapaOperativo';
import { FormularioProcedimiento } from './components/FormularioProcedimiento';
import { LibroRegistroOperativo } from './components/LibroRegistroOperativo';
import { MatrizEstadisticas } from './components/MatrizEstadisticas';
import { AdministracionCatalogos } from './components/AdministracionCatalogos';
import { ModalDetalleProcedimiento } from './components/ModalDetalleProcedimiento';

type ModuloActivo = 'MAPA' | 'CARGA' | 'LIBRO' | 'ESTADISTICAS' | 'CATALOGOS';

export const App: React.FC = () => {
  const [modulo, setModulo] = useState<ModuloActivo>('MAPA');
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState<string>('');
  const [catalogos, setCatalogos] = useState<CatalogosPayload | null>(null);
  const [errorInicial, setErrorInicial] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);

  // Estados compartidos entre módulos
  const [detalleModal, setDetalleModal] = useState<ProcedimientoDetalle | null>(null);
  const [registroEditar, setRegistroEditar] = useState<ProcedimientoDetalle | null>(null);
  const [focoMapa, setFocoMapa] = useState<{ lat: number; lng: number; id?: number } | null>(null);
  const [borradorMapa, setBorradorMapa] = useState<{
    clase_registro: ClaseRegistro;
    fecha_hora: string;
    nro_expediente_acta: string;
    dependencia_id: number | '';
    tipo_procedimiento: TipoProcedimiento;
    tipificacion_id: number | '';
    es_evasion_tributaria: boolean;
    ley_aplicada: string;
    localidad_paraje: string;
    latitud: number;
    longitud: number;
    estado_hecho: EstadoHecho;
    observaciones: string;
    usuario_carga: string;
  } | null>(null);

  const cargarInicial = async () => {
    try {
      const [cfg, cats] = await Promise.all([api.getConfig(), api.getCatalogos()]);
      setGoogleMapsApiKey(cfg.googleMapsApiKey || '');
      setCatalogos(cats);
      setErrorInicial(null);
    } catch (err: any) {
      setErrorInicial(err.message || 'No se pudo conectar con el servidor operativo DGDRyA.');
    }
  };

  useEffect(() => {
    cargarInicial();
  }, []);

  const recargarCatalogos = async () => {
    const cats = await api.getCatalogos();
    setCatalogos(cats);
    setRefreshTrigger((n) => n + 1);
  };

  const notificarCambioDatos = () => {
    setRefreshTrigger((n) => n + 1);
  };

  const abrirDetallePorId = async (id: number) => {
    try {
      const det = await api.obtenerProcedimiento(id);
      setDetalleModal(det);
    } catch (err: any) {
      alert(err.message || 'No se pudo abrir la ficha del registro.');
    }
  };

  const abrirEdicionPorId = async (id: number) => {
    try {
      const det = await api.obtenerProcedimiento(id);
      setRegistroEditar(det);
      setBorradorMapa(null);
      setDetalleModal(null);
      setModulo('CARGA');
    } catch (err: any) {
      alert(err.message || 'No se pudo cargar el registro para edición.');
    }
  };

  if (errorInicial) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white p-6">
        <div className="max-w-md bg-slate-800 border border-slate-700 rounded-lg p-6 space-y-4">
          <h1 className="text-lg font-bold text-red-400">Error de Conexión Operativa</h1>
          <p className="text-sm text-slate-300">{errorInicial}</p>
          <button
            type="button"
            onClick={cargarInicial}
            className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2 rounded"
          >
            Reintentar Conexión
          </button>
        </div>
      </div>
    );
  }

  if (!catalogos) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-slate-200 text-sm">
        Inicializando Sistema Operativo DGDRyA...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-100">
      {/* Barra Superior Institucional Policial */}
      <header className="bg-policial-950 text-white border-b border-slate-800 px-4 h-14 flex items-center justify-between shrink-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded bg-blue-700/90 border border-blue-400/40 flex items-center justify-center shadow-inner shrink-0">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div className="truncate">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm tracking-tight text-white">DGDRyA</span>
              <span className="hidden md:inline text-slate-400 text-xs">|</span>
              <span className="hidden md:inline text-xs font-medium text-slate-200 truncate">
                Dirección General de Delitos Rurales y Ambientales
              </span>
            </div>
            <div className="text-[11px] text-slate-400 leading-none mt-0.5">
              Policía de Tucumán • Registro Operativo, Mapa Delictivo y Estadísticas
            </div>
          </div>
        </div>

        {/* Navegación Principal */}
        <nav className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setModulo('MAPA')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap transition-colors ${
              modulo === 'MAPA'
                ? 'bg-blue-700 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <MapIcon className="w-4 h-4" />
            <span>Mapa Operativo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRegistroEditar(null);
              setModulo('CARGA');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap transition-colors ${
              modulo === 'CARGA'
                ? 'bg-blue-700 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Cargar Procedimiento</span>
          </button>

          <button
            type="button"
            onClick={() => setModulo('LIBRO')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap transition-colors ${
              modulo === 'LIBRO'
                ? 'bg-blue-700 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Libro Operativo</span>
          </button>

          <button
            type="button"
            onClick={() => setModulo('ESTADISTICAS')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap transition-colors ${
              modulo === 'ESTADISTICAS'
                ? 'bg-blue-700 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Estadísticas Mensuales</span>
          </button>

          <button
            type="button"
            onClick={() => setModulo('CATALOGOS')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap transition-colors ${
              modulo === 'CATALOGOS'
                ? 'bg-blue-700 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Catálogos</span>
          </button>
        </nav>
      </header>

      {/* Contenedor Principal de Pantallas */}
      <main className="flex-1 min-h-0 relative">
        {modulo === 'MAPA' && (
          <MapaOperativo
            googleMapsApiKey={googleMapsApiKey}
            catalogos={catalogos}
            focoMapa={focoMapa}
            onLimpiarFocoMapa={() => setFocoMapa(null)}
            onAbrirDetalle={abrirDetallePorId}
            onIrFormularioConBorrador={(borrador) => {
              setRegistroEditar(null);
              setBorradorMapa(borrador);
              setModulo('CARGA');
            }}
            refreshTrigger={refreshTrigger}
            onDatosActualizados={notificarCambioDatos}
          />
        )}

        {modulo === 'CARGA' && (
          <FormularioProcedimiento
            catalogos={catalogos}
            registroEditar={registroEditar}
            borradorMapa={borradorMapa}
            onGuardadoExitoso={() => {
              setRegistroEditar(null);
              setBorradorMapa(null);
              notificarCambioDatos();
            }}
            onCancelarEdicion={() => {
              setRegistroEditar(null);
              setBorradorMapa(null);
            }}
          />
        )}

        {modulo === 'LIBRO' && (
          <LibroRegistroOperativo
            catalogos={catalogos}
            refreshTrigger={refreshTrigger}
            onAbrirDetalle={abrirDetallePorId}
            onEditarRegistro={abrirEdicionPorId}
            onVerEnMapa={(lat, lng, id) => {
              setFocoMapa({ lat, lng, id });
              setModulo('MAPA');
            }}
            onIrNuevoProcedimiento={() => {
              setRegistroEditar(null);
              setBorradorMapa(null);
              setModulo('CARGA');
            }}
          />
        )}

        {modulo === 'ESTADISTICAS' && (
          <MatrizEstadisticas catalogos={catalogos} refreshTrigger={refreshTrigger} />
        )}

        {modulo === 'CATALOGOS' && (
          <AdministracionCatalogos
            catalogos={catalogos}
            onCatalogosActualizados={recargarCatalogos}
          />
        )}
      </main>

      {/* Modal global de Ficha Policial Completa */}
      {detalleModal && (
        <ModalDetalleProcedimiento
          detalle={detalleModal}
          onClose={() => setDetalleModal(null)}
          onEditar={(det) => {
            setDetalleModal(null);
            setRegistroEditar(det);
            setBorradorMapa(null);
            setModulo('CARGA');
          }}
          onCambiarEstado={async (id, nuevoEstado) => {
            const act = await api.cambiarEstadoProcedimiento(id, nuevoEstado);
            setDetalleModal(act);
            notificarCambioDatos();
          }}
          onEliminar={async (id) => {
            await api.eliminarProcedimiento(id);
            setDetalleModal(null);
            notificarCambioDatos();
          }}
          onVerEnMapa={(lat, lng, id) => {
            setFocoMapa({ lat, lng, id });
            setModulo('MAPA');
          }}
        />
      )}
    </div>
  );
};
