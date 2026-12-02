import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Settings } from 'lucide-react';
import { LAYER_FILTERS } from './layer-filters';

/**
 * Settings menu for the layer list: choose which kinds of layer the list shows.
 * @param {{ shown: Record<string, boolean>, kinds: Record<string, { note?: string }> | null,
 *   disabled: boolean, onToggle: (key: string) => void }} props
 */
export function LayerListMenu({ shown, kinds, disabled, onToggle }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef(null);
  const button = useRef(null);
  const menu = useRef(null);
  const menuId = useId();
  const headingId = useId();

  useEffect(() => {
    if (!open) return;
    menu.current.querySelector('[role="menuitemcheckbox"]').focus();
    const closeOutside = (event) => {
      if (!anchor.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  function moveFocus(event) {
    const items = [...menu.current.querySelectorAll('[role="menuitemcheckbox"]')];
    const index = items.indexOf(document.activeElement);
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key];
    if (event.key === 'Escape') {
      setOpen(false);
      button.current.focus();
    } else if (event.key === 'Tab') {
      setOpen(false);
    } else if (next !== undefined) {
      event.preventDefault();
      items[(next + items.length) % items.length].focus();
    }
  }

  return <div className="menu-anchor" ref={anchor}>
    <button ref={button} className="button icon-button text-button" disabled={disabled}
      aria-label="Layer list settings" title="Layer list settings"
      aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
      onClick={() => setOpen(!open)}>
      <Settings size={17} aria-hidden="true" />
    </button>
    {open && <div ref={menu} id={menuId} className="menu" role="menu" aria-label="Layer list settings"
      onKeyDown={moveFocus}>
      <div role="group" aria-labelledby={headingId}>
        <p className="menu-heading" id={headingId}>Show</p>
        {LAYER_FILTERS.map(({ key, label }) => {
          const note = kinds?.[key]?.note;
          return <button key={key} className="menu-item" role="menuitemcheckbox" tabIndex={-1}
            aria-checked={shown[key]} onClick={() => onToggle(key)}>
            <span className="menu-check">{shown[key] && <Check size={14} strokeWidth={3} aria-hidden="true" />}</span>
            <span className="menu-label">{label}{note && <small>{note}</small>}</span>
          </button>;
        })}
      </div>
    </div>}
  </div>;
}
