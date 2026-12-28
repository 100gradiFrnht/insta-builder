// Choosing, adding and managing event logos
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, FileImage, FileUp, Plus, RotateCcw, SlidersHorizontal, Trash2, TriangleAlert, Upload, X } from 'lucide-react';
import { newId } from '../../model/post';
import { useEditor } from '../../hooks/useEditor';
import { useTeamLogos } from '../../hooks/useTeamLogos';
import { addAsset, getAsset } from '../../storage/assets';
import { savedPassword, uploadLogoFile } from '../../utils/bufferClient';
import { COUNTRIES, LOGO_GROUPS, NATIONAL_FINALS, countryName, guessFlag, guessGroup, guessName, logoUrl, readLogoFile } from '../../utils/logos';
import { BUILT_IN_GROUPS, COUNTRY_GROUPS, HEARTS, changeLogos, inColor, isBuiltIn, removeLogos, versionsOf, withBuiltIn } from '../../utils/builtInLogos';
import { Button, Field, IconButton, Segmented, Slider, TextField, cx, fieldClass, useIsDesktop } from '../ui/controls';
import { Confirm, Dialog } from '../ui/Dialog';
import { Menu, Popover } from '../ui/Menu';
import { useToast } from '../ui/Toast';
import { GroupSelect, SearchField, SharedNotice, SyncStatus } from '../presets/PresetManager';
import { PasswordDialog } from '../publish/PasswordDialog';

const SIZE = { min: 0.5, max: 1 }; // 100% is as tall as our logo. Wide logos can be made larger in a post
const ACCEPT = '.svg,.png,.webp,image/svg+xml,image/png,image/webp';
const pickFiles = (onFiles, multiple) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: ACCEPT, multiple, hidden: true });
    input.onchange = () => input.files.length && onFiles([...input.files]);
    document.body.append(input);
    input.click();
    setTimeout(() => input.remove(), 60_000);
};
const matches = (logo, query) => {
    const q = query.trim().toLowerCase();
    return !q || [logo.name, logo.group, countryName(logo.flag)].some(v => v.toLowerCase().includes(q));
};
// The usual groups first, then the team's own and "Other", then the rest of the built-in logos
const groupsOf = (logos) => {
    const own = [...new Set(logos.map(l => l.group))].filter(g => ![...LOGO_GROUPS, ...BUILT_IN_GROUPS].includes(g)).sort();
    return ['Eurovision', NATIONAL_FINALS, ...own, 'Other', ...BUILT_IN_GROUPS].filter(g => logos.some(l => l.group === g)).map(g => [g, logos.filter(l => l.group === g)]);
};
// Logos in the country groups are picked by flag, so only logos with a flag can go there
const allGroups = (logos, flag) => [...new Set([...LOGO_GROUPS, ...logos.map(l => l.group)])].filter(g => flag || !COUNTRY_GROUPS.includes(g));

function LogoImage({ src, dark, className }) {
    return <span className={cx('flex items-center justify-center rounded-md p-1.5 overflow-hidden', dark ? 'bg-gray-200' : 'bg-gray-600', className)}><img src={src} alt="" loading="lazy" className="max-h-full max-w-full object-contain" /></span>;
}

function FlagPicker({ value, onChange, className }) {
    const [query, setQuery] = useState('');
    const shown = COUNTRIES.filter(c => c.name.toLowerCase().includes(query.trim().toLowerCase()));
    return (
        <Popover
            width={280}
            trigger={props => (
                <button type="button" aria-label={value ? `Flag: ${countryName(value)}` : 'Choose a flag'} title={value ? countryName(value) : 'Choose a flag'} className={cx('size-10 max-lg:size-11 shrink-0 rounded-lg bg-gray-700 text-base hover:bg-gray-600', !value && 'border border-yellow-300 text-xs', className)} {...props}>
                    {value || 'Flag'}
                </button>
            )}
        >
            {close => (
                <div className="space-y-2">
                    <input data-autofocus aria-label="Search countries" placeholder="Search countries" value={query} onChange={e => setQuery(e.target.value)} className={fieldClass} />
                    <div className="max-h-60 overflow-y-auto">
                        {shown.map(c => <button key={c.flag} type="button" onClick={() => { onChange(c.flag); setQuery(''); close(); }} className={cx('flex w-full items-center gap-3 rounded-lg px-3 min-h-10 text-left hover:bg-gray-700', c.flag === value && 'bg-gray-700')}><span>{c.flag}</span>{c.name}</button>)}
                    </div>
                </div>
            )}
        </Popover>
    );
}

