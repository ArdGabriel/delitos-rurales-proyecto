import { useCallback, useEffect, useState } from 'react';

export type TemaId = 'escudo' | 'azul-noche' | 'azul-dia';

// Los mismos tres temas que DIGEDROP. `color` es el theme-color; `muestra`, los dos colores del círculo del selector.
export const TEMAS: Array<{ id: TemaId; label: string; color: string; muestra: [string, string] }> = [
  { id: 'escudo', label: 'Escudo DGDRyA', color: '#066828', muestra: ['#066828', '#d5c127'] },
  { id: 'azul-noche', label: 'Azul institucional oscuro', color: '#07111f', muestra: ['#0c1a2e', '#4ea4ff'] },
  { id: 'azul-dia', label: 'Azul institucional claro', color: '#f2f5fa', muestra: ['#ffffff', '#0b4fb3'] },
];

const STORAGE_KEY = 'dgdrya-tema';
const listeners = new Set<(id: TemaId) => void>();

const actual = (): TemaId => {
  const id = document.documentElement.dataset.theme;
  return TEMAS.some((t) => t.id === id) ? (id as TemaId) : 'escudo';
};

function aplicar(id: TemaId) {
  const tema = TEMAS.find((t) => t.id === id) ?? TEMAS[0];
  const root = document.documentElement;
  // Fundido de colores solo durante el cambio, para que los colores no transicionen en el uso normal.
  root.classList.add('theme-changing');
  root.dataset.theme = tema.id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema.color);
  window.setTimeout(() => root.classList.remove('theme-changing'), 260);
  try {
    localStorage.setItem(STORAGE_KEY, tema.id);
  } catch {
    // Sin almacenamiento disponible: el tema dura lo que dure la pestaña.
  }
  listeners.forEach((l) => l(tema.id));
}

export function useTema() {
  const [tema, setTema] = useState<TemaId>(actual);
  useEffect(() => {
    listeners.add(setTema);
    return () => {
      listeners.delete(setTema);
    };
  }, []);
  const cambiar = useCallback((id: TemaId) => aplicar(id), []);
  return { tema, cambiar, temas: TEMAS };
}
