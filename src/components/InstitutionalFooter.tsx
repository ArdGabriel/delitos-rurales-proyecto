import React from 'react';

export const InstitutionalFooter: React.FC = () => (
  <footer className="institutional-footer" aria-label="Institución">
    <div className="footer-unit">
      <img
        src="/escudo-dgdrya.webp"
        onError={(e) => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = '/escudo-dgdrya.png';
        }}
        alt=""
        width={46}
        height={46}
      />
      <div>
        <strong>Dirección General de Delitos Rurales y Ambientales</strong>
        <span>Policía de Tucumán</span>
      </div>
    </div>
    <div className="footer-system">
      <strong>DGDRyA · Registro Operativo</strong>
      <span>Sistema de uso interno · © {new Date().getFullYear()}</span>
    </div>
  </footer>
);
