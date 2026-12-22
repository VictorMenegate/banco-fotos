import { juntar, paraBase64 } from '../src/core/bytes.ts'
import { bordaBranca, dHash, type Pixels } from '../src/core/semelhanca.ts'
import { codificarPng } from '../src/semente/png.ts'

export type Pintor = (x: number, y: number) => [number, number, number]
export function pixels(largura: number, altura: number, cor: Pintor): Pixels & { dados: Uint8Array } {
  const dados = new Uint8Array(largura * altura * 3)
  for (let y = 0; y < altura; y++) for (let x = 0; x < largura; x++) dados.set(cor(x, y), (y * largura + x) * 3)
  return { largura, altura, canais: 3, dados }
}
export const png = (p: Pixels) => codificarPng(p.largura, p.altura, p.dados)

/** Corpo de envio como o navegador monta. */
export function corpo(largura: number, altura: number, cor: Pintor, nome = 'foto.png') {
  const p = pixels(largura, altura, cor)
  return { nome, dados: paraBase64(png(p)), dhash: dHash(p), borda: bordaBranca(p), por: 'Bia Nogueira' }
}
/** Quadrado escuro em fundo branco, deslocado por `x0`: cada deslocamento é uma foto diferente. */
export const quadrado = (lado: number, x0: number): Pintor => (x, y) => (x > lado * x0 && x < lado * (x0 + 0.3) && y > lado * 0.2 && y < lado * 0.7 ? [40, 60, 90] : [255, 255, 255])

const seg = (marca: number, dados: number[]) => Uint8Array.of(0xff, marca, (dados.length + 2) >> 8, (dados.length + 2) & 255, ...dados)
export function jpeg(o: { largura: number; altura: number; orientacao?: number; ordem?: 'II' | 'MM'; sof?: number; semFim?: boolean; sobra?: number[] }) {
  const partes = [Uint8Array.of(0xff, 0xd8)]
  if (o.orientacao) {
    const le = o.ordem !== 'MM'
    const d = (v: number) => (le ? [v, 0] : [0, v])
    const q = (v: number) => (le ? [v, 0, 0, 0] : [0, 0, 0, v])
    partes.push(seg(0xe1, [0x45, 0x78, 0x69, 0x66, 0, 0, ...(le ? [0x49, 0x49] : [0x4d, 0x4d]), ...d(42), ...q(8), ...d(1), ...(le ? [0x12, 1] : [1, 0x12]), ...d(3), ...q(1), ...d(o.orientacao), 0, 0, ...q(0)]))
  }
  // DHT usa 0xC4, vizinho dos SOF: não pode ser lido como dimensão.
  partes.push(seg(0xc4, [0, 9, 9, 9, 9, 9, 9, 9]))
  partes.push(seg(o.sof ?? 0xc0, [8, o.altura >> 8, o.altura & 255, o.largura >> 8, o.largura & 255, 1, 1, 0x11, 0]))
  partes.push(seg(0xda, [1, 1, 0, 0, 63, 0]), Uint8Array.of(1, 2, 0xff, 0, 3))
  if (!o.semFim) partes.push(Uint8Array.of(0xff, 0xd9, ...(o.sobra ?? [])))
  return juntar(partes)
}
