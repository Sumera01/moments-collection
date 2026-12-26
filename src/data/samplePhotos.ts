import type { Photo } from '../lib/types'

// PROTOTYPE ONLY: generated placeholders and made-up captions. Replaced by Supabase in Phase 4.
const files = import.meta.glob<string>('../assets/samples/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})

const captions = [
  ['The sea kept our secret', 'Last light, your shoulder', 'We missed the bus on purpose', 'Salt in your hair', 'Low tide, long talk', 'Neither of us wanted to leave'],
  ['Above the noise', 'The long way up', 'You said five more minutes', 'Blue hour in the hills', 'Where the signal ended', 'Cold hands, warm flask'],
  ['City lights, no plan', 'Dancing outside the café', 'The night we got lost', 'Rain, then every colour', 'Your laugh over traffic', 'One umbrella between us'],
  ['Sunday, nowhere to be', 'Morning on the wall', 'The first flat', 'Burnt toast, good day', 'Quiet, together', 'Home before it was home'],
  ['We counted until we lost count', 'Lantern for two', 'A wish we kept', 'Under all of that', 'Still awake at three', 'The one we call ours'],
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
