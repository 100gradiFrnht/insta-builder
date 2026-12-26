import { ArrowDown, ArrowUp, ChevronDown, Ellipsis, Grid3x3, Plus, RectangleHorizontal, RectangleVertical, Smartphone, Square, Trash2 } from 'lucide-react';
import { ASPECT_RATIOS } from '../../utils/constants';
import { createSlide } from '../../model/post';
import { useEditor } from '../../hooks/useEditor';
import { Button, IconButton, cx } from '../ui/controls';
import { Menu } from '../ui/Menu';
import { SlideThumbnail } from './SlideCanvas';

export const SIZE_ICONS = { '4:5': RectangleVertical, '1:1': Square, '9:16': Smartphone, '16:9': RectangleHorizontal };

function useSlideActions() {
    const { post, slide, slideIndex, selectSlide, dispatch, dispatchWithUndo } = useEditor();
    return {
        add: () => {
            const added = createSlide();
            dispatch({ type: 'addSlide', after: slide.id, slide: added });
            selectSlide(added.id);
        },
        menu: [
            { label: 'Move earlier', icon: ArrowUp, disabled: slideIndex === 0, onSelect: () => dispatch({ type: 'moveSlide', slideId: slide.id, by: -1 }) },
            { label: 'Move later', icon: ArrowDown, disabled: slideIndex === post.slides.length - 1, onSelect: () => dispatch({ type: 'moveSlide', slideId: slide.id, by: 1 }) },
            {
                label: 'Delete slide', icon: Trash2, danger: true, disabled: post.slides.length === 1,
                onSelect: () => dispatchWithUndo({ type: 'deleteSlide', slideId: slide.id }, `Slide ${slideIndex + 1} deleted`),
            },
        ],
    };
}

export function SlideRail() {
    const { post, slide, selectSlide } = useEditor();
    const { add, menu } = useSlideActions();
    return (
        <nav aria-label="Slides" className="flex w-28 shrink-0 flex-col items-center gap-3 overflow-y-auto border-r border-gray-700 bg-gray-800 py-4">
            <h2 className="text-xs text-gray-200">Slides</h2>
            <ol className="contents">
                {post.slides.map((s, i) => {
                    const open = s.id === slide.id;
                    return (
                        <li key={s.id} className="flex flex-col items-center gap-1">
                            <button
                                type="button"
                                aria-label={`Slide ${i + 1}`}
                                aria-current={open || undefined}
                                onClick={() => selectSlide(s.id)}
                                className={cx('rounded-lg border-2 p-[3px]', open ? 'border-blue-600' : 'border-transparent hover:border-gray-600')}
                            >
                                <SlideThumbnail slide={s} width={68} />
                            </button>
                            <div className="flex h-6 items-center text-xs text-gray-300">
                                {i + 1}
                                {open && (
                                    <Menu
                                        items={menu}
                                        width={240}
                                        trigger={props => <button type="button" aria-label={`Slide ${i + 1} options`} className="ml-1.5 rounded p-1 text-gray-100 hover:bg-gray-700" {...props}><Ellipsis className="size-4" aria-hidden /></button>}
                                    />
                                )}
                            </div>
                        </li>
                    );
                })}
            </ol>
            <button type="button" aria-label="Add slide" title="Add a slide after this one" onClick={add} className="flex h-12 w-[78px] shrink-0 items-center justify-center rounded-lg border border-gray-500 hover:bg-gray-700">
                <Plus className="size-[18px]" aria-hidden />
            </button>
        </nav>
    );
}

// On phones: size, slides and the safe area in one row under the picture
export function MobileSlideBar({ safeArea, setSafeArea }) {
    const { post, slide, selectSlide, dispatch } = useEditor();
    const { add, menu } = useSlideActions();
    return (
        <div className="flex items-center gap-4 px-4 py-3">
            <Menu
                width={260}
                items={Object.entries(ASPECT_RATIOS).map(([size, { name }]) => ({
                    label: `${size} ${name}`, icon: SIZE_ICONS[size], checked: size === post.size, onSelect: () => dispatch({ type: 'setSize', size }),
                }))}
                trigger={props => <Button className="px-3" aria-label={`Size: ${post.size}`} {...props}>{post.size}<ChevronDown className="size-4" aria-hidden /></Button>}
            />
            <div className="flex flex-1 overflow-x-auto [scrollbar-width:none]">
                <div className="mx-auto flex gap-2">
                    {post.slides.map((s, i) => {
                        const label = String(i + 1);
                        const classes = 'size-11 shrink-0 rounded-lg font-medium';
                        if (s.id !== slide.id) return <button key={s.id} type="button" aria-label={`Slide ${label}`} onClick={() => selectSlide(s.id)} className={cx(classes, 'bg-gray-700')}>{label}</button>;
                        // Tapping the open slide again opens its menu
                        return (
                            <Menu
                                key={s.id}
                                items={menu}
                                width={240}
                                trigger={props => <button type="button" aria-label={`Slide ${label}, open. Show options`} aria-current="true" className={cx(classes, 'bg-blue-600')} {...props}>{label}</button>}
                            />
                        );
                    })}
                    <IconButton label="Add slide" icon={Plus} onClick={add} />
                </div>
            </div>
            <IconButton label="Safe area" icon={Grid3x3} aria-pressed={safeArea} active={safeArea} onClick={() => setSafeArea(!safeArea)} />
        </div>
    );
}
