// The team's banner presets. Changes save by themselves, for everyone.
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Ellipsis, FileDown, FileUp, LoaderCircle, Plus, RotateCcw, Search, Trash2, TriangleAlert, Users } from 'lucide-react';
import { DEFAULT_BANNER_PRESETS, DOT_EMOJIS, MAX_LIST_DOTS, makePresetId, normalizePresets, presetDots } from '../../utils/bannerPresets';
import { transformTextCase } from '../../utils/textTransform';
import { downloadBlob } from '../../hooks/useExport';
import { Button, Collapse, ColorField, IconButton, NumberInput, Segmented, Select, TextField, cx, fieldClass, useIsDesktop } from '../ui/controls';
import { Confirm, Dialog } from '../ui/Dialog';
import { Menu, Popover } from '../ui/Menu';
import { useToast } from '../ui/Toast';
import { ALIGNMENTS } from '../editor/TextPanel';

export function SharedNotice({ text, children }) {
    return (
        <div className="flex min-h-11 shrink-0 items-center gap-2 bg-gray-700 px-6 max-lg:px-4 py-2">
            <Users className="size-[18px] shrink-0 text-yellow-300" aria-hidden /><span className="flex-1">{text}</span>{children}
        </div>
    );
}

// status: see useSharedBannerPresets
export function SyncStatus({ status, onRetry, conflict }) {
    const [Icon, text, color] = {
        loading: [LoaderCircle, 'Loading…', 'text-gray-300'], saving: [LoaderCircle, 'Saving…', 'text-gray-300'], synced: [Check, 'Saved for everyone', 'text-gray-300'],
        conflict: [TriangleAlert, conflict, 'text-yellow-300'], error: [TriangleAlert, 'Not saved: the server can’t be reached', 'text-red-300'],
    }[status];
    return (
        <span role="status" className={cx('flex items-center gap-1.5 text-xs', color)}>
            <Icon className="size-3.5 shrink-0" aria-hidden />{text}
            {status === 'error' && <Button variant="link" onClick={onRetry}>Retry</Button>}
        </span>
    );
}

export function SearchField({ label, value, onChange }) {
    return (
        <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-300" aria-hidden />
            <input type="search" aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} className={cx(fieldClass, 'pl-9')} />
        </div>
    );
}

// "Group" with the existing groups and "New group…"
export function GroupSelect({ value, groups, empty, onChange, className, label = 'Group' }) {
    const [adding, setAdding] = useState(false);
    if (adding) {
        const done = (name) => { setAdding(false); if (name.trim()) onChange(name.trim()); };
        return (
            <TextField
                label={label} className={className} placeholder="Name of the group" autoFocus defaultValue="" onChange={() => {}}
                onBlur={e => done(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); done(e.target.value); } }}
            />
        );
    }
    return (
        <Select label={label} className={className} value={value} onChange={v => (v === '\0new' ? setAdding(true) : onChange(v))}>
            {empty && <option value="">{empty}</option>}
            {[...new Set([...groups, value])].filter(Boolean).map(g => <option key={g}>{g}</option>)}
            <option value={'\0new'}>New group…</option>
        </Select>
    );
}

function Preview({ preset }) {
    return (
        <div className="overflow-hidden rounded-xl border border-white">
            <div className="border-b border-white px-4 py-2.5 font-bold text-white min-h-10" style={{ background: preset.bgColor, letterSpacing: `${preset.letterSpacing}em`, textAlign: preset.align, fontFamily: 'Helvetica Neue' }}>
                {transformTextCase(preset.text, 'uppercase') || '\u00a0'}
            </div>
            <div className="bg-black px-4 py-3">Your text here</div>
        </div>
    );
}

