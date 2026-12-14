export const postLimits = {
  Instagram: 2200,
  Facebook: 5000,
  LinkedIn: 3000,
  X: 280,
  Threads: 500,
  TikTok: 2200,
  YouTube: 5000,
}
export type Platform = keyof typeof postLimits
export interface PostCopy {
  caption: string
  hashtags: string
  imagePrompt: string
}
export interface PostInput extends PostCopy {
  brandId: string
  platform: Platform
  brief: string
  day: string | null
  assetId: string | null
}
export interface ContentPost extends PostInput {
  id: string
  revision: number
  status: 'draft' | 'review' | 'approved'
  feedback: string
  approvedAt: string | null
  asset: { id: string; name: string; mime: string; thumbnail: string | null; archived: boolean } | null
}
export const postText = (p: Pick<PostCopy, 'caption' | 'hashtags'>) =>
  [p.caption.trim(), p.hashtags.trim()].filter(Boolean).join('\n\n')
