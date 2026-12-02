import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react';

// Capa de movimiento del kit (kit-estilo-lapacho/referencia/Motion.jsx y DGD/src/components/Motion.jsx), en TypeScript.
export const easeOut = [0.23, 1, 0.32, 1] as const;
const formatoNumero = (v: number) => v.toLocaleString('es-AR', { maximumFractionDigits: 3 });

// Cuenta hasta el valor la primera vez; en cada refresco rueda corto desde el valor anterior.
export function CountUp({ value, format = formatoNumero }: { value: number | null | undefined; format?: (v: number) => string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const previo = useRef<number | null>(null);
  const reduce = useReducedMotion();
  const target = Number(value);
  const valido = value != null && Number.isFinite(target);
  useEffect(() => {
    const node = ref.current;
    if (!node || !valido) return undefined;
    const desde = previo.current ?? 0;
    previo.current = target;
    // Con la pestaña oculta el navegador frena los cuadros: se muestra el valor final directo.
    if (reduce || desde === target || document.hidden) {
      node.textContent = format(target);
      return undefined;
    }
    const controls = animate(desde, target, {
      duration: desde === 0 ? 0.8 : 0.3,
      ease: easeOut,
      onUpdate: (v) => {
        node.textContent = format(Number.isInteger(target) ? Math.round(v) : v);
      },
      onComplete: () => {
        node.textContent = format(target);
      },
    });
    return () => controls.stop();
  }, [target, valido, reduce, format]);
  if (!valido) return <span>—</span>;
  return (
    <>
      <span ref={ref} aria-hidden="true" className="tabular-nums">
        {format(previo.current ?? 0)}
      </span>
      <span className="sr-only">{format(target)}</span>
    </>
  );
}

// Entrada de cada módulo al cambiar de sección. No tiene salida, así nunca demora el clic.
export function PageTransition({ id, children }: { id: string; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={id}
      className="page-motion"
      initial={reduce ? { opacity: 0 } : { opacity: 0, transform: 'translateY(8px)' }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, transform: 'translateY(0px)' }}
      transition={{ duration: 0.22, ease: easeOut }}
    >
      {children}
    </motion.div>
  );
}

// Menú flotante que escala desde su disparador y se cierra con Escape o con un clic afuera.
export function Popover({
  open,
  onClose,
  align = 'right',
  label,
  children,
}: {
  open: boolean;
  onClose: (devolverFoco?: boolean) => void;
  align?: 'left' | 'right';
  label: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    const afuera = (e: PointerEvent) => {
      if (!ref.current?.parentElement?.contains(e.target as Node)) onClose();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(true);
    };
    document.addEventListener('pointerdown', afuera);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', afuera);
      document.removeEventListener('keydown', escape);
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          role="menu"
          aria-label={label}
          className={`popover${align === 'left' ? ' align-left' : ''}`}
          initial={{ opacity: 0, transform: 'scale(0.96)' }}
          animate={{ opacity: 1, transform: 'scale(1)' }}
          exit={{ opacity: 0, transform: 'scale(0.98)', transition: { duration: 0.12 } }}
          transition={{ duration: 0.16, ease: easeOut }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function CheckMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <motion.path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.3, delay: 0.15, ease: easeOut }}
      />
    </svg>
  );
}

function ErrorMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 7v6m0 4h.01" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export interface Aviso {
  id: number;
  texto: string;
  tipo?: 'ok' | 'error';
}

// Aviso de confirmación: entra y sale por abajo y se oculta solo a los 3,6 s.
export function Toast({ aviso, duracion = 3600 }: { aviso: Aviso | null; duracion?: number }) {
  const [visible, setVisible] = useState(Boolean(aviso));
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!aviso) return undefined;
    setVisible(true);
    const t = window.setTimeout(() => setVisible(false), duracion);
    return () => window.clearTimeout(t);
  }, [aviso, duracion]);
  const offset = reduce ? 'translateY(0px)' : 'translateY(16px)';
  return (
    <div className="toast-region" role="status" aria-live="polite">
      <AnimatePresence>
        {visible && aviso && (
          <motion.div
            className={`toast${aviso.tipo === 'error' ? ' is-error' : ''}`}
            key={aviso.id}
            initial={{ opacity: 0, transform: offset }}
            animate={{ opacity: 1, transform: 'translateY(0px)' }}
            exit={{ opacity: 0, transform: offset, transition: { duration: 0.2, ease: easeOut } }}
            transition={{ duration: 0.25, ease: easeOut }}
          >
            <span className="toast-check">{aviso.tipo === 'error' ? <ErrorMark /> : <CheckMark />}</span>
            {aviso.texto}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Cambio de texto o de estado con fundido y blur corto, para que no salte de golpe.
export function Morph({ id, children, className }: { id: string; children: React.ReactNode; className?: string }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={id}
        className={className}
        initial={{ opacity: 0, filter: 'blur(2px)' }}
        animate={{ opacity: 1, filter: 'blur(0px)' }}
        exit={{ opacity: 0, filter: 'blur(2px)' }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
}

// Acordeón que no desmonta su contenido (como en DGD): cerrado queda inerte y con altura 0, así los campos
// conservan sus valores y su validación nativa.
export function Collapse({ open, id, children }: { open: boolean; id: string; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      id={id}
      className="accordion-body-outer"
      initial={false}
      animate={open ? { height: 'auto', opacity: 1 } : { height: 0, opacity: 0 }}
      transition={{ duration: reduce ? 0 : 0.22, ease: easeOut }}
      // React 18 no conoce `inert`: como texto vacío se pasa tal cual al DOM.
      {...({ inert: open ? undefined : '' } as Record<string, unknown>)}
      aria-hidden={!open || undefined}
    >
      {children}
    </motion.div>
  );
}

// Modal accesible: velo que se funde, panel que escala desde 0.96, foco atrapado, Escape cierra y devuelve el foco.
export function Modal({
  onClose,
  labelledBy,
  maxWidth = 720,
  children,
}: {
  onClose: () => void;
  labelledBy: string;
  maxWidth?: number;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const reduce = useReducedMotion();
  // El padre suele pasar una flecha nueva en cada render: con la ref el foco inicial no se repite al tipear.
  const cerrarRef = useRef(onClose);
  cerrarRef.current = onClose;
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const enfocables = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).filter((el) => el.offsetParent !== null);
    (panel?.querySelector<HTMLElement>('[data-autofocus]') ?? enfocables()[0])?.focus();
    const teclado = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        cerrarRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = enfocables();
      if (items.length === 0) return;
      const primero = items[0];
      const ultimo = items[items.length - 1];
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', teclado);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', teclado);
      document.body.style.overflow = overflow;
      previo?.focus?.();
    };
  }, []);
  return (
    <motion.div
      className="modal-scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className="modal"
        style={{ maxWidth }}
        initial={reduce ? { opacity: 0 } : { opacity: 0, transform: 'scale(0.96)' }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, transform: 'scale(1)' }}
        transition={{ duration: 0.2, ease: easeOut }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
