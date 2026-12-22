import { useEffect, useState, type PointerEvent } from 'react'
import { baixar } from './kit/api.ts'

const DEMO = import.meta.env.MODE === 'demo'
const urls = new Map<string, Promise<string>>()
/** Na demo não há servidor para o <img> consultar: a imagem vem pela API em memória e vira um blob. O id nunca muda de conteúdo. */
function useUrl(caminho: string) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!DEMO) return
    let vivo = true
    let p = urls.get(caminho)
    if (!p) { p = baixar(caminho).then((b) => URL.createObjectURL(b)); urls.set(caminho, p) }
    p.then((u) => { if (vivo) setUrl(u) }, () => urls.delete(caminho))
    return () => { vivo = false }
  }, [caminho])
  return DEMO ? url : caminho
}

export function Imagem(p: { id: number; alt?: string; inteira?: boolean }) {
  const url = useUrl(`/api/arquivos/${p.id}/${p.inteira ? 'original' : 'mini'}`)
  return <img src={url} alt={p.alt ?? ''} draggable={false} decoding="async" />
}

const RAIO = 82
export function Lupa(p: { id: number; alt: string; largura: number; altura: number }) {
  const url = useUrl(`/api/arquivos/${p.id}/original`)
  const [m, setM] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const mover = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setM({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height })
  }
  // Mostra pelo menos os pixels reais; foto pequena ainda ganha 2,5 vezes.
  const z = m ? Math.max(2.5, p.largura / m.w) : 1
  return (
    <div className="lupa" style={{ aspectRatio: `${p.largura} / ${p.altura}`, maxWidth: `calc(46dvh * ${p.largura / p.altura})` }} onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setM(null)}>
      <img src={url} alt={p.alt} draggable={false} />
      {m && url && <i aria-hidden="true" style={{ left: m.x - RAIO, top: m.y - RAIO, width: RAIO * 2, height: RAIO * 2, backgroundImage: `url("${url}")`, backgroundSize: `${m.w * z}px ${m.h * z}px`, backgroundPosition: `${RAIO - m.x * z}px ${RAIO - m.y * z}px` }} />}
    </div>
  )
}
