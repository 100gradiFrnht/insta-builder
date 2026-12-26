// Calls to the Worker that need the posting password
import { WORKER_URL } from '../config';

export const MAX_SCHEDULE_DAYS = 28;
export const BUFFER_URL = 'https://publish.buffer.com';
// Bluesky rejects images over ~1 MB, so thread images are compressed below this
const THREAD_IMAGE_MAX_BYTES = 950_000;
const THREAD_IMAGE_MAX_DIMENSION = 2048;

// `status` is the HTTP status, or 0 when there was no answer at all: the request may or may not have arrived
export class WorkerError extends Error {
    constructor(message, status, body) {
        super(message);
        this.status = status;
        this.body = body;
    }
}

export async function callWorker(path, { password, ...options } = {}) {
    let response, body;
    try {
        response = await fetch(`${WORKER_URL}${path}`, { ...options, headers: { ...options.headers, ...(password && { 'X-Post-Password': password }) } });
        body = await response.json();
    } catch {
        if (!response) throw new WorkerError('The server can’t be reached. Check your connection.', 0);
        body = {};
    }
    if (!response.ok) throw new WorkerError(response.status === 401 ? 'Wrong posting password' : body.error || `The server answered with an error (${response.status})`, response.status, body);
    return body;
}
const sendJson = (method, data) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

export const checkPassword = (password) => callWorker('/buffer/check', { password });
export const uploadImage = async (blob, password) => (await callWorker('/media', { password, method: 'POST', headers: { 'Content-Type': blob.type }, body: blob })).url;
export const sendPosts = (payload, password) => callWorker('/buffer/send', { password, ...sendJson('POST', payload) });
export const fetchSent = async (sendId, password) => (await callWorker(`/buffer/sent?sendId=${sendId}`, { password })).results;
export const fetchPostStatuses = async (ids, password) => (await callWorker(`/buffer/status?ids=${ids.map(encodeURIComponent).join(',')}`, { password })).posts;
export const fetchLog = async (password) => (await callWorker('/buffer/log', { password })).entries;

export const fetchLogos = () => callWorker('/logos', { cache: 'no-store' });
export const saveLogos = (baseVersion, logos, password) => callWorker('/logos', { password, ...sendJson('PUT', { baseVersion, logos }) });
export const uploadLogoFile = async (blob, password) => (await callWorker('/logos/files', { password, method: 'POST', headers: { 'Content-Type': blob.type }, body: blob })).id;

const PASSWORD_KEY = 'escdiscord.postPassword';
export const savedPassword = () => {
    try {
        return localStorage.getItem(PASSWORD_KEY) || '';
    } catch {
        return '';
    }
};
export const rememberPassword = (password) => {
    try {
        localStorage.setItem(PASSWORD_KEY, password);
    } catch {
        // It just has to be typed again next time
    }
};

const toJpeg = (canvas, quality) => new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not encode image'))), 'image/jpeg', quality);
});

// A JPEG small enough for every platform: lowers the quality first, then the size. `picture` is an image or a canvas.
export async function compressPicture(picture) {
    const width = picture.naturalWidth || picture.width, height = picture.naturalHeight || picture.height;
    let scale = Math.min(1, THREAD_IMAGE_MAX_DIMENSION / Math.max(width, height));
    for (let attempt = 0; attempt < 8; attempt++) {
        const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(width * scale), height: Math.round(height * scale) });
        const ctx = canvas.getContext('2d');
        // A slide without a photo is black, as in the editor; a transparent picture gets white
        ctx.fillStyle = picture instanceof HTMLCanvasElement ? '#000000' : '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.92, 0.85, 0.75]) {
            const blob = await toJpeg(canvas, quality);
            if (blob.size <= THREAD_IMAGE_MAX_BYTES) return blob;
        }
        scale *= 0.8;
    }
    throw new Error('A picture is too large to send');
}
