import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/** Native dialog: traps focus and closes on Escape. Becomes a bottom sheet on phones. */
export default function Modal({ title, onClose, footer, children, small, onSubmit, floating = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  const Body = onSubmit ? 'form' : 'div';
  return (
    <dialog ref={ref} className={`modal ${small ? 'small' : ''} ${floating ? 'floating' : ''}`}
      // React hands a popup's "cancel" (the Escape key) on to the dialog it was opened from, so act on our own only.
      onCancel={(e) => { if (e.target !== ref.current) return; e.preventDefault(); onClose(); }}
      onMouseDown={(e) => e.target === ref.current && onClose()}>
      <Body className="modal-box" onSubmit={onSubmit} noValidate={onSubmit ? true : undefined}>
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </Body>
    </dialog>
  );
}
