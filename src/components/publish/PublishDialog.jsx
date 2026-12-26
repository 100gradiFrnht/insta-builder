// "Preview and publish": the texts and pictures for every platform, and sending them
import { Component, useState } from 'react';
import { Check, ChevronDown, Clock, Copy, ScrollText, Send, TriangleAlert } from 'lucide-react';
import { useEditor } from '../../hooks/useEditor';
import { usePublish } from '../../hooks/usePublish';
import { instagramCaption, postsToSend, threadPosts } from '../../model/social';
import { MAX_SCHEDULE_DAYS, savedPassword } from '../../utils/bufferClient';
import { LIMITS, MAX_CAROUSEL_SLIDES, countBluesky, countInstagram, countX } from '../../utils/socialPosts';
import { Button, IconButton, Segmented, TextField, cx, fieldClass, useIsDesktop } from '../ui/controls';
import { Confirm, Dialog } from '../ui/Dialog';
import { Menu } from '../ui/Menu';
import { useToast } from '../ui/Toast';
import { SlideThumbnail } from '../editor/SlideCanvas';
import { AutoTextarea } from '../editor/TextPanel';
import { formatDateTime } from '../project/ProjectDialogs';
import { PlatformIcon, platformNames } from '../platforms';
import { AddPictures } from './AddPictures';
import { PublishProgress } from './PublishProgress';
import { PublishingLog } from './PublishingLog';
import { EditedNote, EmojiPicker, ThreadPost } from './ThreadPost';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const pad = (n) => String(n).padStart(2, '0');
const dateValue = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ONLY = { twitter: 'Only on X', bluesky: 'Only on Bluesky' };
const isUrl = (link) => /^https?:\/\/\S+\.\S+/.test(link);

// Reasons not to publish yet
function findProblems(post, services) {
    const problems = [];
    const threadOn = services.some(s => s !== 'instagram');
    if (threadOn) {
        const posts = postsToSend(post);
        const { moreLink } = post;
        if (!posts.length) problems.push('The thread for X and Bluesky is empty');
        posts.forEach((p, i) => {
            const name = p.key === 'more' ? 'The More post' : `Post ${i + 1}`;
            if (services.includes('twitter') && countX(p.text) > LIMITS.x) problems.push(`${name} is too long for X`);
            if (services.includes('bluesky') && countBluesky(p.text) > LIMITS.bluesky) problems.push(`${name} is too long for Bluesky`);
        });
        if (moreLink.trim() && !isUrl(moreLink.trim())) problems.push('The More link should be a full link that starts with https://');
    }
    if (services.includes('instagram')) {
        const { text } = instagramCaption(post);
        if (!text.trim()) problems.push('The Instagram caption is empty');
        if (countInstagram(text) > LIMITS.instagram) problems.push('The Instagram caption is too long');
        if (['9:16', '16:9'].includes(post.size)) problems.push(`Instagram feed posts can’t be ${post.size}. Use 4:5 or 1:1, or turn Instagram off`);
        if (post.slides.length > MAX_CAROUSEL_SLIDES) problems.push(`Instagram allows at most ${MAX_CAROUSEL_SLIDES} slides`);
    }
    return problems;
}

function ScheduleDialog({ dueAt, onSet, onClose }) {
    const start = dueAt ? new Date(dueAt) : new Date(Date.now() + 60 * 60 * 1000);
    const [date, setDate] = useState(dateValue(start));
    const [time, setTime] = useState(`${pad(start.getHours())}:${pad(start.getMinutes())}`);
    const chosen = new Date(`${date}T${time}`);
    const last = new Date(Date.now() + MAX_SCHEDULE_DAYS * 24 * 60 * 60 * 1000);
    const problem = Number.isNaN(chosen.getTime()) ? 'Pick a date and a time' : chosen < Date.now() + 60_000 ? 'Pick a time in the future' : chosen > last ? `Pick a time at most ${MAX_SCHEDULE_DAYS} days ahead` : '';
    return (
        <Dialog title="Schedule" subtitle={`Up to ${MAX_SCHEDULE_DAYS} days ahead`} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!!problem} onClick={() => onSet(chosen.toISOString())}>Set time</Button></>}>
            <div className="flex gap-3">
                <TextField label="Date" type="date" className="flex-1 min-w-0" value={date} min={dateValue(new Date())} max={dateValue(last)} onChange={setDate} />
                <TextField label="Time" type="time" className="flex-1 min-w-0" value={time} onChange={setTime} />
            </div>
            <p className="mt-3 text-xs text-gray-400">Your time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
            {problem && <p role="alert" className="mt-2 text-xs text-red-300">{problem}</p>}
        </Dialog>
    );
}

