import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const ToastContext = createContext(null);
export const useToast = () => useContext(ToastContext);

// Short messages at the bottom, one at a time. On a computer they are centred on the slide, which is 7.75rem left of
// the middle because the settings are wider than the row of slides. show(text, { icon, action: { label, onClick }, long })
export function ToastProvider({ children }) {
    const [toast, setToast] = useState(null);
    const ref = useRef(null);
    const timer = useRef(null);

    const hide = useCallback(() => { clearTimeout(timer.current); setToast(null); }, []);
    const show = useCallback((text, options = {}) => {
        clearTimeout(timer.current);
        setToast({ text, id: Math.random(), ...options });
        timer.current = setTimeout(() => setToast(null), options.long ? 15_000 : options.action ? 8000 : 3000);
    }, []);
    useEffect(() => () => clearTimeout(timer.current), []);

    // As a popover it also shows above open windows; opening it again moves it to the top
    useEffect(() => {
        const el = ref.current;
        if (el.matches(':popover-open')) el.hidePopover();
        if (toast) el.showPopover();
    }, [toast]);

    const value = useMemo(() => ({ show, hide }), [show, hide]);
    const Icon = toast?.icon;
    return (
        <ToastContext.Provider value={value}>
            {children}
            <div ref={ref} popover="manual" className="fixed left-1/2 lg:left-[calc(50%-7.75rem)] -translate-x-1/2 bottom-20 max-lg:bottom-22 max-lg:w-[calc(100vw-2rem)] overflow-visible border-0 bg-transparent p-0">
                <div role="status" aria-live="polite">
                    {toast && (
                        <div className="flex min-h-12 min-w-75 items-center gap-3 rounded-lg bg-gray-200 py-1.5 pl-4 pr-1.5 text-gray-900 shadow-lg max-lg:min-w-0">
                            {Icon && <Icon className="size-[18px] shrink-0" aria-hidden />}
                            <span className="flex-1 font-medium">{toast.text}</span>
                            {toast.action && (
                                <button type="button" onClick={() => { hide(); toast.action.onClick(); }} className="h-9 rounded-md bg-gray-900 px-3 font-medium text-blue-300 hover:bg-gray-800">
                                    {toast.action.label}
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </ToastContext.Provider>
    );
}
