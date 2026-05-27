/*
 * Curated photo catalog for the choosing-photo screen.
 *
 * Stock photos are **bundled locally** so the prototype works offline
 * (and so the player isn't waiting on a CDN every time they open the
 * picker). Thumbnails + full-res share the same JPEG asset; Expo's
 * asset bundling makes them part of the binary.
 *
 * Famous-painting tiles remain URL-based — they're paywalled behind
 * Studio Pass and don't load the full image until unlock.
 */

import type { ImageSourcePropType } from 'react-native';

export interface StockPhotoEntry {
  readonly id: string;
  readonly title: string;
  /** Bundled asset (require()'d). Used for the thumbnail AND for pixel sampling. */
  readonly asset: ImageSourcePropType;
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

// eslint-disable-next-line @typescript-eslint/no-require-imports
const LANDSCAPE = require('../../assets/stock/landscape.jpg');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const STILL_LIFE = require('../../assets/stock/still-life.jpg');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PORTRAIT = require('../../assets/stock/portrait.jpg');

export const STOCK_PHOTOS: readonly StockPhotoEntry[] = [
  { id: 'stock-landscape', title: 'Mountains at dusk', asset: LANDSCAPE },
  { id: 'stock-still-life', title: 'Fruit on linen', asset: STILL_LIFE },
  { id: 'stock-portrait', title: 'Garden portrait', asset: PORTRAIT },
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
