import type { SourceFile } from '@social-medea/shared-types'

export function readSource(file: File): Promise<SourceFile> {
  const mime = file.type
  if ((mime !== 'image/jpeg' && mime !== 'image/png') || !file.size || file.size > 5242880)
    throw Error('Use a PNG or JPEG up to 5 MiB.')
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(Error('Could not read the image.'))
    reader.onload = () =>
      resolve({ name: file.name || 'receipt.png', mime, data: String(reader.result).split(',')[1] })
    reader.readAsDataURL(file)
  })
}