// Shows a logo on the open slide's photo
function LogoPreview({ src, scale, dark }) {
    const { slide } = useEditor();
    const photo = getAsset(slide.photo.assetId);
    return (
        <div className="flex h-47 max-lg:h-32 items-center justify-center overflow-hidden rounded-xl bg-cover bg-center" style={{ background: photo ? undefined : dark ? '#e5e7eb' : 'linear-gradient(90deg, #9467a0, #b16cab)', backgroundImage: photo && `url("${photo.url}")` }}>
            <img src={src} alt="" style={{ height: `${50 * scale}%`, maxWidth: '90%' }} className="object-contain" />
        </div>
    );
}

function Choose({ logos, selected, setSelected, onUse, onAdd, onManage, onClose, busy }) {
    const { post, slide } = useEditor();
    const isDesktop = useIsDesktop();
    const [query, setQuery] = useState('');
    const chosen = logos.find(l => l.id === selected);
    const [pickedColor, setPickedColor] = useState(null);
    const color = pickedColor ?? chosen?.color ?? (slide.logo === 'black' ? 'blue' : 'white');
    const changeColor = (next) => {
        setPickedColor(next);
        if (chosen?.color) setSelected(inColor(chosen, next)?.id ?? null);
    };
    // The post keeps its own copy, also of a logo that isn't in the list (any more)
    const own = post.eventLogo.assetId && !logos.some(l => l.id === post.eventLogo.logoId) ? { id: 'own', name: post.eventLogo.name || 'Logo of this post', group: 'In this post', asset: getAsset(post.eventLogo.assetId) } : null;
    const shown = logos.filter(l => (!l.color || l.color === color) && matches(l, query));
    const card = (logo) => (
        <button key={logo.id} type="button" aria-pressed={selected === logo.id} onClick={() => setSelected(logo.id)} className={cx('flex flex-col items-center gap-2 rounded-lg border-2 bg-gray-900 px-2.5 pt-4 pb-3 hover:bg-gray-950', selected === logo.id ? 'border-blue-300' : 'border-gray-600')}>
            <LogoImage src={logo.asset?.url ?? logoUrl(logo)} dark={logo.color === 'blue'} className="h-13 w-full" />
            <span className="max-w-full truncate text-xs font-medium">{logo.name}</span>
        </button>
    );
    const grid = 'grid grid-cols-4 max-lg:grid-cols-2 gap-3';
    const addTile = <button type="button" onClick={onAdd} className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-gray-500 font-medium text-blue-300 hover:bg-gray-700"><Upload className="size-5" aria-hidden />Add logo</button>;
    const groups = groupsOf(shown);
    const addTo = ['Other', 'Eurovision'].find(name => groups.some(([g]) => g === name)); // where the tile for adding goes
    return (
        <Dialog
            title="Choose an event logo" subtitle={isDesktop ? 'Goes in the top right corner, exactly as it is' : 'Top right corner'} width={644} mobile="full" onClose={onClose}
            footerStart={isDesktop && chosen && <span className="flex min-w-0 items-center gap-3"><LogoImage src={logoUrl(chosen)} dark={chosen.color === 'blue'} className="h-10 w-20 shrink-0" /><span className="max-w-64 truncate font-medium">{chosen.name}</span></span>}
            actions={isDesktop ? <Button icon={SlidersHorizontal} onClick={onManage}>Manage logos</Button> : <IconButton label="Manage logos" icon={SlidersHorizontal} variant="ghost" onClick={onManage} />}
            footer={<>{isDesktop ? <Button onClick={onClose}>Cancel</Button> : <Button icon={Plus} onClick={onAdd}>Add logo</Button>}<Button variant="primary" disabled={!selected || busy} onClick={onUse}>{busy ? 'Adding…' : 'Use this logo'}</Button></>}
        >
            <div className="space-y-4">
                <div className="flex max-lg:flex-col gap-3">
                    <SearchField label="Search logos" value={query} onChange={setQuery} />
                    <ColorSwitch value={color} onChange={changeColor} className="lg:w-52 shrink-0" />
                </div>
                {own && !query && <section><h3 className="mb-2 font-semibold">In this post</h3><div className={grid}>{card(own)}</div></section>}
                {groups.map(([group, list]) => {
                    if (group !== NATIONAL_FINALS && !COUNTRY_GROUPS.includes(group)) return <section key={group}><h3 className="mb-2 font-semibold">{group}</h3><div className={grid}>{list.map(card)}{group === addTo && isDesktop && addTile}</div></section>;
                    const chosenHere = list.find(l => l.id === selected);
                    const byFlag = [...new Set(list.map(l => l.flag))].map(flag => [flag, list.filter(l => l.flag === flag)]);
                    const flagClass = (on, light) => cx('size-11 rounded-lg text-xl', on ? 'border-2 border-blue-300' : 'border border-transparent', light ? 'bg-gray-200 hover:bg-gray-300' : cx('hover:bg-gray-600', on ? 'bg-gray-900' : 'bg-gray-700'));
                    return (
                        <section key={group}>
                            <h3 className="mb-2 font-semibold">{group}{chosenHere && <span className="ml-2 text-xs font-normal text-blue-300">{chosenHere.name}</span>}</h3>
                            <div className="flex flex-wrap gap-2">
                                {byFlag.map(([flag, options]) => {
                                    const on = options.some(l => l.id === selected);
                                    if (options.length === 1) return <button key={flag} type="button" aria-pressed={on} aria-label={group === NATIONAL_FINALS ? `${options[0].name}, ${countryName(flag)}` : options[0].name} title={options[0].name} onClick={() => setSelected(options[0].id)} className={flagClass(on, options[0].color === 'blue' && group === HEARTS)}>{group === HEARTS ? <img src={logoUrl(options[0])} alt="" loading="lazy" className="mx-auto h-8" /> : flag}</button>;
                                    return <Menu key={flag} width={240} items={options.map(l => ({ label: l.name, checked: l.id === selected, onSelect: () => setSelected(l.id) }))} trigger={props => <button type="button" aria-label={`${countryName(flag)}: ${options.length} logos`} title={options.map(l => l.name).join(', ')} className={flagClass(on)} {...props}>{flag}</button>} />;
                                })}
                            </div>
                        </section>
                    );
                })}
                {isDesktop && !addTo && <div className={grid}>{addTile}</div>}
                {!shown.length && <p className="text-gray-300">No logos match “{query}”.</p>}
            </div>
        </Dialog>
    );
}