function ThreadColumn({ entries, services, presets, onAddPictures }) {
    const { post, dispatch } = useEditor();
    const slides = post.slides.map((slide, i) => ({ slide, number: i + 1, posts: entries.filter(e => e.slideId === slide.id) })).filter(s => s.posts.length);
    const link = post.moreLink.trim();
    return (
        <div className="space-y-4">
            {slides.map(({ slide, number, posts }, i) => (
                <section key={slide.id} aria-label={`Slide ${number}`} className={cx('space-y-3', i > 0 && 'border-t border-gray-700 pt-4')}>
                    <div className="flex items-center gap-2 min-h-9">
                        <h3 className="font-semibold">Slide {number}</h3><span className="flex-1 text-xs text-gray-400">{plural(posts.filter(p => !p.removed).length, 'post')}</span>
                        <EmojiPicker slide={slide} presets={presets} />
                    </div>
                    <ol className="space-y-3">
                        {posts.map(e => <ThreadPost key={e.key} entry={e} number={e.number} services={services} startOpen={e === entries[0]} onAddPictures={() => onAddPictures(e.key)} />)}
                    </ol>
                </section>
            ))}
            {!slides.length && <p className="text-gray-300">Add text or a photo to a slide to make a post.</p>}
            <section aria-label="More link" className="space-y-2 border-t border-gray-700 pt-4">
                <TextField label="More link (optional)" type="url" placeholder="https://…" value={post.moreLink} onChange={value => dispatch({ type: 'setMoreLink', link: value, group: 'more-link' })} />
                <p className="text-xs text-gray-400 break-words">{link ? <>The thread ends with a post that says “More: {link}”</> : 'Ends the thread with a post that links to the full story'}</p>
            </section>
        </div>
    );
}

function InstagramColumn({ isDesktop }) {
    const { post, dispatch } = useEditor();
    const toast = useToast();
    const caption = instagramCaption(post);
    const count = countInstagram(caption.text);
    return (
        <div className="space-y-4">
            <div className="flex gap-3 overflow-x-auto pb-1">
                {post.slides.map((s, i) => <SlideThumbnail key={s.id} slide={s} width={(isDesktop ? 256 : 136) * (post.size === '9:16' ? 0.7 : 1)} alt={`Slide ${i + 1}`} className="shrink-0 rounded-lg" />)}
            </div>
            <div className="space-y-2.5 rounded-xl border border-gray-700 bg-gray-900 p-4 max-lg:p-3">
                <div className="flex items-center gap-3">
                    <h3 className="flex-1 font-semibold">Caption</h3>
                    <span className={cx('text-xs tabular-nums', count > LIMITS.instagram ? 'font-semibold text-red-300' : 'text-gray-400')}>{count} of {LIMITS.instagram.toLocaleString('en-US')}</span>
                    <Button small icon={Copy} onClick={() => navigator.clipboard.writeText(caption.text).then(() => toast.show('Caption copied', { icon: Check }), () => toast.show('The caption couldn’t be copied'))}>Copy</Button>
                </div>
                <AutoTextarea aria-label="Instagram caption" className="bg-gray-800!" value={caption.text} onChange={e => dispatch({ type: 'editCaption', text: e.target.value, group: 'caption' })} />
                <EditedNote edited={caption.edited} stale={caption.stale} onReset={() => dispatch({ type: 'resetCaption' })} />
            </div>
        </div>
    );
}

// X and Bluesky as one choice, with a menu for only one of them; Instagram next to it
function PlatformChoice({ thread, setThread, instagram, setInstagram, isDesktop }) {
    const box = (on) => cx('flex h-10 max-lg:h-11 items-center rounded-lg border bg-gray-900', on ? 'border-blue-300' : 'border-gray-500 text-gray-400');
    const tick = (on) => (on ? <Check className="size-4 text-blue-300" aria-hidden /> : <span className="size-4" />);
    const names = { both: 'X and Bluesky', twitter: 'Only X', bluesky: 'Only Bluesky' };
    const [last, setLast] = useState('both');
    return (
        <div className="flex gap-2">
            <div className={box(thread)}>
                <button type="button" role="checkbox" aria-checked={!!thread} aria-label={`Post to ${names[thread ?? last].replace('Only ', '')}`} onClick={() => { if (thread) setLast(thread); setThread(thread ? null : last); }} className="flex h-full items-center gap-2 rounded-l-lg pl-3 pr-1">
                    {tick(thread)}
                    {(thread ?? last) !== 'bluesky' && <PlatformIcon id="twitter" className="size-4" />}
                    {(thread ?? last) !== 'twitter' && <PlatformIcon id="bluesky" className="size-4" />}
                    {isDesktop && <span className="font-medium">{names[thread ?? last]}</span>}
                </button>
                <Menu
                    width={260} items={Object.entries(names).map(([value, label]) => ({ label, icon: thread === value ? Check : undefined, checked: thread === value, onSelect: () => setThread(value) }))}
                    trigger={props => <button type="button" aria-label="Choose X, Bluesky or both" className="flex h-full items-center rounded-r-lg px-2.5" {...props}><ChevronDown className="size-4" aria-hidden /></button>}
                />
            </div>
            <button type="button" role="checkbox" aria-checked={instagram} aria-label="Post to Instagram" onClick={() => setInstagram(!instagram)} className={cx(box(instagram), 'gap-2 px-3')}>
                {tick(instagram)}<PlatformIcon id="instagram" className="size-4" />{isDesktop && <span className="font-medium">Instagram</span>}
            </button>
        </div>
    );
}

