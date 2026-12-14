export async function thumbnail(file: File) {
  if (!file.type.startsWith('image/')) return null
  const image = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 180 / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
    const data = canvas.toDataURL('image/jpeg', 0.65).split(',')[1]
    return data?.length <= 20000 ? data : null
  } finally {
    image.close()
  }
}
