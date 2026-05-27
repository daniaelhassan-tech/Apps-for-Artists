/*
 * Curated photo catalog for the choosing-photo screen.
 *
 * Three sources:
 *   1. Stock photos: generic Unsplash CDN URLs covering typical photo-
 *      paint use cases (landscape, still life, portrait, urban). Loaded
 *      on demand when the player taps a tile.
 *   2. Famous paintings: gated behind the Studio Pass paywall. Tiles
 *      render the painting thumbnail but tapping opens the paywall modal
 *      instead of starting a session.
 *   3. (User uploads — handled by photoLoader.pickPhotoFromLibrary.)
 *
 * The catalogs are hand-picked references — the user can swap any URL for
 * a different image without code changes.
 *
 * Network note: the staging website.html is otherwise self-contained, but
 * these URLs require internet to render the thumbnails and load the
 * full-resolution image for processing. On a real mobile build the stock
 * row would be served from an asset bundle and the famous-paintings row
 * would gate behind an IAP check.
 */

export interface StockPhotoEntry {
  readonly id: string;
  readonly title: string;
  /** URL of a small (~200px) thumbnail for the picker tile. */
  readonly thumbnailUrl: string;
  /** URL of the full-resolution image to load when the player picks. */
  readonly fullUrl: string;
}

export interface FamousPainting {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  /** URL of a small thumbnail for the picker tile. */
  readonly thumbnailUrl: string;
  /** Year completed. */
  readonly year: string;
}

// Unsplash is used as a generic CDN here for prototyping. Replace these
// URLs with curated asset paths when the prototype is approved.
const UNSPLASH = (id: string, w: number) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

export const STOCK_PHOTOS: readonly StockPhotoEntry[] = [
  {
    id: 'stock-landscape',
    title: 'Mountains at dusk',
    thumbnailUrl: UNSPLASH('1506905925346-21bda4d32df4', 200),
    fullUrl: UNSPLASH('1506905925346-21bda4d32df4', 800),
  },
  {
    id: 'stock-still-life',
    title: 'Fruit on linen',
    thumbnailUrl: UNSPLASH('1610832958506-aa56368176cf', 200),
    fullUrl: UNSPLASH('1610832958506-aa56368176cf', 800),
  },
  {
    id: 'stock-portrait',
    title: 'Garden portrait',
    thumbnailUrl: UNSPLASH('1544005313-94ddf0286df2', 200),
    fullUrl: UNSPLASH('1544005313-94ddf0286df2', 800),
  },
];

// Famous-painting thumbnails point to the painting's public-domain
// Wikimedia Commons file. The full image is intentionally NOT loaded —
// the player has to unlock Studio Pass first. We only render the thumb.
const WIKI = (file: string) =>
  `https://upload.wikimedia.org/wikipedia/commons/thumb/${file}/220px-${file.split('/').pop()}`;

export const FAMOUS_PAINTINGS: readonly FamousPainting[] = [
  {
    id: 'famous-starry-night',
    title: 'The Starry Night',
    artist: 'Vincent van Gogh',
    thumbnailUrl: WIKI('e/ea/Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg'),
    year: '1889',
  },
  {
    id: 'famous-great-wave',
    title: 'The Great Wave off Kanagawa',
    artist: 'Katsushika Hokusai',
    thumbnailUrl: WIKI('0/0d/Great_Wave_off_Kanagawa2.jpg'),
    year: '1831',
  },
  {
    id: 'famous-water-lilies',
    title: 'Water Lilies',
    artist: 'Claude Monet',
    thumbnailUrl: WIKI('b/b2/Claude_Monet_038.jpg'),
    year: '1916',
  },
];
