export const ASPECT_RATIOS = {
  '4:5': { width: 1080, height: 1350, name: 'Post' },
  '1:1': { width: 1080, height: 1080, name: 'Square' },
  '9:16': { width: 1080, height: 1920, name: 'Story' },
  '16:9': { width: 1920, height: 1080, name: 'Wide' },
};

// Our logo, inside a transparent picture as large as the slide
export const logoPath = (color, size) => `${import.meta.env.BASE_URL}overlays/overlay-${color}-${size.replace(':', '-')}.png`;

export const FONTS = ['Helvetica Neue', 'Singing Sans', 'Singing Sans Swash', 'Singing Sans Alternative'];