function Preview({ presets, onClose }) {
    const { post, newPost } = useEditor();
    const isDesktop = useIsDesktop();
    const { state, error, publish, check, dismiss } = usePublish();
    const [tab, setTab] = useState('thread');
    const [thread, setThread] = useState('both'); // 'both', 'twitter', 'bluesky' or null
    const [instagram, setInstagram] = useState(true);
    const [dueAt, setDueAt] = useState(null);
    const [password, setPassword] = useState(savedPassword);
    const [open, setOpen] = useState(null); // 'schedule', 'confirm', 'log' or the key of the post to add pictures to

    const threadServices = thread === 'both' ? ['twitter', 'bluesky'] : thread ? [thread] : [];
    const services = [...threadServices, ...(instagram ? ['instagram'] : [])];
    let number = 0;
    const entries = threadPosts(post).map(e => ({ ...e, number: e.removed ? null : ++number }));
    const sending = postsToSend(post).length;
    const problems = findProblems(post, services);
    const send = (to) => { setOpen(null); publish(post, { services: to, dueAt, password }); };
    const adding = entries.find(e => e.key === open);

    const shownServices = threadServices.length ? threadServices : ['twitter', 'bluesky'];
    const threadColumn = <ThreadColumn entries={entries} services={shownServices} presets={presets} onAddPictures={setOpen} />;
    const instagramColumn = <InstagramColumn isDesktop={isDesktop} />;
    const carousel = post.slides.length > 1 ? `Carousel of ${post.slides.length}` : 'One picture';
    const passwordField = (props) => <input type="password" aria-label="Posting password" placeholder="Posting password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className={fieldClass} {...props} />;
    const publishButton = <Button variant="primary" icon={Send} disabled={!services.length || !password || problems.length > 0} onClick={() => setOpen('confirm')} className="max-lg:w-full">{dueAt ? 'Schedule' : 'Publish'}</Button>;
    const platforms = <PlatformChoice {...{ thread, setThread, instagram, setInstagram, isDesktop }} />;
    const footer = (
        <div className="shrink-0 space-y-3 border-t border-gray-700 px-6 max-lg:px-4 py-4 max-lg:pb-[max(1rem,env(safe-area-inset-bottom))]">
            {(problems.length > 0 || error) && (
                <ul role="alert" className="space-y-1 text-xs text-red-300 max-h-20 overflow-y-auto">
                    {[error, ...problems].filter(Boolean).map(p => <li key={p} className="flex gap-1.5"><TriangleAlert className="size-4 shrink-0" aria-hidden />{p}</li>)}
                </ul>
            )}
            {isDesktop ? (
                <div className="flex items-end gap-4">
                    <div><div className="mb-1.5 text-xs text-gray-200">Post to</div>{platforms}</div>
                    <div>
                        <div className="mb-1.5 text-xs text-gray-200">When</div>
                        <Segmented label="When" value={dueAt ? 'later' : 'now'} onChange={v => (v === 'now' ? setDueAt(null) : setOpen('schedule'))} className="[&>button]:min-w-24" options={[{ value: 'now', label: 'Now' }, { value: 'later', label: dueAt ? formatDateTime(new Date(dueAt)) : 'Schedule' }]} />
                    </div>
                    {dueAt && <IconButton label="Change the time" icon={Clock} onClick={() => setOpen('schedule')} />}
                    <div className="flex-1 min-w-0"><div className="mb-1.5 text-xs text-gray-200" aria-hidden>Posting password</div>{passwordField({ placeholder: '' })}</div>
                    {publishButton}
                </div>
            ) : (
                <>
                    <div className="flex justify-between gap-2">
                        {platforms}
                        <Menu align="end" width={260} items={[{ label: 'Now', checked: !dueAt, onSelect: () => setDueAt(null) }, { label: dueAt ? `${formatDateTime(new Date(dueAt))}` : 'Schedule…', checked: !!dueAt, onSelect: () => setOpen('schedule') }]} trigger={props => <Button icon={Clock} className="px-3 min-w-0" {...props}><span className="truncate">{dueAt ? new Date(dueAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Now'}</span><ChevronDown className="size-4 shrink-0" aria-hidden /></Button>} />
                    </div>
                    {passwordField()}
                    {publishButton}
                </>
            )}
        </div>
    );

    return (
        <>
            <Dialog
                title="Preview and publish" subtitle={isDesktop ? `${post.name} · Text you edit here doesn’t change the slides` : 'Edits here don’t change the slides'} width={1200} height={824} mobile="full"
                onClose={onClose} bodyClass="flex flex-col overflow-hidden!"
                actions={isDesktop ? <Button icon={ScrollText} onClick={() => setOpen('log')}>Publishing log</Button> : <IconButton label="Publishing log" icon={ScrollText} variant="ghost" onClick={() => setOpen('log')} />}
            >
                {isDesktop ? (
                    <div className="flex min-h-0 flex-1">
                        <section className={cx('flex-1 min-w-0 overflow-y-auto border-r border-gray-700 px-6 py-5', !thread && 'opacity-50')}>
                            <h2 className="mb-3 flex items-center gap-2 min-h-5"><PlatformIcon id="twitter" className="size-4" /><PlatformIcon id="bluesky" className="size-4" /><span className="font-semibold">X and Bluesky</span><span className="text-xs text-gray-400">{thread ? `${thread === 'both' ? 'Same thread on both' : ONLY[thread]} · ${plural(sending, 'post')}` : 'Not posting'}</span></h2>
                            {threadColumn}
                        </section>
                        <section className={cx('flex-1 min-w-0 overflow-y-auto px-6 py-5', !instagram && 'opacity-50')}>
                            <h2 className="mb-3 flex items-center gap-2 min-h-5"><PlatformIcon id="instagram" className="size-4" /><span className="font-semibold">Instagram</span><span className="text-xs text-gray-400">{instagram ? carousel : 'Not posting'}</span></h2>
                            {instagramColumn}
                        </section>
                    </div>
                ) : (
                    <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-3 space-y-4">
                        <Segmented label="Preview for" value={tab} onChange={setTab} options={[{ value: 'thread', label: 'X and Bluesky' }, { value: 'instagram', label: 'Instagram' }]} />
                        {tab === 'thread' ? threadColumn : instagramColumn}
                    </div>
                )}
                {footer}
            </Dialog>
            {open === 'schedule' && <ScheduleDialog dueAt={dueAt} onClose={() => setOpen(null)} onSet={(time) => { setDueAt(time); setOpen(null); }} />}
            {open === 'confirm' && (
                <Confirm
                    title={dueAt ? 'Schedule this post?' : 'Publish now?'} cancel="Go back" icon={Send} confirm={`${dueAt ? 'Schedule on' : 'Publish to'} ${services.length === 1 ? platformNames(services) : services.length}`}
                    onClose={() => setOpen(null)} onConfirm={() => send(services)}
                >
                    {dueAt ? `This goes live on ${platformNames(services)} on ${formatDateTime(new Date(dueAt))}. Until then you can change or cancel it in Buffer.` : `This goes live on ${platformNames(services)} straight away. You can’t undo it from here.`}
                </Confirm>
            )}
            {adding && <AddPictures entry={adding} number={adding.number} thread={entries} onClose={() => setOpen(null)} />}
            {state && (
                <PublishProgress
                    state={state} onRetry={send} onCheck={unknown => check(unknown, dueAt, password)} onLog={() => setOpen('log')}
                    // Once Buffer has something, the preview closes too, so nothing can be sent twice by accident
                    onClose={sentSomething => (sentSomething ? onClose() : dismiss())}
                    onNewPost={() => { onClose(); newPost(); }}
                />
            )}
            {open === 'log' && <PublishingLog onClose={() => setOpen(null)} />}
        </>
    );
}
// A mistake in the preview must not take the editor down with it
class PreviewBoundary extends Component {
    state = { error: null };
    static getDerivedStateFromError(error) { return { error }; }
    componentDidCatch(error, info) { console.error('Preview stopped working:', error, info.componentStack); }
    render() {
        const { error } = this.state;
        if (!error) return this.props.children;
        const details = String(error.message || error);
        return (
            <Dialog title="The preview stopped working" onClose={this.props.onClose} footer={<><Button icon={Copy} onClick={() => navigator.clipboard.writeText(`${details}\n${error.stack}`).catch(() => {})}>Copy details</Button><Button variant="primary" onClick={this.props.onClose}>Back to editor</Button></>}>
                <p className="text-gray-200">Your slides are safe. If you had just published, check Buffer before sending again so nothing is posted twice.</p>
                <p className="mt-3 text-xs text-gray-400 break-words">Details: {details}</p>
            </Dialog>
        );
    }
}

export function PublishDialog(props) {
    return <PreviewBoundary onClose={props.onClose}><Preview {...props} /></PreviewBoundary>;
}
