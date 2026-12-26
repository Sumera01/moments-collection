import type { Photo } from '../lib/types'

// PROTOTYPE ONLY: generated placeholders and made-up captions. Replaced by Supabase in Phase 4.
const files = import.meta.glob<string>('../assets/samples/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})

const captions = [
  ['Morning light', 'Quiet street', 'Golden hour', 'By the water', 'Evening walk', 'Open window'],
  ['Hilltop view', 'Long road', 'Blue hour', 'Cloudy day', 'Fresh air', 'Winter coffee'],
  ['City lights', 'Rainy night', 'Busy corner', 'Late train', 'Neon glow', 'Street market'],
  ['Slow Sunday', 'Soft shadows', 'Warm room', 'Fresh bread', 'Still life', 'Afternoon sun'],
  ['Clear night', 'Starry sky', 'Campfire', 'Last light', 'Far horizon', 'Calm evening'],
]

export function getSamplePhotos(count: number): Photo[] {
  return Array.from({ length: count }, (_, i) => {
    const base = i % 30
    const n = String(base + 1).padStart(2, '0')
    return {
      id: `sample-${i}`,
      caption: captions[base % 5][Math.floor(base / 5)],
      thumbnailUrl: files[`../assets/samples/${n}_t.webp`],
      displayUrl: files[`../assets/samples/${n}_d.webp`],
    }
  })
}
