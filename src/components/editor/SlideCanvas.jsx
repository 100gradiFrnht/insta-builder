import { useRef } from 'react';
import { ASPECT_RATIOS } from '../../utils/constants';
import { useSlideCanvas } from '../../drawing/useSlideCanvas';
import { useEditor } from '../../hooks/useEditor';
import { cx } from '../ui/controls';

// A small picture of a slide, of the open post or another one. `width` is its size on screen
export function SlideThumbnail({ slide, post: otherPost, width, className, alt, hidden }) {
    const { post: openPost, assetsVersion } = useEditor();
    const post = otherPost ?? openPost;
    const ref = useRef(null);
    useSlideCanvas(ref, post, slide, { redrawKey: assetsVersion, hidden, delay: 250 });
    const { width: w, height: h } = ASPECT_RATIOS[post.size];
    return (
        <canvas
            ref={ref}
            data-width={width * 2}
            role={alt ? 'img' : undefined}
            aria-label={alt}
            aria-hidden={!alt}
            style={{ width, aspectRatio: `${w} / ${h}` }}
            className={cx('block bg-black rounded', className)}
        />
    );
}
