import { useEffect, useRef, useState } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, GripVertical, Italic, List, Plus, Trash2 } from 'lucide-react';
import { useEditor } from '../../hooks/useEditor';
import { slideEmoji } from '../../model/post';
import { LIMITS, applyListDots, countX, stripMarkdown } from '../../utils/socialPosts';
import { Button, Checkbox, Collapse, ColorField, Heading, IconButton, NumberField, NumberInput, Section, Segmented, Select, cx, fieldClass } from '../ui/controls';

export const FONTS = ['Helvetica Neue', 'Singing Sans'];
export const TEXT_CASES = [['default', 'As typed'], ['uppercase', 'UPPERCASE'], ['lowercase', 'lowercase'], ['titlecase', 'Title Case'], ['sentencecase', 'Sentence case']];
export const ALIGNMENTS = [
    { value: 'left', icon: AlignLeft, ariaLabel: 'Align left' }, { value: 'center', icon: AlignCenter, ariaLabel: 'Center' },
    { value: 'right', icon: AlignRight, ariaLabel: 'Align right' }, { value: 'justify', icon: AlignJustify, ariaLabel: 'Justify' },
];

// How long the post made from this textbox gets on X, without the emoji in front
const useCount = (textbox, slide) => {
    const text = stripMarkdown(textbox.text).trim();
    const flagless = textbox.dotted && textbox.dotFirstLine;
    return {
        count: countX(textbox.dotted ? applyListDots(text, slide.banner.preset.dots, textbox.dotFirstLine) : text),
        limit: flagless ? LIMITS.x : LIMITS.x - 3, // an emoji counts as 2, plus a space
    };
};

// Grows with its text
export function AutoTextarea({ className, minRows = 2, ...props }) {
    const ref = useRef(null);
    useEffect(() => {
        const el = ref.current;
        const resize = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };
        resize();
        const observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width !== el.lastWidth) { el.lastWidth = entry.contentRect.width; resize(); } });
        observer.observe(el);
        return () => observer.disconnect();
    }, [props.value]);
    return <textarea ref={ref} rows={minRows} className={cx(fieldClass, 'py-2.5 resize-none overflow-hidden block', className)} {...props} />;
}

function TextboxCard({ textbox, index, count: total, selected, onSelect, drag }) {
    const { slide, dispatch, dispatchWithUndo } = useEditor();
    const input = useRef(null);
    const { count, limit } = useCount(textbox, slide);
    const over = count > limit;
    const set = (changes, group) => dispatch({ type: 'setTextbox', textboxId: textbox.id, changes, group });
    const name = `Textbox ${index + 1}`;
    const insert = (emoji) => {
        const el = input.current.querySelector('textarea');
        const at = selected ? el.selectionStart : textbox.text.length;
        set({ text: textbox.text.slice(0, at) + emoji + textbox.text.slice(at) });
        requestAnimationFrame(() => { el.focus(); el.setSelectionRange(at + emoji.length, at + emoji.length); });
    };
    return (
        <li
            ref={input}
            data-textbox
            onFocusCapture={onSelect}
            onClick={onSelect}
            className={cx('rounded-xl border p-3 space-y-2.5', selected ? 'border-blue-600' : 'border-gray-600', drag.active === index && 'bg-gray-700')}
        >
            <div className="flex items-center gap-1.5">
                <button
                    type="button"
                    aria-label={`Move ${name}. Use the arrow keys`}
                    title="Drag to reorder"
                    disabled={total === 1}
                    className="-ml-1 p-1 cursor-grab! touch-none rounded text-gray-400 disabled:cursor-default!"
                    onPointerDown={e => drag.start(e, index)}
                    onKeyDown={(e) => {
                        const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
                        if (!by) return;
                        e.preventDefault();
                        dispatch({ type: 'moveTextbox', slideId: slide.id, from: index, to: index + by });
                    }}
                >
                    <GripVertical className="size-4" aria-hidden />
                </button>
                <span className="flex-1 font-semibold">{name}</span>
                <span className={cx('text-xs tabular-nums', over ? 'text-red-300 font-semibold' : 'text-gray-400')}>
                    {count} of {limit}{over && ', too long for X'}
                </span>
            </div>
            <AutoTextarea aria-label={`${name} text`} minRows={2} value={textbox.text} onChange={e => set({ text: e.target.value }, `text-${textbox.id}`)} />
            <div className="flex gap-2">
                <Button small icon={List} aria-pressed={textbox.dotted} variant={textbox.dotted ? 'primary' : 'secondary'} onClick={() => set({ dotted: !textbox.dotted })}>Bullets</Button>
                {['🔸', '🔹'].map(e => <button key={e} type="button" aria-label={`Insert ${e}`} title={`Insert ${e}`} onClick={() => insert(e)} className="size-9 max-lg:size-11 rounded-lg bg-gray-700 text-xs hover:bg-gray-600">{e}</button>)}
                <IconButton
                    small
                    label={`Delete ${name}`}
                    icon={Trash2}
                    variant="dangerOutline"
                    className="ml-auto"
                    onClick={(e) => { e.stopPropagation(); dispatchWithUndo({ type: 'deleteTextbox', slideId: slide.id, textboxId: textbox.id }, `${name} deleted`); }}
                />
            </div>
            {textbox.dotted && (
                <Checkbox
                    label="Dot on the first line too"
                    hint={slideEmoji(slide) ? `Instead of ${slideEmoji(slide)} in posts` : slide.banner.preset.dots.join('')}
                    checked={textbox.dotFirstLine}
                    onChange={dotFirstLine => set({ dotFirstLine })}
                />
            )}
        </li>
    );
}

