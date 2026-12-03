import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { CatalogosPayload } from '../types/domain';
import {
  FiltrosInicialesEstadistica,
  TableroEstadisticaDelictual,
} from './TableroEstadisticaDelictual';
import { Modal } from './Motion';

interface Props {
  catalogos: CatalogosPayload;
  filtrosIniciales?: FiltrosInicialesEstadistica;
  refreshTrigger?: number;
  onClose: () => void;
}

export const PanelAnalisisEstadistico: React.FC<Props> = ({
  catalogos,
  filtrosIniciales,
  refreshTrigger = 0,
  onClose,
}) => {
  return (
    <Modal onClose={onClose} labelledBy="analisis-titulo" maxWidth={1260}>
      <div className="wizard-shell" style={{ maxHeight: 'calc(100dvh - 32px)' }}>
        <div className="wizard-head">
          <div className="wizard-head-main" style={{ paddingBottom: 14 }}>
            <div className="wizard-head-title">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="tag accent">
                  <Sparkles size={13} aria-hidden="true" />
                  Centro de Inteligencia y Estadística
                </span>
                {filtrosIniciales?.etiquetaZona && (
                  <span className="tag">{filtrosIniciales.etiquetaZona}</span>
                )}
              </div>
              <h2 id="analisis-titulo" style={{ marginTop: 6 }}>
                Estadística delictual, comparador de períodos e Informe PDF
              </h2>
              <p>
                Alimentado en tiempo real por los hechos y procedimientos cargados en el mapa (franja horaria, lugar, delito y modus operandi, armas, vehículos, sustraídos y mencionados).
              </p>
            </div>

            <button
              type="button"
              className="btn ghost icon"
              onClick={onClose}
              aria-label="Cerrar análisis estadístico"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="wizard-body">
          <div style={{ maxWidth: 1180, margin: '0 auto' }}>
            <TableroEstadisticaDelictual
              catalogos={catalogos}
              refreshTrigger={refreshTrigger}
              filtrosIniciales={filtrosIniciales}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
};
