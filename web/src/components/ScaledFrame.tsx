import { useEffect, useRef, useState } from 'react'

interface ScaledFrameProps {
  src: string
  w: number
  h: number
  title: string
  className?: string
}

/** Renders a live screen at its real size inside an iframe, scaled to fit its container. */
export function ScaledFrame({ src, w, h, title, className = '' }: ScaledFrameProps) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.5)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / w))
    observer.observe(el)
    return () => observer.disconnect()
  }, [w])

  return (
    <div className={`scaled-frame ${className}`} ref={box} style={{ aspectRatio: `${w} / ${h}`, position: 'relative', overflow: 'hidden' }}>
      <iframe
        src={src}
        title={title}
        width={w}
        height={h}
        loading="lazy"
        style={{ position: 'absolute', top: 0, left: 0, border: 0, transformOrigin: '0 0', transform: `scale(${scale})` }}
      />
    </div>
  )
}
