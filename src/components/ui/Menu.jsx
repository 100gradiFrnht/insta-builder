import { useEffect, useId, useRef, useState } from 'react';
import { cx } from './controls';

// A small panel next to a button. It is a browser popover, so nothing cuts it off and a click outside or Escape
// closes it. `trigger(props, open)` renders the button; `children` may be a function that gets `close`.
export function Popover({ trigger, children, align = 'start', width, className, role }) {
    const id = useId();
    const panel = useRef(null);
    const button = useRef(null);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const el = panel.current;
        const onToggle = (e) => {
            setOpen(e.newState === 'open');
            // Give focus back only if it was inside the panel
            if (e.newState === 'closed' && (el.contains(document.activeElement) || document.activeElement === document.body)) button.current?.focus();
        };
        el.addEventListener('toggle', onToggle);
        return () => el.removeEventListener('toggle', onToggle);
    }, []);

    useEffect(() => {
        if (!open) return;
        const place = () => {
            const b = button.current.getBoundingClientRect(), p = panel.current;
            const { offsetWidth: w, offsetHeight: h } = p;
            const left = align === 'end' ? b.right - w : b.left;
            const below = b.bottom + 8, above = b.top - 8 - h;
            p.style.left = `${Math.max(8, Math.min(left, window.innerWidth - w - 8))}px`;
            p.style.top = `${below + h > window.innerHeight - 8 && above > 8 ? above : Math.max(8, Math.min(below, window.innerHeight - h - 8))}px`;
            p.style.visibility = 'visible';
        };
        place();
        panel.current.querySelector('[data-autofocus], [aria-checked=true], button:not(:disabled), input')?.focus({ preventScroll: true });
        window.addEventListener('resize', place);
        return () => window.removeEventListener('resize', place);
    }, [open, align]);

    const close = () => {
        button.current?.focus({ preventScroll: true });
        panel.current?.hidePopover();
    };
    return (
        <>
            {trigger({ ref: button, 'aria-haspopup': role === 'menu' ? 'menu' : 'dialog', 'aria-expanded': open, 'aria-controls': id, popovertarget: id }, open)}
            <div
                ref={panel}
                id={id}
                popover="auto"
                role={role}
                style={{ width, visibility: open ? undefined : 'hidden' }}
                className={cx('fixed max-h-[calc(100dvh-1rem)] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-gray-600 bg-gray-800 p-2 text-gray-100 shadow-xl', className)}
            >
                {open && (typeof children === 'function' ? children(close) : children)}
            </div>
        </>
    );
}

// items: [{ label, hint, icon, danger, checked, disabled, onSelect }]
export function Menu({ items, ...props }) {
    const onKeyDown = (e) => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const all = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
        all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus();
    };
    return (
        <Popover role="menu" {...props}>
            {close => (
                <div onKeyDown={onKeyDown}>
                    {items.filter(Boolean).map(({ label, hint, icon: Icon, danger, checked, disabled, onSelect }) => (
                        <button
                            key={label}
                            type="button"
                            role={checked === undefined ? 'menuitem' : 'menuitemradio'}
                            aria-checked={checked}
                            disabled={disabled}
                            onClick={() => { close(); onSelect(); }}
                            className={cx(
                                'flex w-full items-center gap-3 rounded-lg px-3 min-h-11 py-2 text-left hover:bg-gray-700 focus-visible:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed',
                                danger && 'text-red-300', checked && 'bg-gray-700',
                            )}
                        >
                            {Icon ? <Icon className={cx('size-[18px] shrink-0', !danger && (checked ? 'text-blue-300' : 'text-gray-300'))} aria-hidden /> : checked !== undefined && <span className="size-[18px]" />}
                            <span>
                                <span className="block font-medium">{label}</span>
                                {hint && <span className="block text-xs text-gray-400">{hint}</span>}
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </Popover>
    );
}
