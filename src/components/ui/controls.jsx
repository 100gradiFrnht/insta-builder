// The basic controls. Heights are 40 px on desktop and 44 px on phones, where fingers do the pointing.
import { forwardRef, useEffect, useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export const cx = (...names) => names.filter(Boolean).join(' ');

const BUTTONS = {
    primary: 'bg-blue-600 text-white hover:bg-blue-700',
    secondary: 'bg-gray-700 text-gray-100 hover:bg-gray-600',
    outline: 'border border-gray-600 text-gray-100 hover:bg-gray-700',
    dangerOutline: 'border border-gray-600 text-red-300 hover:bg-gray-700',
    danger: 'bg-red-500 text-gray-950 hover:bg-red-400',
    ghost: 'text-gray-100 hover:bg-gray-700',
    link: 'text-blue-300 hover:text-blue-200',
};

export const Button = forwardRef(function Button({ variant = 'secondary', icon: Icon, small, className, children, ...props }, ref) {
    return (
        <button
            ref={ref}
            type="button"
            className={cx(
                'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
                variant === 'link' ? 'min-h-6 text-xs' : small ? 'h-9 max-lg:h-11 px-3' : 'h-10 max-lg:h-11 px-4',
                BUTTONS[variant], className,
            )}
            {...props}
        >
            {Icon && <Icon className={variant === 'link' ? 'size-3.5' : 'size-[18px]'} aria-hidden />}
            {children}
        </button>
    );
});

export const IconButton = forwardRef(function IconButton({ label, icon: Icon, variant = 'secondary', small, active, className, ...props }, ref) {
    return (
        <button
            ref={ref}
            type="button"
            aria-label={label}
            title={label}
            className={cx(
                'inline-flex items-center justify-center shrink-0 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
                small ? 'size-9 max-lg:size-11' : 'size-10 max-lg:size-11',
                active ? 'bg-blue-600 text-white' : BUTTONS[variant], className,
            )}
            {...props}
        >
            <Icon className="size-[18px]" aria-hidden />
        </button>
    );
});

// One choice out of a few. options: [{ value, label, icon, ariaLabel }]
export function Segmented({ label, value, options, onChange, className, disabled }) {
    const select = (e, i) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const next = (i + step + options.length) % options.length;
        onChange(options[next].value);
        e.currentTarget.parentElement.children[next].focus();
    };
    return (
        <div role="radiogroup" aria-label={label} className={cx('flex rounded-lg bg-gray-900 p-1 max-lg:p-0.5', className)}>
            {options.map(({ value: v, label: text, icon: Icon, ariaLabel }, i) => {
                const on = v === value;
                return (
                    <button
                        key={String(v)}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        aria-label={ariaLabel}
                        title={ariaLabel}
                        tabIndex={on || (i === 0 && !options.some(o => o.value === value)) ? 0 : -1}
                        disabled={disabled}
                        onClick={() => onChange(v)}
                        onKeyDown={(e) => select(e, i)}
                        className={cx(
                            'flex-1 h-8 max-lg:h-11 px-2.5 inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap transition-colors disabled:opacity-40',
                            on ? 'bg-blue-600 text-white' : 'text-gray-100 hover:bg-gray-700',
                        )}
                    >
                        {Icon ? <Icon className="size-[18px]" aria-hidden /> : text}
                    </button>
                );
            })}
        </div>
    );
}

export function Switch({ label, checked, onChange }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            onClick={() => onChange(!checked)}
            // The switch is 24 px tall; the ::before makes it easier to hit with a finger
            className={cx('relative h-6 w-11 shrink-0 rounded-full transition-colors before:absolute before:-inset-2.5', checked ? 'bg-blue-600' : 'bg-gray-600')}
        >
            <span className={cx('absolute top-1 left-1 size-4 rounded-full bg-white transition-transform', checked && 'translate-x-5')} />
        </button>
    );
}

export const fieldClass = 'w-full h-10 max-lg:h-11 rounded-lg border border-gray-500 bg-gray-900 px-3 text-gray-100 max-lg:text-base disabled:opacity-50';

export function Field({ label, aside, children, className }) {
    const id = useId();
    return (
        <div className={className}>
            <div className="flex items-center justify-between mb-1.5 text-xs text-gray-200">
                <label htmlFor={id}>{label}</label>
                {aside}
            </div>
            {typeof children === 'function' ? children(id) : children}
        </div>
    );
}

export function TextField({ label, aside, className, onChange, inputClass, ...props }) {
    return (
        <Field label={label} aside={aside} className={className}>
            {id => <input id={id} type="text" className={cx(fieldClass, inputClass)} onChange={e => onChange(e.target.value)} {...props} />}
        </Field>
    );
}

