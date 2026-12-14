import { useEffect, useState, useRef, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'

const ratios = {
  Original: 0,
  'Square 1:1': 1,
  'Portrait 4:5': 0.8,
  'Story 9:16': 9 / 16,
  'Landscape 16:9': 16 / 9,
}
const input = 'block w-full rounded border bg-background px-2 py-1'
export function ImageTools({
  url,
  name,
  close,
  save,
}: {
  url: string
  name: string
  close: () => void
  save: (file: File) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [mounted, setMounted] = useState(false)
  const setCanvas = useCallback((element: HTMLCanvasElement | null) => {
    ref.current = element
    setMounted(!!element)
  }, [])
  const [ratio, setRatio] = useState(0),
    [width, setWidth] = useState(1080),
    [quality, setQuality] = useState(85),
    [watermark, setWatermark] = useState(''),
    [logo, setLogo] = useState(''),
    [cut, setCut] = useState(false),
    [color, setColor] = useState('#ffffff'),
    [position, setPosition] = useState(50),
    [error, setError] = useState(''),
    [ready, setReady] = useState(false)
  useEffect(
    () => () => {
      if (logo) URL.revokeObjectURL(logo)
    },
    [logo],
  )
  useEffect(() => {
    if (!mounted) return
    const canvas = ref.current
    let valid = true
    async function draw() {
      const image = new Image()
      image.src = url
      await image.decode()
      if (!canvas || !valid) return
      const aspect = ratio || image.width / image.height
      const w = Math.floor(Math.min(width, 4096, 4096 * aspect))
      const h = Math.round(w / aspect)
      if (!w || !h) throw Error()
      const sw = Math.min(image.width, image.height * aspect),
        sh = sw / aspect
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(
        image,
        ((image.width - sw) * position) / 100,
        ((image.height - sh) * position) / 100,
        sw,
        sh,
        0,
        0,
        w,
        h,
      )
      if (cut) {
        const data = ctx.getImageData(0, 0, w, h),
          rgb = parseInt(color.slice(1), 16)
        for (let i = 0; i < data.data.length; i += 4) {
          if (
            Math.abs(data.data[i] - (rgb >> 16)) < 22 &&
            Math.abs(data.data[i + 1] - ((rgb >> 8) & 255)) < 22 &&
            Math.abs(data.data[i + 2] - (rgb & 255)) < 22
          )
            data.data[i + 3] = 0
        }
        ctx.putImageData(data, 0, 0)
      }
      if (logo) {
        const icon = new Image()
        icon.src = logo
        await icon.decode()
        if (!valid) return
        const k = Math.min((w * 0.2) / icon.width, (h * 0.2) / icon.height)
        ctx.drawImage(icon, w * 0.04, h * 0.04, icon.width * k, icon.height * k)
      }
      if (watermark) {
        ctx.font = 'bold ' + Math.round(Math.min(w, h) * 0.048) + 'px sans-serif'
        ctx.fillStyle = 'white'
        ctx.shadowColor = 'black'
        ctx.shadowBlur = 6
        ctx.textAlign = 'right'
        ctx.fillText(watermark, w * 0.96, h * 0.94, w * 0.92)
      }
      if (valid) {
        setError('')
        setReady(true)
      }
    }
    void draw().catch(() => {
      if (valid) {
        setError('Check the image, logo or output width.')
        setReady(false)
      }
    })
    return () => {
      valid = false
    }
  }, [mounted, url, ratio, width, watermark, logo, cut, color, position])
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-auto">
        <DialogHeader>
          <DialogTitle>Edit image</DialogTitle>
          <DialogDescription>Save a new copy. Animated images use the first frame.</DialogDescription>
        </DialogHeader>
        <canvas ref={setCanvas} className="max-h-72 max-w-full mx-auto bg-muted" />
        <fieldset className="grid grid-cols-2 gap-3 text-xs" onChange={() => setReady(false)}>
          <label>
            Crop
            <select className={input} value={ratio} onChange={(e) => setRatio(Number(e.target.value))}>
              {Object.entries(ratios).map(([label, v]) => (
                <option key={label} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Width in pixels (long edge capped at 4096)
            <input
              type="number"
              className={input}
              min={1}
              max={4096}
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
            />
          </label>
          <label>
            Crop position
            <input
              className="block w-full"
              type="range"
              value={position}
              onChange={(e) => setPosition(Number(e.target.value))}
            />
          </label>
          <label>
            Watermark
            <input
              className={input}
              value={watermark}
              maxLength={80}
              onChange={(e) => setWatermark(e.target.value)}
            />
          </label>
          <label>
            Logo
            <input
              className="block w-full"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0]
                setLogo(f ? URL.createObjectURL(f) : '')
              }}
            />
          </label>
          <div>
            <label>
              <input type="checkbox" checked={cut} onChange={(e) => setCut(e.target.checked)} /> Remove
              matching background color
            </label>
            {cut && (
              <input
                aria-label="Background color"
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
            )}
          </div>
        </fieldset>
        {!cut && (
          <label className="text-xs">
            JPEG quality {quality}%{' '}
            <input
              type="range"
              min={25}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <Button
          disabled={!ready || !width}
          onClick={() =>
            ref.current?.toBlob(
              (blob) => {
                if (blob)
                  save(
                    new File(
                      [blob],
                      name.replace(/\.[^.]+$/, '').slice(0, 180) + '-edit.' + (cut ? 'png' : 'jpg'),
                      { type: blob.type },
                    ),
                  )
                else setError('Could not export image.')
              },
              cut ? 'image/png' : 'image/jpeg',
              quality / 100,
            )
          }
        >
          Save as new asset
        </Button>
      </DialogContent>
    </Dialog>
  )
}
