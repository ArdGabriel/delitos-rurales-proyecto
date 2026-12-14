import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Minus, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { CatalogosPayload, PersonaFicha, SexoPersona } from '../../types/domain';
import { api } from '../../services/api';

// ============================================================================
// PASO 3 — ELEMENTOS SUSTRAÍDOS
// ============================================================================

interface PropsPaso3 {
  catalogos: CatalogosPayload;
  esAdmin?: boolean;
  elementosSeleccionados: string[];
  detalleSustraidos: string;
  onChange: (nuevosElementos: string[], nuevoDetalle: string) => void;
  onRecargarCatalogos: () => Promise<void>;
}

export const Paso3ElementosSustraidos: React.FC<PropsPaso3> = ({
  catalogos,
  esAdmin = false,
  elementosSeleccionados,
  detalleSustraidos,
  onChange,
  onRecargarCatalogos,
}) => {
  const [busqueda, setBusqueda] = useState('');
  const [personalizado, setPersonalizado] = useState('');
  const [eliminandoId, setEliminandoId] = useState<number | null>(null);

  const mapaCatalogoPorNombre = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of catalogos.elementosSustraidos) {
      m.set(e.nombre, e.id);
    }
    return m;
  }, [catalogos.elementosSustraidos]);

  const listaOpciones = useMemo(() => {
    const nombres = new Set<string>(catalogos.elementosSustraidos.map((e) => e.nombre));
    for (const sel of elementosSeleccionados) nombres.add(sel);
    const ordenados = Array.from(nombres).sort((a, b) => a.localeCompare(b, 'es'));
    const q = busqueda.trim().toLowerCase();
    if (!q) return ordenados;
    return ordenados.filter((n) => n.toLowerCase().includes(q));
  }, [catalogos.elementosSustraidos, elementosSeleccionados, busqueda]);

  const toggleElemento = (nombre: string) => {
    const activo = elementosSeleccionados.includes(nombre);
    const nuevaLista = activo
      ? elementosSeleccionados.filter((x) => x !== nombre)
      : [...elementosSeleccionados, nombre];
    onChange(nuevaLista, detalleSustraidos);
  };

  const agregarPersonalizado = async () => {
    if (!esAdmin) return;
    const limpio = personalizado.trim();
    if (!limpio) return;
    try {
      const creado = await api.crearElementoSustraido(limpio);
      await onRecargarCatalogos();
      if (!elementosSeleccionados.includes(creado.nombre)) {
        onChange([...elementosSeleccionados, creado.nombre], detalleSustraidos);
      }
      setPersonalizado('');
    } catch (err: any) {
      alert(err.message || 'No se pudo agregar el elemento.');
    }
  };

  const quitarDelCatalogo = async (id: number, nombre: string) => {
    if (!esAdmin) return;
    if (!window.confirm(`¿Quitar "${nombre}" del listado de Elementos Sustraídos?`)) return;
    setEliminandoId(id);
    try {
      await api.eliminarElementoSustraido(id);
      if (elementosSeleccionados.includes(nombre)) {
        onChange(
          elementosSeleccionados.filter((x) => x !== nombre),
          detalleSustraidos
        );
      }
      await onRecargarCatalogos();
    } catch (err: any) {
      alert(err.message || 'No se pudo quitar el elemento.');
    } finally {
      setEliminandoId(null);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span className="section-label">
          Categorías rurales ({elementosSeleccionados.length} seleccionadas)
        </span>
        <div className="input-icon" style={{ width: 'min(280px, 100%)' }}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Filtrar categorías…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
      </div>

      <div className="wizard-scroll-box">
        {listaOpciones.map((nombre) => {
          const checked = elementosSeleccionados.includes(nombre);
          const idCatalogo = mapaCatalogoPorNombre.get(nombre);
          return (
            <div
              key={nombre}
              className="filter-chip"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingRight: esAdmin && idCatalogo ? 6 : undefined }}
            >
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flex: 1,
                  minWidth: 0,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={checked}
                  onChange={() => toggleElemento(nombre)}
                />
                <span className="check-box" aria-hidden="true">
                  <Check size={12} strokeWidth={3} />
                </span>
                <span
                  style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  title={nombre}
                >
                  {nombre}
                </span>
              </label>

              {esAdmin && idCatalogo && (
                <button
                  type="button"
                  disabled={eliminandoId === idCatalogo}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    quitarDelCatalogo(idCatalogo, nombre);
                  }}
                  title={`Quitar "${nombre}" del catálogo`}
                  aria-label={`Quitar ${nombre} del catálogo`}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    border: 0,
                    background: 'transparent',
                    color: 'var(--text-3)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    cursor: 'pointer',
                  }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {esAdmin && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 'var(--r-md)',
            background: 'var(--surface-2)',
            border: '1px solid var(--line)',
            display: 'grid',
            gap: 8,
          }}
        >
          <span className="field-hint" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <ShieldCheck size={14} style={{ color: 'var(--accent-text)' }} />
            Gestión de catálogo (Administrador): podés agregar nuevos elementos sustraídos o quitar cualquiera con (✕).
          </span>
          <div className="field-with-plus">
            <input
              type="text"
              placeholder="Agregar nuevo elemento sustraído al catálogo…"
              value={personalizado}
              onChange={(e) => setPersonalizado(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  agregarPersonalizado();
                }
              }}
            />
            <button type="button" className="btn primary" onClick={agregarPersonalizado}>
              <Plus size={16} aria-hidden="true" />
              Agregar
            </button>
          </div>
        </div>
      )}

      <label className="field">
        <span className="field-label">Detalle del elemento sustraído</span>
        <textarea
          rows={3}
          placeholder="Cantidades, marcas de fuego o señal, razas, números de serie, características…"
          value={detalleSustraidos}
          onChange={(e) => onChange(elementosSeleccionados, e.target.value)}
        />
      </label>
    </div>
  );
};

