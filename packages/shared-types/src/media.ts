export const mediaTypes = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  md: 'text/markdown',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
} as const
export function mediaMime(name: string) {
  const ext = name.split('.').pop()?.toLowerCase()
  return ext && name.includes('.') && Object.prototype.hasOwnProperty.call(mediaTypes, ext)
    ? mediaTypes[ext as keyof typeof mediaTypes]
    : undefined
}
export const mediaLimit = 100 * 1024 * 1024
export interface Asset {
  id: string
  clientId: string
  brandId: string
  name: string
  folder: string
  tags: string[]
  mime: string
  size: number
  favorite: boolean
  archived: boolean
  thumbnail: string | null
  createdAt: string
}