const draftLogo = (file, name = guessName(file.name)) => ({ key: newId(), file, name, group: guessGroup(name), flag: guessFlag(name), scale: 1 });
const isComplete = (l) => l.name.trim() && (l.group !== NATIONAL_FINALS || l.flag);

// One logo, while working on a post
function AddOne({ groups, onUse, onClose }) {
    const [logo, setLogo] = useState(null); // draftLogo + { blob, url, solid }
    const [forTeam, setForTeam] = useState(true);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const read = async ([file]) => {
        setError('');
        try {
            const { blob, solid } = await readLogoFile(file);
            setLogo({ ...draftLogo(file), blob, solid, url: URL.createObjectURL(blob) });
        } catch (err) {
            setError(err.message);
        }
    };
    const set = (changes) => setLogo(l => ({ ...l, ...changes }));
    const use = async () => {
        setBusy(true);
        setError('');
        try {
            await onUse(logo, forTeam);
        } catch (err) {
            setError(err.message);
        }
        setBusy(false);
    };
    if (!logo) {
        return (
            <Dialog title="Add a logo" onClose={onClose}>
                <DropLogos onFiles={read} />
                {error && <p role="alert" className="mt-3 text-red-300">{error}</p>}
            </Dialog>
        );
    }
    return (
        <Dialog title="Add a logo" mobile="sheet" onClose={onClose} footer={<><Button disabled={busy} onClick={() => pickFiles(read)}>Choose another</Button><Button variant="primary" disabled={busy || !isComplete(logo)} onClick={use}>{busy ? 'Adding…' : 'Use this logo'}</Button></>}>
            <div className="space-y-4">
                <LogoPreview src={logo.url} scale={logo.scale} />
                <Slider label="Size" {...SIZE} step={0.01} value={logo.scale} display={`${Math.round(logo.scale * 100)}%`} onChange={scale => set({ scale })} />
                <div className="flex gap-3">
                    <TextField label="Name" className="flex-1 min-w-0" value={logo.name} onChange={name => set({ name })} />
                    <GroupSelect className="flex-1 min-w-0" value={logo.group} groups={groups} onChange={group => set({ group })} />
                    {logo.group === NATIONAL_FINALS && <Field label="Flag"><FlagPicker value={logo.flag} onChange={flag => set({ flag })} /></Field>}
                </div>
                <label className="flex items-center gap-2.5">
                    <input type="checkbox" checked={forTeam} onChange={e => setForTeam(e.target.checked)} className="size-5 accent-blue-600" />
                    <span><span className="block font-medium">Save for the whole team</span><span className="block text-xs text-gray-400">{forTeam ? 'Everyone can pick it next time' : 'Only this post and its project file will have it'}</span></span>
                </label>
                {logo.solid ? <SolidWarning /> : <p className="text-xs text-gray-400">Placed exactly as it is. Use an SVG or a PNG with a transparent background.</p>}
                {error && <p role="alert" className="text-red-300">{error}</p>}
            </div>
        </Dialog>
    );
}

