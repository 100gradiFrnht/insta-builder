import { useCallback, useEffect, useState } from 'react';
import { Check, CircleAlert, CircleCheck, Clock, Copy, ExternalLink, RefreshCw, ScrollText } from 'lucide-react';
import { BUFFER_URL, fetchLog, savedPassword } from '../../utils/bufferClient';
import { Button, IconButton, Segmented, cx, useIsDesktop } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { useToast } from '../ui/Toast';
import { PLATFORMS, platformNames } from '../platforms';
import { formatDateTime } from '../project/ProjectDialogs';
import { PasswordDialog } from './PasswordDialog';
import { Advice, PlatformRow, ViewPost } from './PublishProgress';

const time = (at, seconds) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...(seconds && { second: '2-digit' }) });
const dayName = (at) => {
    const day = new Date(at), today = new Date();
    if (day.toDateString() === today.toDateString()) return 'Today';
    today.setDate(today.getDate() - 1);
    return day.toDateString() === today.toDateString() ? 'Yesterday' : day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

// What became of one platform: 'posted', 'scheduled', 'sent' (no news yet), 'refused' by Buffer or 'failed' in Buffer
const outcome = (entry, r) => {
    if (!r.ok) return 'refused';
    if (r.state) return r.state.status === 'error' ? 'failed' : 'posted';
    return entry.dueAt && new Date(entry.dueAt) > new Date() ? 'scheduled' : 'sent';
};
const withOutcomes = (entry) => {
    const rows = PLATFORMS.filter(p => entry.results[p.id]).map(p => ({ id: p.id, ...entry.results[p.id], outcome: outcome(entry, entry.results[p.id]) }));
    const ids = (...o) => rows.filter(r => o.includes(r.outcome)).map(r => r.id);
    const bad = ids('refused', 'failed');
    const kind = bad.length ? 'failed' : ids('scheduled').length ? 'scheduled' : 'posted';
    const names = rows.length === 3 ? '3' : platformNames(rows.map(r => r.id));
    const due = entry.dueAt && (dayName(entry.dueAt) === 'Today' ? time(entry.dueAt) : `${dayName(entry.dueAt)}, ${time(entry.dueAt)}`);
    return { ...entry, rows, kind, summary: bad.length ? `${platformNames(bad)} failed` : kind === 'scheduled' ? `Scheduled for ${due}` : ids('sent').length ? `Sent to ${names}` : `Posted to ${names}` };
};
const KIND = { failed: [CircleAlert, 'text-red-300'], scheduled: [Clock, 'text-blue-300'], posted: [CircleCheck, 'text-green-300'] };

function events(entry) {
    const { rows } = entry;
    const accepted = rows.filter(r => r.ok), refused = rows.filter(r => !r.ok);
    return [
        entry.images > 0 && { at: entry.uploadedAt ?? entry.startedAt, text: `Uploaded ${entry.images} image${entry.images === 1 ? '' : 's'}` },
        { at: entry.startedAt, text: `Sent to Buffer for ${rows.length === 1 ? platformNames([rows[0].id]) : `${rows.length} platforms`}` },
        accepted.length > 0 && { at: entry.at, text: `Buffer accepted ${accepted.length === rows.length && rows.length > 1 ? `all ${rows.length}` : platformNames(accepted.map(r => r.id))}` },
        ...refused.map(r => ({ at: entry.at, text: `Buffer didn’t accept ${platformNames([r.id])}: ${r.error}`, tone: 'text-red-300' })),
        ...rows.filter(r => r.state).sort((a, b) => a.state.at - b.state.at).map(r => ({
            at: r.state.at, tone: r.outcome === 'failed' ? 'text-red-300' : 'text-green-300', text: r.outcome === 'failed' ? `${platformNames([r.id])} failed: ${r.state.error || 'no reason given'}` : `${platformNames([r.id])} posted`,
        })),
    ].filter(Boolean);
}

function Details({ entry, showTitle }) {
    const text = (r) => ({ posted: `Posted at ${time(r.state?.at ?? entry.at)}`, scheduled: `Scheduled for ${formatDateTime(new Date(entry.dueAt))}`, sent: 'Sent to Buffer, not confirmed yet', refused: r.error, failed: r.state?.error || 'Buffer gave no reason' }[r.outcome]);
    const tone = { posted: 'text-green-300', scheduled: 'text-blue-300', refused: 'text-red-300', failed: 'text-red-300' };
    const has = (o) => entry.rows.some(r => r.outcome === o);
    return (
        <div className="space-y-5">
            {showTitle && <div><h3 className="text-base font-semibold">{entry.name}</h3><p className="text-xs text-gray-400">{about(entry)}</p></div>}
            <ul className="space-y-2">
                {entry.rows.map(r => (
                    <PlatformRow key={r.id} id={r.id} text={text(r)} tone={tone[r.outcome]}>
                        {['refused', 'failed'].includes(r.outcome) ? <CircleAlert className="size-[18px] shrink-0 text-red-300" aria-hidden /> : <ViewPost link={r.state?.link} />}
                    </PlatformRow>
                ))}
            </ul>
            {has('failed') && <Advice title="What you can do">Open the post in Buffer and use “Retry Now”. Sending it again from here could post it twice.</Advice>}
            {has('refused') && !has('failed') && <Advice title="What you can do">Nothing was created for {platformNames(entry.rows.filter(r => r.outcome === 'refused').map(r => r.id))}, so it’s safe to publish again to only that platform.</Advice>}
            <div>
                <h3 className="mb-2 font-semibold">What happened</h3>
                <ol className="space-y-2">{events(entry).map((e, i) => <li key={i} className="flex gap-6"><time className="shrink-0 text-xs leading-5 tabular-nums text-gray-400">{time(e.at, true)}</time><span className={cx('min-w-0 break-words', e.tone)}>{e.text}</span></li>)}</ol>
            </div>
        </div>
    );
}
const about = (entry) => [formatDateTime(new Date(entry.at)), entry.dueAt ? 'Scheduled' : 'Post now', entry.slides && `${entry.slides} slide${entry.slides === 1 ? '' : 's'}`].filter(Boolean).join(' · ');

export function PublishingLog({ onClose }) {
    const isDesktop = useIsDesktop();
    const toast = useToast();
    const [entries, setEntries] = useState(null);
    const [needsPassword, setNeedsPassword] = useState(!savedPassword());
    const [filter, setFilter] = useState('all');
    const [openId, setOpenId] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const load = useCallback(async () => {
        setBusy(true);
        setError('');
        try {
            setEntries((await fetchLog(savedPassword())).map(withOutcomes));
        } catch (err) {
            if (err.status === 401) setNeedsPassword(true); else setError(err.message);
        }
        setBusy(false);
    }, []);
    useEffect(() => { if (!needsPassword) load(); }, [needsPassword, load]);

    if (needsPassword) return <PasswordDialog title="Publishing log" confirm="Show log" onClose={onClose} onDone={() => setNeedsPassword(false)}>The log shows your team’s posts, so it needs the posting password.</PasswordDialog>;
    if (!entries?.length) {
        return (
            <Dialog title="Publishing log" onClose={onClose} footer={error && <Button icon={RefreshCw} disabled={busy} onClick={load}>Try again</Button>}>
                {error ? <p role="alert" className="text-red-300">{error}</p> : !entries ? <p role="status" className="text-gray-300">Loading…</p> : (
                    <div className="flex flex-col items-center gap-3 py-5 text-center"><ScrollText className="size-7 text-gray-300" aria-hidden /><h3 className="font-semibold">Nothing sent yet</h3><p className="text-gray-200">Posts you publish or schedule will show up here</p></div>
                )}
            </Dialog>
        );
    }
    const shown = entries.filter(e => filter === 'all' || e.kind === filter);
    const open = shown.find(e => e.id === openId) ?? (isDesktop ? shown[0] : null);
    const copy = () => {
        const lines = [open.name, about(open), ...open.rows.map(r => `${platformNames([r.id])}: ${r.outcome}${r.error || r.state?.error ? ` (${r.error || r.state.error})` : ''}${r.postId ? ` · Buffer post ${r.postId}` : ''}`), ...events(open).map(e => `${time(e.at, true)} ${e.text}`)];
        navigator.clipboard.writeText(lines.join('\n')).then(() => toast.show('Details copied', { icon: Check }), () => toast.show('The details couldn’t be copied'));
    };
    const list = (
        <div className="flex h-full min-h-0 flex-col p-4 max-lg:pb-0">
            <Segmented label="Show" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'failed', label: 'Failed' }, { value: 'scheduled', label: 'Scheduled' }]} />
            <ul className="mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto" aria-busy={busy}>
                {error && <li role="alert" className="p-2 text-red-300">{error}</li>}
                {shown.map((e) => {
                    const [Icon, color] = KIND[e.kind];
                    return (
                        <li key={e.id}>
                            <button type="button" aria-current={(isDesktop && e === open) || undefined} onClick={() => setOpenId(e.id)} className={cx('flex min-h-16 w-full items-center gap-3 rounded-lg border px-3 text-left hover:bg-gray-700', isDesktop && e === open ? 'border-blue-300 bg-gray-700' : 'border-transparent')}>
                                <Icon className={cx('size-5 shrink-0', color)} aria-hidden />
                                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.name}</span><span className={cx('block truncate text-xs', color)}>{e.summary}</span></span>
                                <span className="text-xs whitespace-nowrap text-gray-400">{dayName(e.at)}, {time(e.at)}</span>
                            </button>
                        </li>
                    );
                })}
                {!shown.length && <li className="p-3 text-gray-300">{filter === 'failed' ? 'Nothing failed' : 'Nothing is scheduled'}</li>}
            </ul>
            {!isDesktop && <p className="py-4 text-xs text-gray-400">Kept for 30 days. Passwords and keys are never logged.</p>}
        </div>
    );
    const buttons = open && <><Button icon={Copy} onClick={copy}>Copy details</Button><Button variant="primary" icon={ExternalLink} onClick={() => window.open(BUFFER_URL, '_blank', 'noopener')}>Open Buffer</Button></>;
    if (!isDesktop && open) return <Dialog key="details" title={open.name} subtitle={about(open)} mobile="full" onClose={onClose} onBack={() => setOpenId(null)} footer={buttons}><Details entry={open} /></Dialog>;
    return (
        <Dialog
            key="list" title="Publishing log" subtitle={isDesktop ? 'Everything sent to Buffer from this editor' : undefined} width={1000} height={802} mobile="full" onClose={onClose} bodyClass="overflow-hidden!"
            actions={isDesktop ? <Button icon={RefreshCw} disabled={busy} onClick={load}>Refresh</Button> : <IconButton label="Refresh" icon={RefreshCw} variant="ghost" disabled={busy} onClick={load} />}
            footerStart={isDesktop && <p className="text-xs text-gray-400">Kept for 30 days. Passwords and keys are never logged.</p>} footer={isDesktop && buttons}
        >
            {isDesktop ? <div className="flex h-full"><div className="w-98 shrink-0 border-r border-gray-700">{list}</div><div className="flex-1 overflow-y-auto p-6">{open && <Details entry={open} showTitle />}</div></div> : list}
        </Dialog>
    );
}