// ============================================================================
// PASO 4 (VÍCTIMA) Y PASO 5 (DENUNCIANTE)
// ============================================================================

export function crearPersonaVacia(): PersonaFicha {
  return {
    apellido_nombre: '',
    sexo: 'NO_CONSTA',
    edad: null,
    dni: '',
    direccion: '',
  };
}

interface PropsPersonas {
  modo: 'VICTIMA' | 'DENUNCIANTE';
  lista: PersonaFicha[];
  onChange: (nuevaLista: PersonaFicha[]) => void;
  onIntercambiar: () => void;
  onCopiarAlOtro: () => void;
}

export const PasoPersonaFicha: React.FC<PropsPersonas> = ({
  modo,
  lista,
  onChange,
  onIntercambiar,
  onCopiarAlOtro,
}) => {
  const sustantivo = modo === 'VICTIMA' ? 'víctima' : 'denunciante';
  const tituloTarjeta = modo === 'VICTIMA' ? 'Víctima' : 'Denunciante';
  const textoOtro = modo === 'VICTIMA' ? 'denunciante' : 'víctima';

  const actualizar = (idx: number, parcial: Partial<PersonaFicha>) => {
    onChange(lista.map((item, i) => (i === idx ? { ...item, ...parcial } : item)));
  };

  const agregar = () => onChange([...lista, crearPersonaVacia()]);
  const quitar = (idx: number) => {
    const rest = lista.filter((_, i) => i !== idx);
    onChange(rest.length > 0 ? rest : [crearPersonaVacia()]);
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="inline-band" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="btn sm" onClick={onIntercambiar}>
            <ArrowLeftRight size={15} aria-hidden="true" />
            Intercambiar con {textoOtro}
          </button>
          <button type="button" className="btn sm" onClick={onCopiarAlOtro}>
            <Copy size={15} aria-hidden="true" />
            Copiar a {textoOtro}
          </button>
        </div>

        <button type="button" className="btn primary sm" onClick={agregar}>
          <Plus size={15} aria-hidden="true" />
          Agregar {sustantivo}
        </button>
      </div>

      {lista.map((p, idx) => (
        <div key={idx} className="entry-row">
          <div className="entry-head">
            <strong>
              {tituloTarjeta} N° {idx + 1}
            </strong>
            <button
              type="button"
              className="btn ghost sm danger"
              onClick={() => quitar(idx)}
            >
              <Minus size={14} aria-hidden="true" />
              Quitar
            </button>
          </div>

          <div className="form-grid cols-4">
            <label className="field span-2">
              <span className="field-label">Apellido y nombre</span>
              <input
                type="text"
                placeholder="Apellido y nombres completos"
                value={p.apellido_nombre}
                onChange={(e) => actualizar(idx, { apellido_nombre: e.target.value })}
              />
            </label>

            <label className="field">
              <span className="field-label">Sexo</span>
              <select
                value={p.sexo}
                onChange={(e) => actualizar(idx, { sexo: e.target.value as SexoPersona })}
              >
                <option value="NO_CONSTA">No consta</option>
                <option value="MASCULINO">Masculino</option>
                <option value="FEMENINO">Femenino</option>
                <option value="OTRO">Otro</option>
              </select>
            </label>

            <label className="field">
              <span className="field-label">Edad</span>
              <input
                type="number"
                min="0"
                max="120"
                value={p.edad ?? ''}
                onChange={(e) =>
                  actualizar(idx, { edad: e.target.value === '' ? null : Number(e.target.value) })
                }
              />
            </label>

            <label className="field">
              <span className="field-label">DNI</span>
              <input
                type="text"
                placeholder="N° documento"
                value={p.dni}
                onChange={(e) => actualizar(idx, { dni: e.target.value })}
              />
            </label>

            <label className="field" style={{ gridColumn: 'span 3' }}>
              <span className="field-label">Dirección</span>
              <input
                type="text"
                placeholder="Calle, número, localidad o paraje rural…"
                value={p.direccion}
                onChange={(e) => actualizar(idx, { direccion: e.target.value })}
              />
            </label>
          </div>
        </div>
      ))}
    </div>
  );
};
