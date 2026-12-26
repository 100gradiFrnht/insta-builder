import { useEditor } from '../../hooks/useEditor';
import { groupPresets, presetDots } from '../../utils/bannerPresets';
import { Button, Collapse, ColorField, Heading, NumberInput, Section, Select, Slider, Switch, TextField } from '../ui/controls';
import { ALIGNMENTS, FontRow, TEXT_CASES } from './TextPanel';

export function BannerPanel({ presets, onManage }) {
    const { post, slide, dispatch } = useEditor();
    const { banner } = slide;
    const set = (changes, group) => dispatch({ type: 'setBanner', slideId: slide.id, changes, group });
    const setStyle = (changes) => dispatch({ type: 'setBannerStyle', slideId: slide.id, changes, group: `banner-${Object.keys(changes)}` });
    const fromFile = post.filePresets.filter(p => !presets.some(q => q.id === p.id));
    const all = [...presets, ...fromFile];
    const usePreset = (id) => {
        const preset = all.find(p => p.id === id);
        if (preset) dispatch({ type: 'usePreset', slideId: slide.id, preset, dots: presetDots(preset) });
    };
    const options = (list) => list.map(p => <option key={p.id} value={p.id}>{p.name}</option>);
    return (
        <>
            <Section>
                <div className="flex items-center justify-between min-h-6">
                    <Heading>Show banner</Heading>
                    <Switch label="Show banner" checked={banner.on} onChange={on => set({ on })} />
                </div>
                <Select label="Preset" aside={<Button variant="link" onClick={onManage}>Manage presets</Button>} value={banner.preset.id} onChange={usePreset}>
                    {/* The slide keeps its preset even when the team deletes it */}
                    {!all.some(p => p.id === banner.preset.id) && <option value={banner.preset.id}>{banner.preset.name}</option>}
                    {groupPresets(presets).map(([group, items]) => (group ? <optgroup key={group} label={group}>{options(items)}</optgroup> : options(items)))}
                    {fromFile.length > 0 && <optgroup label="From the project file">{options(fromFile)}</optgroup>}
                </Select>
                <TextField label="Banner text" value={banner.text} onChange={text => set({ text }, `banner-text-${slide.id}`)} />
            </Section>
            <Section>
                <Heading>Style</Heading>
                <ColorField label="Color" value={banner.style.color} onChange={color => setStyle({ color })} />
                <Slider label="Opacity" min={0} max={1} step={0.01} value={banner.style.opacity} display={`${Math.round(banner.style.opacity * 100)}%`} onChange={opacity => setStyle({ opacity })} />
                <FontRow style={banner.style} set={setStyle} alignments={ALIGNMENTS.slice(0, 3)} />
            </Section>
            <Section>
                <Collapse title="More options" hint="Letter spacing, text case">
                    <div className="flex items-center justify-between gap-3">
                        <label htmlFor="letter-spacing" className="text-xs text-gray-200">Letter spacing (%)</label>
                        <NumberInput id="letter-spacing" value={Math.round(banner.style.letterSpacing * 100)} min={-100} max={500} onChange={v => setStyle({ letterSpacing: v / 100 })} className="w-19!" />
                    </div>
                    <Select label="Text case" value={banner.style.textCase} onChange={textCase => setStyle({ textCase })}>
                        {TEXT_CASES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </Select>
                </Collapse>
            </Section>
        </>
    );
}
