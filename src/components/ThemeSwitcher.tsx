import React, { useCallback, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { useTema } from '../theme/theme';
import { Popover } from './Motion';

export const ThemeSwitcher: React.FC<{ align?: 'left' | 'right' }> = ({ align = 'right' }) => {
  const { tema, cambiar, temas } = useTema();
  const [abierto, setAbierto] = useState(false);
  const botonRef = useRef<HTMLButtonElement | null>(null);
  const cerrar = useCallback((devolverFoco?: boolean) => {
    setAbierto(false);
    if (devolverFoco === true) botonRef.current?.focus();
  }, []);
  const actual = temas.find((t) => t.id === tema) ?? temas[0];
  return (
    <div className="popover-anchor">
      <button
        ref={botonRef}
        type="button"
        className="btn ghost icon"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label={`Tema: ${actual.label}. Cambiar tema`}
        onClick={() => setAbierto((v) => !v)}
      >
        <Palette size={18} aria-hidden="true" />
      </button>
      <Popover open={abierto} onClose={cerrar} align={align} label="Tema de la interfaz">
        <div className="popover-title">Tema de la interfaz</div>
        {temas.map((t) => (
          <button
            key={t.id}
            type="button"
            role="menuitemradio"
            aria-checked={t.id === tema}
            className="theme-option"
            onClick={() => {
              cambiar(t.id);
              cerrar(true);
            }}
          >
            <span className="theme-swatch" aria-hidden="true">
              <i style={{ background: t.muestra[0] }} />
              <i style={{ background: t.muestra[1] }} />
            </span>
            <span>{t.label}</span>
            {t.id === tema && <Check className="check" size={16} aria-hidden="true" />}
          </button>
        ))}
      </Popover>
    </div>
  );
};
