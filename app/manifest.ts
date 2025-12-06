import { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Lot Tracker',
    short_name: 'LotTracker',
    description: 'Per-lot stock tracking and PnL',
    start_url: '/',
    display: 'standalone',
    background_color: '#000000', // This controls the splash screen background
    theme_color: '#000000',      // This controls the system bars
    icons: [
      {
        src: '/icon.png',        // Automatically generated from app/icon.png
        sizes: 'any',
        type: 'image/png',
      },
    ],
  };
}