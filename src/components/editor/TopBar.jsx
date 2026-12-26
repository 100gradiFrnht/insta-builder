import { Check, ChevronDown, Copy, Download, FileText, Image, Images, LoaderCircle, Menu as MenuIcon, Redo2, Share, Share2, TriangleAlert, Undo2, Upload } from 'lucide-react';
import { ASPECT_RATIOS } from '../../utils/constants';
import { useEditor } from '../../hooks/useEditor';
import { useExport } from '../../hooks/useExport';
import { Button, IconButton, Segmented, cx } from '../ui/controls';
import { Menu } from '../ui/Menu';

function DraftState() {
    const { draftState } = useEditor();
    const [Icon, text] = {
        none: [null, ''], saving: [LoaderCircle, 'Saving…'], saved: [Check, 'Draft saved'], failed: [TriangleAlert, 'Draft not saved'],
    }[draftState];
    return (
        <span role="status" className={cx('flex items-center gap-1.5 text-xs whitespace-nowrap', draftState === 'failed' ? 'text-red-300' : 'text-gray-400')}>
            {Icon && <Icon className="size-3.5" aria-hidden />}{text}
        </span>
    );
}

const exportItems = ({ exportSlide, exportAll }, count) => [
    { label: 'This slide as PNG', icon: Image, onSelect: exportSlide },
    count > 1 && { label: `All ${count} slides as PNG`, icon: Images, onSelect: exportAll },
];

export function TopBar({ projectItems, onImport, onPublish }) {
    const { post, dispatch, undo, redo, canUndo, canRedo } = useEditor();
    const exporting = useExport();
    return (
        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-gray-700 bg-gray-800 px-4">
            <div className="flex min-w-0 flex-1 items-center gap-3">
                <Menu
                    width={340}
                    items={projectItems}
                    trigger={props => (
                        <Button icon={FileText} className="min-w-0 shrink" {...props}>
                            <span className="truncate">{post.name}</span><ChevronDown className="size-4 shrink-0 text-gray-300" aria-hidden />
                        </Button>
                    )}
                />
                <DraftState />
                <div className="flex">
                    <IconButton label="Undo" icon={Undo2} variant="ghost" disabled={!canUndo} onClick={undo} />
                    <IconButton label="Redo" icon={Redo2} variant="ghost" disabled={!canRedo} onClick={redo} />
                </div>
            </div>
            <Segmented
                label="Size"
                value={post.size}
                onChange={size => dispatch({ type: 'setSize', size })}
                options={Object.entries(ASPECT_RATIOS).map(([size, { name }]) => ({ value: size, ariaLabel: `${size} ${name}`, label: <span>{size}<span className="max-xl:hidden"> {name}</span></span> }))}
            />
            <div className="flex flex-1 items-center justify-end gap-2">
                <Button icon={Download} aria-label="Import from Bluesky" onClick={onImport}><span className="max-xl:hidden">From Bluesky</span></Button>
                <Button icon={Copy} aria-label="Copy this slide" onClick={exporting.copy}><span className="max-xl:hidden">Copy</span></Button>
                <Menu
                    width={300}
                    align="end"
                    items={exportItems(exporting, post.slides.length)}
                    trigger={props => <Button icon={Upload} aria-label="Export" {...props}><span className="max-xl:hidden">Export</span><ChevronDown className="size-4 text-gray-300" aria-hidden /></Button>}
                />
                <Button variant="primary" onClick={onPublish}>Publish</Button>
            </div>
        </header>
    );
}

export function MobileTopBar({ onProject, onPublish }) {
    const { post, undo, canUndo } = useEditor();
    const exporting = useExport();
    return (
        <header className="flex h-15 shrink-0 items-center gap-1 border-b border-gray-700 bg-gray-800 px-2">
            <IconButton label="Project menu" icon={MenuIcon} variant="ghost" onClick={onProject} />
            <div className="flex-1"><DraftState /></div>
            <IconButton label="Undo" icon={Undo2} variant="ghost" disabled={!canUndo} onClick={undo} />
            <Menu
                width={300}
                align="end"
                items={[
                    ...exportItems(exporting, post.slides.length),
                    exporting.canShare && { label: 'Share this slide', icon: Share2, onSelect: exporting.share },
                    { label: 'Copy this slide', icon: Copy, onSelect: exporting.copy },
                ]}
                trigger={props => <IconButton label="Export" icon={Share} variant="ghost" {...props} />}
            />
            <Button variant="primary" onClick={onPublish}>Publish</Button>
        </header>
    );
}
