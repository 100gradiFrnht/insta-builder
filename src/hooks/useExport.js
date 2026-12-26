import { useCallback } from 'react';
import { Check, TriangleAlert } from 'lucide-react';
import { canvasToBlob, drawSlide } from '../drawing/drawSlide';
import { projectFileName } from '../storage/projectFile';
import { useToast } from '../components/ui/Toast';
import { useEditor } from './useEditor';

export const downloadBlob = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

export function useExport() {
    const { post, slide, slideIndex } = useEditor();
    const toast = useToast();
    const base = projectFileName(post.name).replace(/\.json$/, '');

    const exportSlides = useCallback(async (slides) => {
        try {
            for (const [i, { slide: s, number }] of slides.entries()) {
                if (i) await new Promise(r => setTimeout(r, 300)); // browsers drop downloads that come too fast
                downloadBlob(await canvasToBlob(await drawSlide(post, s)), `${base}-${number}.png`);
            }
        } catch (err) {
            console.error('Export failed:', err);
            toast.show('The image couldn’t be exported', { action: { label: 'Try again', onClick: () => exportSlides(slides) } });
        }
    }, [post, base, toast]);

    const copy = useCallback(async () => {
        const picture = async () => canvasToBlob(await drawSlide(post, slide));
        try {
            // Safari only allows copying when the clipboard gets the promise right away
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': picture() })]);
            toast.show('Image copied', { icon: Check });
        } catch (err) {
            console.error('Copy failed:', err);
            toast.show('The image couldn’t be copied', { icon: TriangleAlert, action: { label: 'Export instead', onClick: () => exportSlides([{ slide, number: slideIndex + 1 }]) } });
        }
    }, [post, slide, slideIndex, toast, exportSlides]);

    const share = useCallback(async () => {
        try {
            const file = new File([await canvasToBlob(await drawSlide(post, slide))], `${base}-${slideIndex + 1}.png`, { type: 'image/png' });
            await navigator.share({ files: [file] });
        } catch (err) {
            if (err.name === 'AbortError') return; // closed by the person
            console.error('Sharing failed:', err);
            toast.show('The image couldn’t be shared', { action: { label: 'Export instead', onClick: () => exportSlides([{ slide, number: slideIndex + 1 }]) } });
        }
    }, [post, slide, slideIndex, base, toast, exportSlides]);

    return {
        copy, share,
        canShare: !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }),
        exportSlide: () => exportSlides([{ slide, number: slideIndex + 1 }]),
        exportAll: () => exportSlides(post.slides.map((s, i) => ({ slide: s, number: i + 1 }))),
    };
}