function Editor({ preset, presets, set, move }) {
    const groups = [...new Set(presets.map(p => p.group).filter(Boolean))];
    const dots = presetDots(preset);
    const custom = preset.dots?.length > 0;
    const index = presets.indexOf(preset);
    return (
        <div className="space-y-4">
            <Preview preset={preset} />
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 max-lg:[&>.wide]:col-span-2">
                <TextField label="Name in the list" className="wide" value={preset.name} onChange={name => set({ name })} />
                <TextField label="Banner text" className="wide" value={preset.text} onChange={text => set({ text })} />
                <GroupSelect value={preset.group} groups={groups} empty="None, at the top" onChange={group => set({ group })} />
                <ColorField label="Color" value={preset.bgColor} onChange={bgColor => set({ bgColor })} />
            </div>
            <TextField label="Pick automatically when a post starts with" placeholder="An emoji, such as 🇸🇪 or 🔴" value={preset.match} onChange={match => set({ match: match.trim() })} />
            <div>
                <div className="mb-1.5 text-xs text-gray-200">Dots for bulleted lists</div>
                <div className="flex flex-wrap items-center gap-2">
                    {dots.map((dot, i) => (
                        <button key={i} type="button" aria-label={`${dot}, remove`} title="Remove this dot" disabled={dots.length === 1} onClick={() => set({ dots: dots.filter((_, j) => j !== i) })} className="size-10 max-lg:size-11 rounded-lg bg-gray-700 hover:bg-gray-600">{dot}</button>
                    ))}
                    {dots.length < MAX_LIST_DOTS && (
                        <Popover trigger={props => <IconButton label="Add a dot" icon={Plus} variant="outline" {...props} />}>
                            {close => <div className="flex flex-wrap gap-1 max-w-60">{DOT_EMOJIS.map(dot => <button key={dot} type="button" aria-label={dot} onClick={() => { set({ dots: [...dots, dot] }); close(); }} className="size-10 max-lg:size-11 rounded-lg hover:bg-gray-700">{dot}</button>)}</div>}
                        </Popover>
                    )}
                    {custom ? <Button variant="link" onClick={() => set({ dots: [] })}>Back to the flag colors</Button> : <span className="text-xs text-gray-400">{preset.id === 'custom' ? 'From the color' : 'From the flag'}</span>}
                </div>
            </div>
            <div className="border-t border-gray-700 pt-4">
                <Collapse title="More options" hint="Letter spacing, alignment, order">
                    <div className="flex items-center justify-between"><label htmlFor="preset-spacing" className="text-xs text-gray-200">Letter spacing (%)</label>
                        <NumberInput id="preset-spacing" value={Math.round(preset.letterSpacing * 100)} min={-100} max={500} onChange={v => set({ letterSpacing: v / 100 })} className="w-19!" />
                    </div>
                    <Segmented label="Alignment" value={preset.align} options={ALIGNMENTS.slice(0, 3)} onChange={align => set({ align })} />
                    <div className="flex gap-2">
                        <Button small disabled={index === 0} onClick={() => move(-1)}>Move up the list</Button>
                        <Button small disabled={index === presets.length - 1} onClick={() => move(1)}>Move down the list</Button>
                    </div>
                </Collapse>
            </div>
        </div>
    );
}

