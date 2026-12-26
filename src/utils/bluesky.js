// Reads a thread from Bluesky's public API, without a login
import { extractMoreLink } from './socialPosts';

const API = 'https://public.api.bsky.app/xrpc';
const get = async (method, params, problem) => {
    const response = await fetch(`${API}/${method}?${new URLSearchParams(params)}`).catch(() => null);
    if (!response?.ok) throw new Error(problem);
    return response.json();
};
const isPost = (node) => node?.$type === 'app.bsky.feed.defs#threadViewPost';

const picturesOf = ({ embed }) => {
    const pictures = embed?.$type === 'app.bsky.embed.recordWithMedia#view' ? embed.media : embed;
    return pictures?.$type === 'app.bsky.embed.images#view' ? pictures.images.map(({ fullsize, thumb }) => ({ url: fullsize, thumb })) : [];
};

// Returns { posts: [{ text, pictures: [{ url, thumb }] }], moreLink }
export async function findThread(link) {
    const [, handle, id] = link.trim().match(/^(?:https?:\/\/)?bsky\.app\/profile\/([^/]+)\/post\/([^/?#]+)/) ?? [];
    if (!handle) throw new Error('This isn’t a link to a Bluesky post. It should look like bsky.app/profile/…/post/…');
    const did = handle.startsWith('did:') ? handle : (await get('com.atproto.identity.resolveHandle', { handle }, 'This Bluesky account can’t be found')).did;
    const notFound = 'This post can’t be found. It may be deleted or only visible to people who are logged in.';
    const thread = async (uri) => (await get('app.bsky.feed.getPostThread', { uri, depth: 20 }, notFound)).thread;

    let root = await thread(`at://${did}/app.bsky.feed.post/${id}`);
    // A link to a reply still imports the whole thread, from its first post
    const rootUri = root.post?.record?.reply?.root?.uri;
    if (rootUri) root = await thread(rootUri).catch(() => root);

    const found = [];
    for (let node = root; isPost(node); node = node.replies?.find(r => isPost(r) && r.post.author.did === did)) {
        if (node.post.author.did === did) found.push(node.post);
    }
    const posts = found
        .map(post => ({ text: post.record.text.replace(/\s*More:[\s\S]*$/i, '').trim(), pictures: picturesOf(post) }))
        .filter(post => post.text || post.pictures.length);
    if (!posts.length) throw new Error(notFound);
    return { posts, moreLink: found.map(post => extractMoreLink(post.record)).find(Boolean) ?? '' };
}

// Emoji at the start of a post become the banner and the slide's emoji, so they are taken out of the text
export const withoutLeadingEmoji = (text) => text.replace(/^((\p{Emoji_Presentation}|\p{Regional_Indicator}|\p{Extended_Pictographic}\uFE0F)\s*)+/u, '');
