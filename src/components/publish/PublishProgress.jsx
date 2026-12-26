import { useState } from 'react';
import { Check, CircleAlert, Clock, ExternalLink, LoaderCircle, RefreshCw, ScrollText } from 'lucide-react';
import { BUFFER_URL } from '../../utils/bufferClient';
import { isDone } from '../../hooks/usePublish';
import { formatDateTime } from '../project/ProjectDialogs';
import { Button, cx } from '../ui/controls';
import { Confirm, Dialog } from '../ui/Dialog';
import { PLATFORMS, PlatformIcon, platformNames } from '../platforms';

const spinner = <LoaderCircle className="size-[18px] animate-spin text-blue-300" aria-hidden />;

export function PlatformRow({ id, text, tone = 'text-gray-400', children }) {
    return (
        <li className="flex min-h-16 items-center gap-3 rounded-lg border border-gray-700 bg-gray-900 px-3 py-2.5">
            <PlatformIcon id={id} className="size-5 shrink-0" />
            <div className="min-w-0 flex-1"><div className="font-medium">{PLATFORMS.find(p => p.id === id).label}</div><div className={cx('text-xs break-words', tone)}>{text}</div></div>
            {children}
        </li>
    );
}
export const ViewPost = ({ link }) => (link ? <a href={link} target="_blank" rel="noreferrer" className="font-medium text-blue-300 hover:text-blue-200">View post</a> : null);
export const Advice = ({ title, children }) => <div className="rounded-lg bg-gray-700 p-3"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-gray-200">{children}</p></div>;

export function PublishProgress({ state, onRetry, onCheck, onClose, onNewPost, onLog }) {
    const [asking, setAsking] = useState(false);
    const { rows, dueAt } = state;
    const services = PLATFORMS.map(p => p.id).filter(id => rows[id]);
    const inState = (...states) => services.filter(id => states.includes(rows[id].state));
    const done = isDone(rows);
    const good = inState('posted', 'scheduled'), refused = inState('refused'), failed = inState('failed'), unknown = inState('unknown');
    const all = services.length === 3 ? 'all 3' : platformNames(services);
    const verb = dueAt ? 'Scheduled' : 'Posted';

    const title = !done ? (dueAt ? 'Scheduling…' : 'Publishing…')
        : good.length === services.length ? (dueAt ? `Scheduled on ${all}` : `Published to ${all}`)
            : good.length ? `${verb} to ${good.length} of ${services.length}` : unknown.length ? 'We don’t know if it was sent' : dueAt ? 'Not scheduled' : 'Not posted';
    const subtitle = !done ? 'Keep this window open'
        : good.length === services.length ? dueAt && formatDateTime(new Date(dueAt))
            : unknown.length ? 'The connection dropped while sending' : failed.length ? `${platformNames(failed)} rejected the post` : `Buffer didn’t accept the ${platformNames(refused)} post`;

    const view = (id) => {
        const { state: s, text, link, error } = rows[id];
        return {
            waiting: ['Waiting', '', <Clock key="i" className="size-[18px] text-gray-400" aria-hidden />], uploading: [text, '', spinner], sending: ['Sending to Buffer', '', spinner],
            checking: ['Checking if it was sent', '', spinner], publishing: ['Publishing', '', spinner],
            posted: [text ?? 'Posted', 'text-green-300', link ? <ViewPost key="i" link={link} /> : <Check key="i" className="size-[18px] text-green-300" aria-hidden />],
            scheduled: [dueAt && `Scheduled for ${formatDateTime(new Date(dueAt))}`, 'text-green-300', <Check key="i" className="size-[18px] text-green-300" aria-hidden />],
            refused: [error, 'text-red-300', <CircleAlert key="i" className="size-[18px] shrink-0 text-red-300" aria-hidden />],
            failed: [error, 'text-red-300', <CircleAlert key="i" className="size-[18px] shrink-0 text-red-300" aria-hidden />],
            unknown: ['Not known', 'text-yellow-300', <CircleAlert key="i" className="size-[18px] shrink-0 text-yellow-300" aria-hidden />],
        }[s];
    };
    const channelMissing = refused.some(id => /no connected/i.test(rows[id].error));
    const openBuffer = (primary) => <Button variant={primary ? 'primary' : 'secondary'} icon={ExternalLink} onClick={() => window.open(BUFFER_URL, '_blank', 'noopener')}>Open Buffer</Button>;
    const problems = refused.length + failed.length + unknown.length > 0;

    return (
        <Dialog
            title={title}
            subtitle={subtitle || undefined}
            onClose={() => (done ? onClose(good.length + failed.length + unknown.length > 0) : setAsking(true))}
            footer={done && (problems ? (
                <>
                    <Button icon={ScrollText} onClick={onLog}>View log</Button>
                    <Button onClick={() => onClose(good.length + failed.length + unknown.length > 0)}>Close</Button>
                    {(failed.length > 0 || unknown.length > 0) && openBuffer(!refused.length && !unknown.length)}
                    {unknown.length > 0 && <Button variant="primary" icon={RefreshCw} onClick={() => onCheck(unknown)}>Check again</Button>}
                    {refused.length > 0 && !unknown.length && <Button variant="primary" icon={RefreshCw} onClick={() => onRetry(refused)}>Retry {platformNames(refused)}</Button>}
                </>
            ) : <><Button onClick={onNewPost}>Start a new post</Button><Button variant="primary" onClick={() => onClose(true)} autoFocus>Done</Button></>)}
        >
            <div className="space-y-2">
                <ul className="space-y-2" aria-live="polite">
                    {services.map(id => { const [text, tone, icon] = view(id); return <PlatformRow key={id} id={id} text={text} tone={tone || undefined}>{icon}</PlatformRow>; })}
                </ul>
                {done && failed.length > 0 && <Advice title="Retry it in Buffer">The post is already there. Open it and use “Retry Now”. Sending it again from here could post it twice.</Advice>}
                {done && refused.length > 0 && !unknown.length && (
                    <Advice title="Safe to try again">
                        Nothing was created for {platformNames(refused)}. {channelMissing ? 'Reconnect it in Buffer, then retry here.' : 'Fix the problem above, then retry here.'}
                        {good.length > 0 && ` ${platformNames(good)} won’t be posted again.`}
                    </Advice>
                )}
                {done && unknown.length > 0 && <Advice title="Look in Buffer first">The post may already be there. Check again when your connection is back, or look in Buffer before sending it again.</Advice>}
            </div>
            {asking && !done && (
                <Confirm title="Posts are still being sent" cancel="Close anyway" confirm="Keep open" onConfirm={() => setAsking(false)} onClose={() => setAsking(false)} onCancel={() => onClose(true)}>
                    If you close now, they’ll keep sending but you won’t see whether they worked.
                </Confirm>
            )}
        </Dialog>
    );
}
