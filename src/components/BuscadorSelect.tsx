import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

export interface ItemBuscable {
  id: number;
  etiqueta: string;
  subtitulo?: string | null;
}

interface Props {
  items: ItemBuscable[];
  value: number | '';
  onChange: (nuevoId: number | '') => void;
  placeholder?: string;
  disabled?: boolean;
}

export const BuscadorSelect: React.FC<Props> = ({
  items,
  value,
  onChange,
  placeholder = 'Buscar o seleccionar…',
  disabled = false,
}) => {
  const [abierto, setAbierto] = useState(false);
  const [filtro, setFiltro] = useState('');
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const seleccionado = useMemo(
    () => items.find((i) => i.id === value) || null,
    [items, value]
  );

  const filtrados = useMemo(() => {
    const q = filtro.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.etiqueta.toLowerCase().includes(q) ||
        (i.subtitulo && i.subtitulo.toLowerCase().includes(q))
    );
  }, [items, filtro]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (abierto) {
      setFiltro('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [abierto]);

  return (
    <div ref={wrapRef} className="combo-wrap">
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-expanded={abierto}
        onClick={() => !disabled && setAbierto((v) => !v)}
        onKeyDown={(e) => {
          if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setAbierto((v) => !v);
          }
        }}
        className={`combo-trigger${seleccionado ? '' : ' placeholder'}`}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {seleccionado ? seleccionado.etiqueta : placeholder}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {seleccionado && !disabled && (
            <button
              type="button"
              className="btn ghost icon sm"
              style={{ width: 24, minHeight: 24 }}
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              aria-label="Limpiar selección"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </div>

      {abierto && (
        <div className="combo-menu">
          <div className="combo-search">
            <Search size={15} aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder="Escribí para filtrar…"
            />
          </div>
          <ul className="combo-list">
            {filtrados.length === 0 ? (
              <li className="combo-item" style={{ cursor: 'default', opacity: 0.7 }}>
                Sin coincidencias
              </li>
            ) : (
              filtrados.map((item) => (
                <li
                  key={item.id}
                  onClick={() => {
                    onChange(item.id);
                    setAbierto(false);
                  }}
                  className={`combo-item${item.id === value ? ' selected' : ''}`}
                >
                  <span>{item.etiqueta}</span>
                  {item.subtitulo && <small>{item.subtitulo}</small>}
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