// Lets a number be typed freely and passes on only usable values
export function NumberInput({ value, onChange, min = -Infinity, max = Infinity, className, ...props }) {
    const [draft, setDraft] = useState(null);
    return (
        <input
            type="text"
            inputMode="decimal"
            value={draft ?? value}
            onChange={(e) => {
                setDraft(e.target.value);
                const number = parseFloat(e.target.value.replace(',', '.'));
                if (!Number.isNaN(number) && number >= min && number <= max) onChange(number);
            }}
            onBlur={() => setDraft(null)}
            className={cx(fieldClass, className)}
            {...props}
        />
    );
}

export function NumberField({ label, className, ...props }) {
    return <Field label={label} className={className}>{id => <NumberInput id={id} {...props} />}</Field>;
}

export function Select({ label, aside, value, onChange, className, children, ...props }) {
    return (
        <Field label={label} aside={aside} className={className}>
            {id => (
                <div className="relative">
                    <select id={id} value={value} onChange={e => onChange(e.target.value)} className={cx(fieldClass, 'appearance-none pr-9 truncate')} {...props}>
                        {children}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 size-4 text-gray-400" aria-hidden />
                </div>
            )}
        </Field>
    );
}

export function ColorField({ label, value, onChange, className }) {
    const [draft, setDraft] = useState(null);
    return (
        <Field label={label} className={className}>
            {id => (
                <div className="relative">
                    <input
                        type="color"
                        aria-label={`${label}: open the color picker`}
                        value={value}
                        onChange={e => onChange(e.target.value)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 size-6 rounded border border-gray-500 bg-transparent p-0 overflow-hidden [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0"
                    />
                    <input
                        id={id}
                        type="text"
                        spellCheck={false}
                        value={draft ?? value.toUpperCase()}
                        onChange={(e) => {
                            setDraft(e.target.value);
                            const hex = `#${e.target.value.trim().replace(/^#/, '')}`;
                            if (/^#[0-9a-f]{6}$/i.test(hex)) onChange(hex.toLowerCase());
                        }}
                        onBlur={() => setDraft(null)}
                        className={cx(fieldClass, 'pl-11')}
                    />
                </div>
            )}
        </Field>
    );
}

export function Slider({ label, value, min, max, step = 1, onChange, display, hideLabel, className }) {
    const id = useId();
    return (
        <div className={className}>
            {!hideLabel && (
                <div className="flex justify-between mb-1 text-xs text-gray-200">
                    <label htmlFor={id}>{label}</label>
                    <span className="tabular-nums">{display ?? value}</span>
                </div>
            )}
            <input
                id={id}
                type="range"
                aria-label={hideLabel ? label : undefined}
                aria-valuetext={String(display ?? value)}
                className="slider max-lg:h-11 block"
                style={{ '--fill': `${Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))}%` }}
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={e => onChange(Number(e.target.value))}
            />
        </div>
    );
}

export function Checkbox({ label, hint, checked, onChange, disabled, className }) {
    return (
        <label className={cx('flex items-center gap-2.5 min-h-10 max-lg:min-h-11', disabled && 'opacity-60', className)}>
            <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} className="size-5 shrink-0 accent-blue-600" />
            <span className="font-medium shrink-0">{label}</span>
            {hint && <span className="min-w-0 flex-1 text-xs text-gray-400 truncate">{hint}</span>}
        </label>
    );
}

// A section that opens on demand, for rarely used settings
export function Collapse({ title, hint, children, open: startOpen = false }) {
    const [open, setOpen] = useState(startOpen);
    const id = useId();
    return (
        <div>
            <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 min-h-10 max-lg:min-h-11 -my-2 rounded text-left">
                <span className="font-semibold">{title}</span>
                <span className="text-xs text-gray-400 flex-1">{hint}</span>
                <ChevronDown className={cx('size-4 text-gray-400 transition-transform', open && 'rotate-180')} aria-hidden />
            </button>
            {open && <div id={id} className="pt-4 space-y-3">{children}</div>}
        </div>
    );
}

export const Section = ({ children, className }) => <section className={cx('border-b border-gray-700 py-4 first:pt-0 last:border-0 space-y-3', className)}>{children}</section>;
export const Heading = ({ children }) => <h3 className="font-semibold">{children}</h3>;

export function useMediaQuery(query) {
    const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
    useEffect(() => {
        const list = window.matchMedia(query);
        const update = () => setMatches(list.matches);
        update();
        list.addEventListener('change', update);
        return () => list.removeEventListener('change', update);
    }, [query]);
    return matches;
}
export const useIsDesktop = () => useMediaQuery('(min-width: 1024px)');
