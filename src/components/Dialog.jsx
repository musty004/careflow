import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';

export function Dialog({ open, onClose, title, variant = 'modal', children, actions, id }) {
  const ref = useRef(null);
  const titleId = `${id || 'dlg'}-title`;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref} className={variant} aria-labelledby={titleId}
      onClose={() => { if (open) onClose?.(); }}
      onClick={(e) => { if (e.target === ref.current) onClose?.(); }}
    >
      {open && (
        <div className="dlg">
          <div className="dlg-head">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
          </div>
          {children}
          {actions && <div className="dlg-actions">{actions}</div>}
        </div>
      )}
    </dialog>
  );
}

export function ConfirmDialog({ open, title, children, confirmLabel = 'Confirm', cancelLabel = 'Cancel', tone, onConfirm, onCancel, busy, disabled }) {
  return (
    <Dialog
      open={open} onClose={onCancel} title={title} id="confirm"
      actions={(
        <>
          <button type="button" className="btn secondary" onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className={`btn ${tone === 'danger' ? 'danger' : ''}`} onClick={onConfirm} disabled={busy || disabled}>{confirmLabel}</button>
        </>
      )}
    >
      {children}
    </Dialog>
  );
}
