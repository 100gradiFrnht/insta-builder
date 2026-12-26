// Puts the editor together: the bars, the slide, the settings and the windows on top.
import { useEffect, useRef, useState } from 'react';
import { Download, FilePlus2, FolderOpen, Image, Pencil, Redo2, Save, ScrollText, Tag, Type } from 'lucide-react';
import { EditorProvider, useEditor } from './hooks/useEditor';
import useSharedBannerPresets from './utils/useSharedBannerPresets';
import { presetDots } from './utils/bannerPresets';
import { ToastProvider } from './components/ui/Toast';
import { Segmented, cx, useIsDesktop } from './components/ui/controls';
import { Dialog } from './components/ui/Dialog';
import { MobileTopBar, TopBar } from './components/editor/TopBar';
import { MobileSlideBar, SlideRail } from './components/editor/Slides';
import { Stage } from './components/editor/Stage';
import { ImagePanel } from './components/editor/ImagePanel';
import { BannerPanel } from './components/editor/BannerPanel';
import { TextPanel } from './components/editor/TextPanel';
import { OpenProjectDialog, RenameDialog, SaveProjectDialog } from './components/project/ProjectDialogs';
import { BlueskyImport } from './components/project/BlueskyImport';
import { PresetManager } from './components/presets/PresetManager';
import { LogoDialogs } from './components/logos/LogoDialogs';
import { PublishDialog } from './components/publish/PublishDialog';
import { PublishingLog } from './components/publish/PublishingLog';

const TABS = [['image', 'Image', Image], ['banner', 'Banner', Tag], ['text', 'Text', Type]];

// Slides follow when someone edits the shared preset they use
function usePresetUpdates(presets) {
    const { dispatch } = useEditor();
    const before = useRef(presets);
    useEffect(() => {
        const old = new Map(before.current.map(p => [p.id, p]));
        before.current = presets;
        for (const preset of presets) {
            const previous = old.get(preset.id);
            if (!previous || JSON.stringify(previous) === JSON.stringify(preset)) continue;
            dispatch({ type: 'presetChanged', silent: true, before: previous, after: preset, dotsBefore: presetDots(previous), dotsAfter: presetDots(preset) });
        }
    }, [presets, dispatch]);
}

