import { useId, useLayoutEffect, useRef } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { Button, IconButton, cx } from './controls';

// A window on top of the app. The browser's own <dialog> keeps focus inside and gives it back afterwards.
//   mobile: 'center' for short questions, 'sheet' from the bottom, 'full' for whole screens
export function Dialog({ title, subtitle, onClose, onBack, actions, footer, footerStart, children, width = 480, height, mobile = 'center', bodyClass = 'p-6 max-lg:p-4' }) {
    const ref = useRef(null);
    const titleId = useId();
    const pressedOutside = useRef(false);

    const openedFrom = useRef(document.activeElement);
    useLayoutEffect(() => {
        const dialog = ref.current, button = openedFrom.current;
        dialog.showModal();
        return () => {
            dialog.close();
            if (button?.isConnected) button.focus({ preventScroll: true });
        };
    }, []);

    return (
        <dialog
            ref={ref}
            aria-labelledby={titleId}
            onCancel={(e) => { e.preventDefault(); e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}
            // Chrome closes on a second Escape without asking; React keeps the window, so open it again
            onClose={(e) => { if (e.target === e.currentTarget && ref.current?.isConnected && !ref.current.open) { ref.current.showModal(); onClose(); } }}
            onPointerDown={(e) => { pressedOutside.current = e.target === e.currentTarget; }}
            onClick={(e) => { if (e.target === e.currentTarget && pressedOutside.current) onClose(); }}
            style={{ '--width': `${width}px`, '--height': height && `${height}px` }}
            className={cx(
                'p-0 bg-transparent text-gray-100 overflow-hidden lg:m-auto lg:w-[min(var(--width),calc(100vw-2rem))] lg:max-w-none lg:max-h-[calc(100dvh-2rem)]',
                height && 'lg:h-[min(var(--height),calc(100dvh-2rem))]',
                mobile === 'full' && 'max-lg:m-0 max-lg:w-full max-lg:h-dvh max-lg:max-w-none max-lg:max-h-none',
                mobile === 'sheet' && 'max-lg:mx-0 max-lg:mb-0 max-lg:mt-auto max-lg:w-full max-lg:max-w-none max-lg:max-h-[calc(100dvh-2rem)]',
                mobile === 'center' && 'max-lg:m-auto max-lg:w-[calc(100vw-2rem)] max-lg:max-w-none max-lg:max-h-[calc(100dvh-2rem)]',
            )}
        >
            <div className={cx(
                'flex flex-col bg-gray-800 max-h-[inherit]',
                (height || mobile === 'full') && (height ? 'lg:h-full max-lg:h-full' : 'max-lg:h-full'),
                mobile === 'full' ? 'lg:rounded-xl lg:border lg:border-gray-600' : mobile === 'sheet' ? 'max-lg:rounded-t-2xl lg:rounded-xl lg:border lg:border-gray-600' : 'rounded-xl border border-gray-600',
            )}
            >
                {mobile === 'sheet' && <div className="lg:hidden mx-auto mt-2.5 h-1 w-10 rounded-full bg-gray-500 shrink-0" aria-hidden />}
                <header className={cx('flex items-center gap-3 px-6 max-lg:px-4 border-b border-gray-700 shrink-0', mobile === 'sheet' ? 'min-h-[74px] max-lg:min-h-14 max-lg:border-0' : 'min-h-[74px] max-lg:min-h-16')}>
                    {onBack && <IconButton label="Back" icon={ChevronLeft} variant="ghost" onClick={onBack} className="-ml-2" />}
                    <div className="flex-1 min-w-0 py-3 max-lg:py-2">
                        <h2 id={titleId} className="text-base font-semibold leading-6 break-words">{title}</h2>
                        {subtitle && <p className="text-xs leading-4 text-gray-400 max-lg:line-clamp-1">{subtitle}</p>}
                    </div>
                    {actions}
                    <IconButton label="Close" icon={X} variant="ghost" onClick={onClose} className={cx('-mr-2 text-gray-300', mobile === 'sheet' && 'max-lg:hidden')} />
                </header>
                <div className={cx('flex-1 min-h-0 overflow-y-auto', bodyClass)}>{children}</div>
                {(footer || footerStart) && (
                    <footer className={cx('flex flex-wrap items-center gap-2 px-6 max-lg:px-4 py-4 border-t border-gray-700 shrink-0 max-lg:pb-[max(1rem,env(safe-area-inset-bottom))]', mobile !== 'center' && 'max-lg:[&>button]:flex-1')}>
                        {footerStart}
                        <div className={cx('flex gap-2 justify-end flex-1', mobile !== 'center' && 'max-lg:[&>button]:flex-1')}>{footer}</div>
                    </footer>
                )}
            </div>
        </dialog>
    );
}

// A yes/no question. `danger` for answers that remove something for good
export function Confirm({ title, children, confirm, cancel = 'Cancel', danger, icon, onConfirm, onClose, onCancel = onClose }) {
    return (
        <Dialog
            title={title}
            onClose={onClose}
            footer={<>
                <Button onClick={onCancel}>{cancel}</Button>
                <Button variant={danger ? 'danger' : 'primary'} icon={icon} onClick={onConfirm} autoFocus={!danger}>{confirm}</Button>
            </>}
        >
            <p className="text-gray-200">{children}</p>
        </Dialog>
    );
}
