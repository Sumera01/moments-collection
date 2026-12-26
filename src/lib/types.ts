export interface Photo {
  id: string
  caption: string
  thumbnailUrl: string
  displayUrl: string
}

export type PhotoStatus = 'uploading' | 'failed' | 'draft' | 'published'

/** A row of public.photos. The *_url fields are storage object paths. */
export interface PhotoRow {
  id: string
  caption: string
  original_url: string
  thumbnail_url: string
  display_url: string
  status: PhotoStatus
  sort_order: number
  content_hash: string | null
  perceptual_hash: string | null
  created_at: string
  updated_at: string
}