function Editor() {
    const { post, slide, dispatch, newPost, redo, canRedo, ready } = useEditor();
    const isDesktop = useIsDesktop();
    const shared = useSharedBannerPresets();
    usePresetUpdates(shared.presets);
    const [tab, setTab] = useState('text');
    const [target, setTarget] = useState('photo');
    const [safeArea, setSafeArea] = useState(false);
    const [open, setOpen] = useState(null); // the window on top
    const close = () => setOpen(null);
    const settings = useRef(null);
    useEffect(() => { settings.current?.scrollTo(0, 0); }, [tab, isDesktop]);
    useEffect(() => { setTarget('photo'); }, [slide.id]);

    const projectItems = [
        { label: 'Save project file', hint: 'Download a .json to send to a teammate', icon: Save, onSelect: () => setOpen('save') },
        { label: 'Open project file', hint: 'Continue from a .json someone sent you', icon: FolderOpen, onSelect: () => setOpen('open') },
        { label: 'Start a new post', hint: 'Clears this one. You can undo it', icon: FilePlus2, onSelect: newPost },
        { label: 'Publishing log', hint: 'See what was sent to Buffer and any errors', icon: ScrollText, onSelect: () => setOpen('log') },
        !isDesktop && { label: 'Import from Bluesky', hint: 'Fill the post from a link', icon: Download, onSelect: () => setOpen('import') },
        { label: 'Rename', hint: 'For file names and the publishing log', icon: Pencil, onSelect: () => setOpen('rename') },
        !isDesktop && canRedo && { label: 'Redo', hint: 'Bring back what you just undid', icon: Redo2, onSelect: redo },
    ];
    const panels = {
        image: <ImagePanel target={target} setTarget={setTarget} isDesktop={isDesktop} onChooseLogo={() => setOpen('logo')} />,
        banner: <BannerPanel presets={shared.presets} onManage={() => setOpen('presets')} />,
        text: <TextPanel />,
    };
    // Nothing can be changed until the draft is open: it would replace those changes
    const inert = ready ? undefined : '';
    const stage = { target, setTarget, safeArea, setSafeArea };

    return (
        <>
            <h1 className="sr-only">Post editor: {post.name}</h1>
            {isDesktop ? (
                <div inert={inert} className="flex h-dvh flex-col">
                    <TopBar projectItems={projectItems} onImport={() => setOpen('import')} onPublish={() => setOpen('publish')} />
                    <div className="flex min-h-0 flex-1">
                        <SlideRail />
                        <Stage {...stage} />
                        <aside aria-label="Settings" className="flex w-90 shrink-0 flex-col border-l border-gray-700 bg-gray-800">
                            <div className="p-4"><Segmented label="Settings for" value={tab} onChange={setTab} options={TABS.map(([value, label]) => ({ value, label }))} className="[&>button]:h-9" /></div>
                            <div ref={settings} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{panels[tab]}</div>
                        </aside>
                    </div>
                </div>
            ) : (
                <div inert={inert} className="flex h-dvh flex-col bg-gray-800">
                    <MobileTopBar onProject={() => setOpen('project')} onPublish={() => setOpen('publish')} />
                    <main className="shrink-0 bg-gray-900 pt-3">
                        <Stage compact {...stage} />
                        <MobileSlideBar safeArea={safeArea} setSafeArea={setSafeArea} />
                    </main>
                    <section ref={settings} aria-label={`${tab} settings`} className="min-h-0 flex-1 overflow-y-auto p-4">{panels[tab]}</section>
                    <nav aria-label="Settings for" className="flex shrink-0 border-t border-gray-700 pb-[env(safe-area-inset-bottom)]">
                        {TABS.map(([value, label, Icon]) => (
                            <button key={value} type="button" aria-current={tab === value || undefined} onClick={() => setTab(value)} className={cx('-mt-px flex h-16 flex-1 flex-col items-center justify-center gap-1 border-t-2 text-xs', tab === value ? 'border-blue-300 text-blue-300' : 'border-transparent text-gray-300')}>
                                <Icon className="size-5" aria-hidden />{label}
                            </button>
                        ))}
                    </nav>
                </div>
            )}

            {open === 'project' && (
                <Dialog title={post.name} mobile="sheet" onClose={close} bodyClass="px-2 pb-4">
                    {projectItems.filter(Boolean).map(({ label, hint, icon: Icon, onSelect }) => (
                        <button key={label} type="button" onClick={() => { close(); onSelect(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left hover:bg-gray-700">
                            <Icon className="size-5 shrink-0 text-gray-300" aria-hidden />
                            <span><span className="block font-medium">{label}</span><span className="block text-xs text-gray-400">{hint}</span></span>
                        </button>
                    ))}
                </Dialog>
            )}
            {open === 'rename' && <RenameDialog onClose={close} />}
            {open === 'save' && <SaveProjectDialog presets={shared.presets} onClose={close} />}
            {open === 'open' && <OpenProjectDialog onClose={close} onGoToPresets={() => setOpen('presets')} />}
            {open === 'import' && <BlueskyImport presets={shared.presets} onClose={close} />}
            {open === 'presets' && (
                <PresetManager
                    shared={shared} usedId={slide.banner.preset.id} onClose={close}
                    onUse={preset => dispatch({ type: 'usePreset', slideId: slide.id, preset, dots: presetDots(preset) })}
                />
            )}
            {open === 'logo' && <LogoDialogs onClose={close} />}
            {open === 'publish' && <PublishDialog presets={shared.presets} onClose={close} />}
            {open === 'log' && <PublishingLog onClose={close} />}
        </>
    );
}

export default function App() {
    return <ToastProvider><EditorProvider><Editor /></EditorProvider></ToastProvider>;
}
