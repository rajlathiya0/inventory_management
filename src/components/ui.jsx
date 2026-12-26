import { X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';

const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);
export function ToastProvider({ children }) {
  const [message, setMessage] = useState('');
  const timer = useRef();
  const show = useCallback((text) => {
    clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(''), 3500);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-area" role="status">{message && <div className="toast">{message}</div>}</div>
    </ToastContext.Provider>
  );
}

export function Field({ label, hint, className = '', children, ...input }) {
  const id = useId();
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id}>{label}</label>
      {children ? children(id, hint ? `${id}-hint` : undefined)
        : <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />}
      {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
    </div>
  );
}

/** Number box that a mouse wheel cannot change by accident. */
export const numberProps = { type: 'number', inputMode: 'decimal', min: 0, onWheel: (e) => e.currentTarget.blur() };

export function Choices({ label, value, options, onChange, hideLabel }) {
  const name = useId();
  return (
    <fieldset className="choices">
      <legend className={hideLabel ? 'sr-only' : ''}>{label}</legend>
      <div className="choices-row">
        {options.map(([key, text]) => (
          <label key={key}>
            <input type="radio" name={name} checked={value === key} onChange={() => onChange(key)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Dialog({ title, onClose, children }) {
  const ref = useRef();
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="dialog-body">
        <div className="dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Confirm({ title, children, action, busy, error, onConfirm, onClose, keep = 'Go back' }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{children}</p>
      <ErrorNote>{error}</ErrorNote>
      <div className="button-row">
        <button type="button" className="button danger" disabled={busy} onClick={onConfirm}>{action}</button>
        <button type="button" className="button quiet" onClick={onClose}>{keep}</button>
      </div>
    </Dialog>
  );
}

export const ErrorNote = ({ children }) => (children ? <p className="error-note" role="alert">{children}</p> : null);

/** Shows the page once data is in; keeps old data dimmed while refreshing. */
export function Loaded({ state, children }) {
  if (!state.data) {
    return state.error ? (
      <div className="panel empty">
        <h2>This page did not load</h2>
        <p>{state.error}</p>
        <button type="button" className="button" onClick={state.reload}>Try again</button>
      </div>
    ) : <p className="loading" role="status">Loading…</p>;
  }
  return (
    <div className={state.loading ? 'refreshing' : undefined}>
      <ErrorNote>{state.error}</ErrorNote>
      {children(state.data)}
    </div>
  );
}