export function PresetManager({ shared, usedId, onUse, onClose }) {
    const { presets, updatePresets, status, refresh, retry } = shared;
    const isDesktop = useIsDesktop();
    const toast = useToast();
    const [editingId, setEditingId] = useState(isDesktop ? usedId : null);
    const [query, setQuery] = useState('');
    const [question, setQuestion] = useState(null);
    const list = useRef(null);
    useEffect(() => { refresh(); }, [refresh]);
    useEffect(() => { list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }); }, []);

    const editing = presets.find(p => p.id === editingId) ?? (isDesktop ? presets[0] : null);
    const q = query.trim().toLowerCase();
    const shown = presets.filter(p => !q || [p.name, p.text, p.group].some(v => v.toLowerCase().includes(q)));
    const set = (changes) => updatePresets(presets.map(p => (p === editing ? { ...p, ...changes } : p)));
    const move = (by) => {
        const next = [...presets], i = presets.indexOf(editing);
        [next[i], next[i + by]] = [next[i + by], next[i]];
        updatePresets(next);
    };
    const add = (from) => {
        const base = from ? { ...from, name: `${from.name} copy`, match: '' } : { group: '', name: 'New preset', text: 'New preset', letterSpacing: 0, align: 'left', bgColor: '#000f85', match: '', dots: [] };
        const preset = { ...base, id: makePresetId(base.name, presets) };
        const at = from ? presets.indexOf(from) + 1 : presets.length;
        updatePresets([...presets.slice(0, at), preset, ...presets.slice(at)]);
        setQuery('');
        setEditingId(preset.id);
    };
    const exportPresets = () => downloadBlob(new Blob([JSON.stringify(presets, null, 2)], { type: 'application/json' }), 'banner-presets.json');
    const importPresets = () => {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true });
        input.onchange = async () => {
            const [file] = input.files;
            try {
                const imported = normalizePresets(JSON.parse(await file.text()));
                if (imported.length < 2) throw new Error('empty');
                setQuestion({ type: 'import', name: file.name, imported });
            } catch {
                toast.show('This isn’t a banner presets file', { icon: TriangleAlert });
            }
        };
        document.body.append(input);
        input.click();
        setTimeout(() => input.remove(), 60_000);
    };
    const sameForAll = [
        { label: 'Import presets', icon: FileUp, onSelect: importPresets },
        { label: 'Export presets', icon: FileDown, onSelect: exportPresets },
    ];
    const reset = { label: 'Reset to the built-in list', icon: RotateCcw, danger: true, onSelect: () => setQuestion({ type: 'reset' }) };
    const locked = editing?.id === 'custom'; // the fallback for posts without a preset

    const listPane = (
        <div className="flex h-full min-h-0 flex-col">
            <div className="flex gap-2 p-4 pb-3">
                <SearchField label={`Search ${presets.length} presets`} value={query} onChange={setQuery} />
                <Button icon={Plus} className="px-3" onClick={() => add()}>New</Button>
                {!isDesktop && <Menu align="end" width={260} items={[...sameForAll, reset]} trigger={props => <IconButton label="More" icon={Ellipsis} {...props} />} />}
            </div>
            <ul ref={list} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                {shown.map((p, i) => (
                    <li key={p.id}>
                        {p.group && p.group !== shown[i - 1]?.group && <h3 className="px-3 pt-3 pb-1 text-xs text-gray-400">{p.group}</h3>}
                        <button
                            type="button"
                            aria-current={(isDesktop && p === editing) || undefined}
                            onClick={() => setEditingId(p.id)}
                            className={cx('flex w-full items-center gap-3 rounded-lg border px-3 min-h-10 max-lg:min-h-12 text-left hover:bg-gray-700', isDesktop && p === editing ? 'border-blue-300 bg-gray-700' : 'border-transparent')}
                        >
                            <span className="size-4 shrink-0 rounded" style={{ background: p.bgColor }} aria-hidden />
                            <span className="flex-1 truncate">{p.name}</span>
                            {p.id === usedId && <span className="text-xs text-blue-300">In use</span>}
                            {!isDesktop && <ChevronRight className="size-4 text-gray-400" aria-hidden />}
                        </button>
                    </li>
                ))}
                {!shown.length && <li className="p-3 text-gray-300">No presets match “{query}”.</li>}
            </ul>
        </div>
    );
    const conflict = 'Someone else changed the presets at the same time. You see their version; your last change wasn’t saved.';
    const deleteButton = <Button variant="dangerOutline" icon={Trash2} disabled={locked} title={locked ? 'Every post needs this one' : undefined} onClick={() => setQuestion({ type: 'delete' })}>Delete</Button>;
    const useButton = <Button variant="primary" onClick={() => { onUse(editing); onClose(); }}>Use this preset</Button>;
    return (
        <>
            {isDesktop ? (
                <Dialog
                    title="Banner presets" width={1000} height={720} onClose={onClose} bodyClass="flex flex-col overflow-hidden!"
                    footerStart={<><Button icon={FileUp} onClick={importPresets}>Import presets</Button><Button icon={FileDown} onClick={exportPresets}>Export presets</Button><Menu width={260} items={[reset]} trigger={props => <IconButton label="More" icon={Ellipsis} {...props} />} /></>}
                    footer={<>{deleteButton}<Button onClick={() => add(editing)}>Duplicate</Button>{useButton}</>}
                >
                    <SharedNotice text="Shared with everyone. Changes here update the presets for the whole team."><SyncStatus status={status} onRetry={retry} conflict={conflict} /></SharedNotice>
                    <div className="flex min-h-0 flex-1">
                        <div className="w-80 shrink-0 border-r border-gray-700">{listPane}</div>
                        <div key={editing.id} className="flex-1 overflow-y-auto p-6"><Editor preset={editing} presets={presets} set={set} move={move} /></div>
                    </div>
                </Dialog>
            ) : (
                <Dialog
                    key={editing ? 'edit' : 'list'}
                    title={editing ? editing.name.replace(/^\P{L}+/u, '') || editing.name : 'Banner presets'} mobile="full" bodyClass="flex flex-col overflow-hidden!"
                    onClose={onClose} onBack={editing ? () => setEditingId(null) : undefined}
                    actions={editing && <Menu align="end" width={240} items={[{ label: 'Duplicate', icon: Plus, onSelect: () => add(editing) }, { label: 'Delete', icon: Trash2, danger: true, disabled: locked, onSelect: () => setQuestion({ type: 'delete' }) }]} trigger={props => <IconButton label="More" icon={Ellipsis} variant="ghost" {...props} />} />}
                    footer={editing && useButton}
                >
                    <SharedNotice text="Changes update everyone’s presets">{status !== 'synced' && <SyncStatus status={status} onRetry={retry} conflict="Someone else changed them. Your last change wasn’t saved." />}</SharedNotice>
                    {editing ? <div className="min-h-0 flex-1 overflow-y-auto p-4"><Editor preset={editing} presets={presets} set={set} move={move} /></div> : listPane}
                </Dialog>
            )}
            {question?.type === 'delete' && (
                <Confirm
                    title={`Delete “${editing.name.replace(/^\P{L}+/u, '') || editing.name}” for everyone?`} cancel="Keep it" confirm="Delete preset" icon={Trash2} danger onClose={() => setQuestion(null)}
                    onConfirm={() => {
                        const i = presets.indexOf(editing), next = presets.filter(p => p !== editing);
                        updatePresets(next);
                        setEditingId(isDesktop ? next[Math.min(i, next.length - 1)].id : null);
                        setQuestion(null);
                    }}
                >The whole team loses this preset. Posts already made with it don’t change.</Confirm>
            )}
            {question?.type === 'import' && (
                <Confirm title={`Replace all ${presets.length} presets for everyone?`} confirm="Replace presets" danger onClose={() => setQuestion(null)} onConfirm={() => { updatePresets(question.imported); setQuestion(null); }}>
                    “{question.name}” has {question.imported.length} presets. They’ll replace the shared list for the whole team.
                </Confirm>
            )}
            {question?.type === 'reset' && (
                <Confirm title="Reset presets for everyone?" confirm="Reset presets" danger onClose={() => setQuestion(null)} onConfirm={() => { updatePresets(DEFAULT_BANNER_PRESETS); setQuestion(null); }}>
                    This brings back the built-in list. All the team’s own presets and edits are lost.
                </Confirm>
            )}
        </>
    );
}