const SolidWarning = () => <p className="flex gap-1.5 text-xs text-gray-200"><TriangleAlert className="size-4 shrink-0 text-yellow-300" aria-hidden />This file has a solid background, so it will show as a box</p>;

function DropLogos({ onFiles, multiple }) {
    const [over, setOver] = useState(false);
    return (
        <div
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); }}
            className={cx('flex h-28 flex-col items-center justify-center gap-2.5 rounded-lg border border-dashed bg-gray-900', over ? 'border-blue-300' : 'border-gray-500')}
        >
            <span className="font-medium">Drop SVG or PNG {multiple ? 'files' : 'file'} here</span>
            <Button small icon={FileUp} onClick={() => pickFiles(onFiles, multiple)}>Choose {multiple ? 'files' : 'file'}</Button>
        </div>
    );
}

// Several logos at once, for the team
function AddSeveral({ groups, onAdd, onClose }) {
    const [list, setList] = useState([]);
    const [problems, setProblems] = useState([]);
    const [busy, setBusy] = useState(false);
    const read = async (files) => {
        setProblems([]);
        for (const file of files) {
            try {
                const { blob, solid } = await readLogoFile(file);
                setList(l => [...l, { ...draftLogo(file), blob, solid, url: URL.createObjectURL(blob) }]);
            } catch (err) {
                setProblems(p => [...p, err.message]);
            }
        }
    };
    const set = (key, changes) => setList(l => l.map(x => (x.key === key ? { ...x, ...changes } : x)));
    const add = async () => {
        setBusy(true);
        try {
            await onAdd(list);
            onClose();
        } catch (err) {
            setProblems([err.message]);
            setBusy(false);
        }
    };
    const count = `${list.length} logo${list.length === 1 ? '' : 's'}`;
    return (
        <Dialog title="Add logos" subtitle="The whole team will be able to use them" width={640} mobile="full" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy || !list.length || !list.every(isComplete)} onClick={add}>{busy ? 'Adding…' : `Add ${list.length ? count : 'logos'}`}</Button></>}>
            <div className="space-y-5">
                <DropLogos multiple onFiles={read} />
                {problems.map(p => <p key={p} role="alert" className="text-red-300">{p}</p>)}
                {list.length > 0 && (
                    <div>
                        <h3 className="mb-3 font-semibold">{count} to add</h3>
                        <ul className="space-y-3">
                            {list.map(l => (
                                <li key={l.key} className="space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <LogoImage src={l.url} className="h-10 w-18 shrink-0" />
                                        {l.group === NATIONAL_FINALS && <FlagPicker value={l.flag} onChange={flag => set(l.key, { flag })} />}
                                        <input aria-label="Name" value={l.name} onChange={e => set(l.key, { name: e.target.value })} className={cx(fieldClass, 'flex-1 min-w-32')} />
                                        <div className="w-42 [&_label]:sr-only [&>div>div:first-child]:mb-0"><GroupSelect value={l.group} groups={groups} onChange={group => set(l.key, { group })} /></div>
                                        <IconButton label={`Don’t add ${l.name}`} icon={X} variant="ghost" onClick={() => setList(x => x.filter(y => y !== l))} />
                                    </div>
                                    {l.solid && <SolidWarning />}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </Dialog>
    );
}

const ColorSwitch = ({ value, onChange, className }) => <Segmented label="Colour of the official logos" value={value} onChange={onChange} options={[{ value: 'white', label: 'White' }, { value: 'blue', label: 'Dark' }]} className={className} />;

// `logos` is everything, `team` only what the team added or changed
function Manage({ logos, team, status, retry, change, addLogos, onUse, onClose, onBack }) {
    const { post } = useEditor();
    const toast = useToast();
    const isDesktop = useIsDesktop();
    const [query, setQuery] = useState('');
    const [editingId, setEditingId] = useState(isDesktop ? post.eventLogo.logoId : null);
    const [question, setQuestion] = useState(null);
    const [color, setColor] = useState(logos.find(l => l.id === editingId)?.color ?? 'white');
    const inThisColor = logos.filter(l => !l.color || l.color === color);
    const editing = logos.find(l => l.id === editingId) ?? (isDesktop ? inThisColor.find(l => !l.hidden) : null);
    const changeColor = (next) => {
        setColor(next);
        if (editing?.color) setEditingId(inColor(editing, next)?.id ?? null);
    };
    // Both colours of an official logo keep the same name, group and size
    const versions = editing ? versionsOf(editing.id) : [];
    const set = (changes) => change(list => changeLogos(list, versions, changes));
    // The list is long: start at the logo that is open
    const listRef = useRef(null);
    useEffect(() => { listRef.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' }); }, []);
    const replaceFile = () => pickFiles(async ([file]) => {
        const { id } = editing;
        try {
            const { blob, solid } = await readLogoFile(file);
            change(async (list, password) => {
                const fileId = await uploadLogoFile(blob, password);
                return (current) => changeLogos(current, [id], { file: { id: fileId, name: file.name, addedAt: new Date().toISOString() } });
            });
            if (solid) toast.show('This file has a solid background, so it will show as a box', { icon: TriangleAlert });
        } catch (err) {
            toast.show(err.message, { icon: TriangleAlert });
        }
    });

    const found = inThisColor.filter(l => matches(l, query));
    const removed = found.filter(l => l.hidden);
    const listGroups = [...groupsOf(found.filter(l => !l.hidden)), ...(removed.length ? [['Removed', removed]] : [])];
    const listPane = (
        <div className="flex h-full min-h-0 flex-col">
            <div className="flex gap-2 p-4 pb-1"><SearchField label="Search logos" value={query} onChange={setQuery} /><Button icon={Plus} className="px-3" onClick={() => setQuestion('add')}>Add</Button></div>
            <ColorSwitch value={color} onChange={changeColor} className="mx-4 mt-2 mb-1 shrink-0" />
            <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                {listGroups.map(([group, list]) => (
                    <section key={group}>
                        <h3 className="px-2 pt-2.5 pb-1 text-xs text-gray-400">{group}</h3>
                        <ul className="space-y-1">
                            {list.map(l => (
                                <li key={l.id}>
                                    <button type="button" aria-current={(isDesktop && l === editing) || undefined} onClick={() => setEditingId(l.id)} className={cx('flex w-full items-center gap-3 rounded-lg border px-2 min-h-10 max-lg:min-h-13 text-left hover:bg-gray-700', isDesktop && l === editing ? 'border-blue-300 bg-gray-700' : 'border-transparent')}>
                                        {l.group === NATIONAL_FINALS ? <span className="flex h-7 w-13 items-center justify-center rounded bg-gray-700">{l.flag}</span> : <LogoImage src={logoUrl(l)} dark={l.color === 'blue'} className="h-7 w-13 p-1! rounded!" />}
                                        <span className="flex-1 truncate">{l.name}</span>
                                        {l.id === post.eventLogo.logoId && post.eventLogo.on && <span className="text-xs text-blue-300">In use</span>}
                                        {!isDesktop && <ChevronRight className="size-4 text-gray-400" aria-hidden />}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
                {!found.length && <p className="p-2 text-gray-300">No logos match “{query}”.</p>}
            </div>
        </div>
    );
    const editor = editing && (editing.hidden ? (
        <div className="space-y-4">
            <LogoPreview src={logoUrl(editing)} scale={editing.scale} dark={editing.color === 'blue'} />
            <p className="text-gray-200">“{editing.name}” is removed, so nobody on the team can pick it.</p>
            <Button icon={RotateCcw} onClick={() => set({ hidden: undefined })}>Bring it back</Button>
        </div>
    ) : (
        <div className="space-y-4">
            <LogoPreview src={logoUrl(editing)} scale={editing.scale} dark={editing.color === 'blue'} />
            <div className="grid grid-cols-2 max-lg:grid-cols-1 gap-3">
                <TextField label="Name" value={editing.name} onChange={name => name.trim() && set({ name })} />
                <div className="flex gap-3">
                    <GroupSelect className="flex-1 min-w-0" value={editing.group} groups={allGroups(logos, editing.flag)} onChange={group => (group === NATIONAL_FINALS && !editing.flag && !guessFlag(editing.name) ? setQuestion('flag') : set({ group, flag: group === NATIONAL_FINALS ? editing.flag || guessFlag(editing.name) : editing.flag }))} />
                    {editing.group === NATIONAL_FINALS && <Field label="Flag"><FlagPicker value={editing.flag} onChange={flag => set({ flag })} /></Field>}
                </div>
            </div>
            <Slider label="Usual size" {...SIZE} step={0.01} value={Math.min(editing.scale, 1)} display={`${Math.round(Math.min(editing.scale, 1) * 100)}%`} onChange={scale => set({ scale })} />
            <div className="flex items-center gap-3 rounded-lg border border-gray-600 bg-gray-900 p-3">
                <FileImage className="size-5 shrink-0 text-gray-300" aria-hidden />
                <div className="min-w-0 flex-1"><div className="truncate">{editing.file.name ?? 'Comes with the app'}</div>{editing.file.addedAt && <div className="text-xs text-gray-400">Added {new Date(editing.file.addedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>}</div>
                <Button small icon={Upload} onClick={replaceFile}>Replace file</Button>
            </div>
            {versions.length > 1 && <p className="text-xs text-gray-400">Name, group and size are for the white and the dark version. Each has its own file.</p>}
            {isBuiltIn(editing.id) && team.some(l => versions.includes(l.id)) && <Button small icon={RotateCcw} onClick={() => setQuestion('restore')}>Restore the original</Button>}
        </div>
    ));
    const sync = <SyncStatus status={status === 'password' ? 'error' : status} onRetry={retry} conflict="Someone else changed the logos at the same time. You see their version; your last change wasn’t saved." />;
    const useButton = editing && !editing.hidden && <Button variant="primary" onClick={() => onUse(editing)}>Use this logo</Button>;
    return (
        <>
            {isDesktop ? (
                <Dialog
                    title="Event logos" width={1000} height={720} onClose={onClose} onBack={onBack} bodyClass="flex flex-col overflow-hidden!" footerStart={sync}
                    footer={editing && !editing.hidden && <><Button variant="dangerOutline" icon={Trash2} onClick={() => setQuestion('delete')}>Delete</Button>{useButton}</>}
                >
                    <SharedNotice text="Shared with everyone. Changes here update the logos for the whole team." />
                    <div className="flex min-h-0 flex-1"><div className="w-80 shrink-0 border-r border-gray-700">{listPane}</div><div key={editing?.id} className="flex-1 overflow-y-auto p-6">{editor}</div></div>
                </Dialog>
            ) : (
                <Dialog
                    key={editing ? 'edit' : 'list'} title={editing ? editing.name : 'Event logos'} mobile="full" bodyClass="flex flex-col overflow-hidden!" onClose={onClose} onBack={editing ? () => setEditingId(null) : onBack}
                    actions={editing && !editing.hidden && <IconButton label="Delete" icon={Trash2} variant="ghost" className="text-red-300" onClick={() => setQuestion('delete')} />} footer={useButton}
                >
                    <SharedNotice text="Changes update everyone’s logos">{status !== 'synced' && sync}</SharedNotice>
                    {editing ? <div className="min-h-0 flex-1 overflow-y-auto p-4">{editor}</div> : listPane}
                </Dialog>
            )}
            {question === 'add' && <AddSeveral groups={allGroups(logos)} onAdd={addLogos} onClose={() => setQuestion(null)} />}
            {question === 'flag' && (
                <Dialog title="Which country is it for?" onClose={() => setQuestion(null)}>
                    <p className="mb-3 text-gray-200">Logos in National finals show the country’s flag.</p>
                    <div className="grid grid-cols-7 gap-2">{COUNTRIES.map(c => <button key={c.flag} type="button" title={c.name} aria-label={c.name} onClick={() => { set({ group: NATIONAL_FINALS, flag: c.flag }); setQuestion(null); }} className="size-11 rounded-lg bg-gray-700 text-xl hover:bg-gray-600">{c.flag}</button>)}</div>
                </Dialog>
            )}
            {question === 'restore' && (
                <Confirm title={`Restore the original “${editing.name}”?`} cancel="Cancel" confirm="Restore" icon={RotateCcw} onClose={() => setQuestion(null)} onConfirm={() => { change(list => list.filter(l => !versions.includes(l.id))); setQuestion(null); }}>
                    The team’s changes to its name, group, size and files are undone for everyone.
                </Confirm>
            )}
            {question === 'delete' && (
                <Confirm title={`Delete “${editing.name}” for everyone?`} cancel="Keep it" confirm="Delete logo" icon={Trash2} danger onClose={() => setQuestion(null)} onConfirm={() => { change(list => removeLogos(list, versions)); setQuestion(null); setEditingId(null); }}>
                    The whole team loses this logo{versions.length > 1 && ', white and dark'}. Drafts and posts that already use it keep their copy.{isBuiltIn(editing.id) && ' You can bring it back from “Removed”, at the end of the list.'}
                </Confirm>
            )}
        </>
    );
}

export function LogoDialogs({ onClose }) {
    const { post, slide, dispatch } = useEditor();
    const { logos, status, update, retry } = useTeamLogos();
    const everything = useMemo(() => withBuiltIn(logos ?? []), [logos]);
    const all = useMemo(() => everything.filter(l => !l.hidden), [everything]);
    const toast = useToast();
    const [view, setView] = useState('choose');
    const [selected, setSelected] = useState(null);
    const [busy, setBusy] = useState(false);
    const [asking, setAsking] = useState(null); // what to do once the password is known
    const allowed = useRef(!!savedPassword());

    useEffect(() => {
        if (logos && selected === null) setSelected(all.some(l => l.id === post.eventLogo.logoId) ? post.eventLogo.logoId : post.eventLogo.assetId ? 'own' : (all.find(l => l.color === (slide.logo === 'black' ? 'blue' : 'white')) ?? all[0])?.id ?? null);
    }, [logos, all, selected, post.eventLogo, slide.logo]);
    // The remembered password no longer works: ask again, then save what is waiting
    useEffect(() => { if (status === 'password') { allowed.current = false; setAsking({ run: retry }); } }, [status, retry]);

    const withPassword = (run) => {
        if (allowed.current) return run(savedPassword());
        return new Promise((resolve, reject) => setAsking({ run: (p) => Promise.resolve(run(p)).then(resolve, reject), cancel: () => reject(new Error('Saving for the team needs the posting password')) }));
    };
    // `fn` returns the new list, or does something first and returns a function that does
    const change = (fn) => withPassword(async (password) => {
        const result = fn.length > 1 ? await fn(logos, password) : fn;
        await update(result);
    }).catch(err => toast.show(err.message, { icon: TriangleAlert }));

    const toTeamLogo = async (l, password) => ({
        id: newId(), name: l.name.trim(), group: l.group, flag: l.group === NATIONAL_FINALS ? l.flag : '', scale: l.scale,
        file: { id: await uploadLogoFile(l.blob, password), name: l.file.name, addedAt: new Date().toISOString() },
    });
    const addLogos = (list) => withPassword(async (password) => {
        const added = [];
        for (const l of list) added.push(await toTeamLogo(l, password));
        await update(current => [...current, ...added]);
        return added;
    });
    const place = (logo, asset) => {
        dispatch({ type: 'setEventLogo', changes: { on: true, logoId: logo.id ?? null, name: logo.name, assetId: asset.id, scale: logo.scale } });
        onClose();
    };
    const useLogo = async (logo) => {
        if (!logo) { dispatch({ type: 'setEventLogo', changes: { on: true } }); onClose(); return; } // the post's own copy
        setBusy(true);
        try {
            const response = await fetch(logoUrl(logo));
            if (!response.ok) throw new Error();
            place(logo, await addAsset(await response.blob(), `${logo.name}.png`));
        } catch {
            toast.show('The logo couldn’t be loaded. Try again.', { icon: TriangleAlert });
            setBusy(false);
        }
    };

    if (!logos) return <Dialog title="Choose an event logo" onClose={onClose}><p role="status" className="text-gray-300">Loading logos…</p></Dialog>;
    return (
        <>
            {view === 'choose' && <Choose logos={all} selected={selected} setSelected={setSelected} busy={busy} onUse={() => useLogo(all.find(l => l.id === selected))} onAdd={() => setView('add')} onManage={() => setView('manage')} onClose={onClose} />}
            {view === 'add' && (
                <AddOne
                    groups={allGroups(logos)} onClose={() => setView('choose')}
                    onUse={async (logo, forTeam) => {
                        const saved = forTeam ? (await addLogos([logo]))[0] : { name: logo.name.trim(), scale: logo.scale };
                        place(saved, await addAsset(logo.blob, `${saved.name}.png`));
                    }}
                />
            )}
            {view === 'manage' && <Manage logos={everything} team={logos} status={status} retry={retry} change={change} addLogos={addLogos} onUse={useLogo} onClose={onClose} onBack={() => setView('choose')} />}
            {asking && (
                <PasswordDialog title="Change the team’s logos" confirm="Continue" onClose={() => { asking.cancel?.(); setAsking(null); }} onDone={(p) => { allowed.current = true; const { run } = asking; setAsking(null); run(p); }}>
                    Changes here are for the whole team, so they need the posting password.
                </PasswordDialog>
            )}
        </>
    );
}
