import { paraBase64 } from '../core/bytes.ts'
import { lerImagem } from '../core/imagem.ts'
import { bordaBranca, dHash } from '../core/semelhanca.ts'
import { eu } from './dados.ts'

function desenhar(img: ImageBitmap, max: number) {
  const f = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.width * f))
  c.height = Math.max(1, Math.round(img.height * f))
  const x = c.getContext('2d', { willReadFrequently: true })!
  // Transparência vira branco, como na página da loja.
  x.fillStyle = '#fff'
  x.fillRect(0, 0, c.width, c.height)
  x.imageSmoothingQuality = 'high'
  x.drawImage(img, 0, 0, c.width, c.height)
  return { c, x }
}

export async function prepararArquivo(arquivo: File) {
  const bytes = new Uint8Array(await arquivo.arrayBuffer())
  const lida = lerImagem(bytes)
  if (!lida.ok) throw new Error(lida.erro)
  const img = await createImageBitmap(arquivo).catch(() => { throw new Error('O navegador não abriu a imagem') })
  const { c, x } = desenhar(img, 640)
  const pixels = { largura: c.width, altura: c.height, canais: 4 as const, dados: x.getImageData(0, 0, c.width, c.height).data }
  const mini = bytes.length > 80_000 ? desenhar(img, 360).c.toDataURL('image/jpeg', 0.84).split(',')[1] : undefined
  img.close()
  return { largura: lida.largura, altura: lida.altura, corpo: { nome: arquivo.name, dados: paraBase64(bytes), mini, dhash: dHash(pixels), borda: bordaBranca(pixels), por: eu() } }
}
export type ArquivoPronto = Awaited<ReturnType<typeof prepararArquivo>>

export const ACEITA = 'image/png,image/jpeg'
export const temArquivo = (e: { dataTransfer: DataTransfer | null }) => !!e.dataTransfer?.types.includes('Files')