// Reordering with a mouse or finger: the card moves as soon as the pointer passes the middle of its neighbour
function useDragOrder(list) {
    const { slide, dispatch } = useEditor();
    const [active, setActive] = useState(null);
    const step = useRef(0);
    const start = (e, index) => {
        e.preventDefault();
        e.currentTarget.focus();
        const group = `reorder-${++step.current}`;
        let from = index;
        setActive(index);
        const move = ({ clientY }) => {
            const cards = [...list.current.querySelectorAll('[data-textbox]')].map(c => c.getBoundingClientRect());
            const middle = (r) => r.top + r.height / 2;
            let to = from;
            while (to > 0 && clientY < middle(cards[to - 1])) to--;
            while (to < cards.length - 1 && clientY > middle(cards[to + 1])) to++;
            if (to === from) return;
            dispatch({ type: 'moveTextbox', slideId: slide.id, from, to, group });
            from = to;
            setActive(to);
        };
        const stop = () => {
            setActive(null);
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', stop);
            window.removeEventListener('pointercancel', stop);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', stop);
        window.addEventListener('pointercancel', stop);
    };
    return { active, start };
}

export function FontRow({ style, set, alignments = ALIGNMENTS }) {
    return (
        <>
            <div className="flex gap-2">
                <Select label="Font" value={style.fontFamily} onChange={fontFamily => set({ fontFamily })} className="flex-1 min-w-0">
                    {FONTS.map(f => <option key={f}>{f}</option>)}
                </Select>
                <NumberField label="Size" value={style.fontSize} min={1} max={400} onChange={fontSize => set({ fontSize })} className="w-19" />
            </div>
            <div className="flex gap-2">
                <IconButton label="Bold" icon={Bold} aria-pressed={style.fontWeight === 'bold'} active={style.fontWeight === 'bold'} onClick={() => set({ fontWeight: style.fontWeight === 'bold' ? 'normal' : 'bold' })} />
                <IconButton label="Italic" icon={Italic} aria-pressed={style.fontStyle === 'italic'} active={style.fontStyle === 'italic'} onClick={() => set({ fontStyle: style.fontStyle === 'italic' ? 'normal' : 'italic' })} />
                <Segmented label="Alignment" value={style.align} options={alignments} onChange={align => set({ align })} className="flex-1" />
            </div>
        </>
    );
}

export function TextPanel() {
    const { slide, dispatch } = useEditor();
    const [selectedId, setSelectedId] = useState(null);
    const [scope, setScope] = useState('slide');
    const list = useRef(null);
    const drag = useDragOrder(list);
    const selected = slide.textboxes.find(t => t.id === selectedId) ?? slide.textboxes[0];
    const style = selected?.style;
    const setStyle = (changes) => dispatch({ type: 'setTextStyle', scope, slideId: slide.id, textboxId: selected.id, changes, group: `style-${scope}-${Object.keys(changes)}` });
    return (
        <>
            <Section>
                <ol ref={list} className="space-y-3">
                    {slide.textboxes.map((t, i) => (
                        <TextboxCard key={t.id} textbox={t} index={i} count={slide.textboxes.length} selected={t === selected} onSelect={() => setSelectedId(t.id)} drag={drag} />
                    ))}
                </ol>
                <button
                    type="button"
                    onClick={() => dispatch({ type: 'addTextbox', slideId: slide.id })}
                    className="flex h-10 max-lg:h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-gray-500 font-medium text-blue-300 hover:bg-gray-700"
                >
                    <Plus className="size-[18px]" aria-hidden />Add textbox
                </button>
            </Section>
            {style && (
                <>
                    <Section>
                        <Heading>Style</Heading>
                        <div>
                            <div className="mb-1.5 text-xs text-gray-200" aria-hidden>Apply to</div>
                            <Segmented label="Apply to" value={scope} onChange={setScope} options={[{ value: 'textbox', label: 'This textbox' }, { value: 'slide', label: 'This slide' }, { value: 'all', label: 'All slides' }]} />
                        </div>
                        <FontRow style={style} set={setStyle} />
                        <ColorField label="Color" value={style.color} onChange={color => setStyle({ color })} />
                    </Section>
                    <Section>
                        <Collapse title="More options" hint="Text case, margins">
                            <Select label="Text case" value={style.textCase} onChange={textCase => setStyle({ textCase })}>
                                {TEXT_CASES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </Select>
                            <div className="flex items-center justify-between gap-3">
                                <label htmlFor="text-margin" className="text-xs text-gray-200">Space between textboxes{scope === 'all' ? ', all slides' : ''}</label>
                                <NumberInput id="text-margin" value={slide.textMargin} min={0} max={500} onChange={margin => dispatch({ type: 'setTextMargin', scope, slideId: slide.id, margin, group: 'margin' })} className="w-19!" />
                            </div>
                        </Collapse>
                    </Section>
                </>
            )}
        </>
    );
}
