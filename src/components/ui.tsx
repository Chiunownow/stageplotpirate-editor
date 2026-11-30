import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './Icons';

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

export function IconButton({
  icon,
  label,
  onClick,
  active,
  disabled,
  size = 18,
  className,
  onPointerDown,
  title,
}: {
  icon: IconName;
  label: string;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  active?: boolean;
  disabled?: boolean;
  size?: number;
  className?: string;
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      className={`icon-btn${active ? ' active' : ''}${className ? ` ${className}` : ''}`}
      title={title ?? label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      onPointerDown={onPointerDown}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

export function Button({
  children,
  variant = 'default',
  icon,
  size,
  full,
  className,
  ...rest
}: {
  children?: ReactNode;
  variant?: 'default' | 'primary' | 'ghost' | 'danger';
  icon?: IconName;
  size?: 'sm' | 'md';
  full?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`btn ${variant}${size === 'sm' ? ' sm' : ''}${full ? ' full' : ''}${className ? ` ${className}` : ''}`}
      {...rest}
    >
      {icon ? <Icon name={icon} size={size === 'sm' ? 15 : 17} /> : null}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */

export function NumberField({
  value,
  onChange,
  min = -1e6,
  max = 1e6,
  step = 1,
  precision = 0,
  suffix,
  disabled,
  className,
  placeholder,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  suffix?: string;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}) {
  const fmt = (v: number) =>
    Number.isFinite(v) ? String(Math.round(v * 10 ** precision) / 10 ** precision) : '';
  const [draft, setDraft] = useState(fmt(value));
  const focused = useRef(false);
  const canceled = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(fmt(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, precision]);

  const commit = () => {
    if (canceled.current) {
      canceled.current = false;
      setDraft(fmt(value));
      return;
    }
    const n = parseFloat(String(draft).replace(',', '.'));
    if (Number.isFinite(n)) {
      const clamped = Math.min(max, Math.max(min, n));
      onChange(clamped);
      setDraft(fmt(clamped));
    } else {
      setDraft(fmt(value));
    }
  };

  return (
    <div className={`num-field${className ? ` ${className}` : ''}`}>
      <input
        className="input"
        type="text"
        inputMode="decimal"
        value={draft}
        disabled={disabled}
        placeholder={placeholder}
        onFocus={() => {
          focused.current = true;
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          focused.current = false;
          commit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            canceled.current = true;
            e.currentTarget.blur();
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const delta = (e.key === 'ArrowUp' ? step : -step) * (e.shiftKey ? 10 : 1);
            const n = (parseFloat(draft) || 0) + delta;
            const clamped = Math.min(max, Math.max(min, n));
            setDraft(fmt(clamped));
            onChange(clamped);
          }
        }}
      />
      {suffix ? <span className="suffix">{suffix}</span> : null}
    </div>
  );
}

export function TextField({
  value,
  onChange,
  placeholder,
  disabled,
  multiline,
  rows,
  className,
  onEscape,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  multiline?: boolean;
  rows?: number;
  className?: string;
  onEscape?: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const canceled = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);

  const commit = () => {
    if (canceled.current) {
      canceled.current = false;
      setDraft(value);
      return;
    }
    if (draft !== value) onChange(draft);
  };

  const shared = {
    className: `input${className ? ` ${className}` : ''}`,
    value: draft,
    disabled,
    placeholder,
    onFocus: () => {
      focused.current = true;
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft(e.target.value),
    onBlur: () => {
      focused.current = false;
      commit();
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !multiline) {
        e.preventDefault();
        e.currentTarget.blur();
      } else if (e.key === 'Escape') {
        canceled.current = true;
        e.currentTarget.blur();
        onEscape?.();
      }
    },
  };

  if (multiline) {
    return <textarea {...shared} rows={rows ?? 3} />;
  }
  return <input type="text" {...shared} />;
}

export function ColorField({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const safe = /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000';
  return (
    <div className="color-field">
      <label className="color-swatch" style={{ background: value || 'transparent' }}>
        <input type="color" value={safe} onChange={(e) => onChange(e.target.value)} aria-label="选择颜色" />
      </label>
      <TextField value={value} onChange={onChange} className="color-hex" />
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`switch${checked ? ' on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label?: string; icon?: IconName; title?: string; disabled?: boolean }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={`seg${className ? ` ${className}` : ''}`}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={value === opt.value ? 'active' : ''}
          title={opt.title ?? opt.label}
          disabled={opt.disabled}
          onClick={() => onChange(opt.value)}
        >
          {opt.icon ? <Icon name={opt.icon} size={15} /> : null}
          {opt.label ? <span>{opt.label}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
  className,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={`field${className ? ` ${className}` : ''}`}>
      <span className="field-label" title={hint}>
        {label}
      </span>
      <div className="field-body">{children}</div>
    </div>
  );
}

export function Section({
  title,
  icon,
  children,
  defaultOpen = true,
  actions,
}: {
  title: string;
  icon?: IconName;
  children: ReactNode;
  defaultOpen?: boolean;
  actions?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`section${open ? ' open' : ''}`}>
      <div className="section-head">
        <button type="button" className="section-toggle" onClick={() => setOpen(!open)}>
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} />
          {icon ? <Icon name={icon} size={15} /> : null}
          <span>{title}</span>
        </button>
        {actions ? <div className="section-actions">{actions}</div> : null}
      </div>
      {open ? <div className="section-body">{children}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal / Sheet                                                       */
/* ------------------------------------------------------------------ */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
  className,
  bodyClassName,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  className?: string;
  bodyClassName?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      className="modal-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal${wide ? ' wide' : ''}${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <IconButton icon="close" label="关闭" onClick={onClose} />
        </div>
        <div className={`modal-body${bodyClassName ? ` ${bodyClassName}` : ''}`}>{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

export function Tabs<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label: string; icon?: IconName }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={`tabs${className ? ` ${className}` : ''}`}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={value === opt.value ? 'active' : ''}
          onClick={() => onChange(opt.value)}
        >
          {opt.icon ? <Icon name={opt.icon} size={15} /> : null}
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <span className="spinner" style={{ width: size, height: size }} />;
}

export function MenuRow({
  icon,
  label,
  shortcut,
  disabled,
  danger,
  checked,
  onClick,
}: {
  icon?: IconName;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  danger?: boolean;
  checked?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={`menu-item${danger ? ' danger' : ''}`}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="menu-icon">
        {checked ? <Icon name="check" size={14} /> : icon ? <Icon name={icon} size={15} /> : null}
      </span>
      <span className="menu-label">{label}</span>
      {shortcut ? <span className="menu-shortcut">{shortcut}</span> : null}
    </button>
  );
}
