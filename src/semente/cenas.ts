import { bordaBranca, dHash } from '../core/semelhanca.ts'
import { claro, escuro, hex, Lapis, mistura, Tela, type Cor } from './lapis.ts'
import { OBJETOS, type NomeObjeto } from './objetos.ts'
import { codificarPng } from './png.ts'

export type Cena = 'capa' | 'detalhe' | 'medidas' | 'ambiente'
export interface Pedido { objeto: NomeObjeto; cena: Cena; /** Muda enquadramento e luz. */ jeito?: number; lado?: number; fundo?: string }

export function fotografar(p: Pedido) {
  const { objeto, cena, jeito = 0 } = p
  const lado = p.lado ?? (cena === 'capa' ? 640 : 560)
  const t = cena === 'ambiente' ? new Tela(Math.round(lado * 1.25), lado) : new Tela(lado, lado)
  const o = OBJETOS[objeto]
  if (cena === 'capa') capa(t, o.desenhar, p.fundo ? hex(p.fundo) : null)
  if (cena === 'detalhe') detalhe(t, o.desenhar, o.fundo, jeito)
  if (cena === 'medidas') medidas(t, o.desenhar, o.largura, o.altura)
  if (cena === 'ambiente') ambiente(t, o.desenhar, o.fundo, jeito)
  const pixels = { largura: t.largura, altura: t.altura, canais: 3 as const, dados: t.px }
  return { bytes: codificarPng(t.largura, t.altura, t.px), dhash: dHash(pixels), borda: bordaBranca(pixels) }
}
type Desenho = (l: Lapis) => void
const chao = (t: Tela, cor: { eixo: 'x' | 'y'; cores: Cor[] } | Cor, y0 = 0, y1 = t.altura) => t.poligono([[0, y0], [t.largura, y0], [t.largura, y1], [0, y1]], cor)

function capa(t: Tela, d: Desenho, fundo: Cor | null) {
  if (fundo) chao(t, { eixo: 'y', cores: [claro(fundo, 0.12), fundo] })
  const l = new Lapis(t, t.largura / 2, t.altura * 0.5, t.largura * 0.35)
  l.sombra(0, 1, 0.95, 0.13)
  d(l)
}

function detalhe(t: Tela, d: Desenho, fundo: Cor, jeito: number) {
  chao(t, { eixo: 'y', cores: [claro(fundo, 0.3), fundo, escuro(fundo, 0.12)] })
  const w = t.largura
  for (const [x, y, r] of [[0.14, 0.2, 0.2], [0.86, 0.32, 0.26], [0.6, 0.08, 0.15]] as const) t.mancha(x * w, y * w, r * w, r * w, [255, 255, 255], 0.45)
  const [x, y, s] = [[0.42, 0.78, 0.68], [0.66, 0.34, 0.74], [0.3, 0.46, 0.86]][jeito % 3]!
  const l = new Lapis(t, x! * w, y! * w, s! * w, jeito % 2 ? -1 : 1)
  l.sombra(0, 1, 1.1, 0.18)
  d(l)
}

/** Algarismos de traço, em uma caixa 1 × 1,6. */
const LETRAS: Record<string, [number, number][][]> = {
  0: [[[0.2, 0], [0.8, 0], [1, 0.4], [1, 1.2], [0.8, 1.6], [0.2, 1.6], [0, 1.2], [0, 0.4], [0.2, 0]]],
  1: [[[0.15, 0.35], [0.6, 0], [0.6, 1.6]]],
  2: [[[0, 0.35], [0.25, 0], [0.8, 0], [1, 0.35], [0.9, 0.75], [0, 1.6], [1, 1.6]]],
  3: [[[0, 0.1], [0.9, 0.1], [0.4, 0.7], [0.85, 0.8], [1, 1.2], [0.75, 1.6], [0.2, 1.6], [0, 1.35]]],
  4: [[[0.75, 1.6], [0.75, 0], [0, 1.1], [1.05, 1.1]]],
  5: [[[0.95, 0], [0.1, 0], [0.05, 0.7], [0.7, 0.62], [1, 1], [0.9, 1.45], [0.6, 1.6], [0.15, 1.6], [0, 1.4]]],
  6: [[[0.85, 0], [0.3, 0.3], [0, 0.95], [0.1, 1.45], [0.5, 1.6], [0.9, 1.45], [1, 1.1], [0.8, 0.78], [0.4, 0.75], [0.05, 1]]],
  7: [[[0, 0], [1, 0], [0.4, 1.6]]],
  8: [[[0.5, 0.72], [0.1, 0.5], [0.15, 0.1], [0.5, 0], [0.85, 0.1], [0.9, 0.5], [0.5, 0.72], [0.05, 1], [0.1, 1.5], [0.5, 1.6], [0.9, 1.5], [0.95, 1], [0.5, 0.72]]],
  9: [[[0.95, 0.6], [0.6, 0.85], [0.15, 0.75], [0, 0.4], [0.15, 0.1], [0.5, 0], [0.85, 0.1], [0.98, 0.5], [0.8, 1.2], [0.3, 1.6]]],
  c: [[[0.85, 0.75], [0.4, 0.6], [0.05, 0.85], [0.05, 1.35], [0.4, 1.6], [0.85, 1.45]]],
  m: [[[0, 1.6], [0, 0.6]], [[0, 0.8], [0.3, 0.6], [0.6, 0.8], [0.6, 1.6]], [[0.6, 0.8], [0.9, 0.6], [1.2, 0.8], [1.2, 1.6]]],
}
function escrever(l: Lapis, texto: string, x: number, y: number, alt: number, cor: Cor) {
  const u = alt / 1.6
  const larg = (c: string) => (c === ' ' ? 0.5 : c === 'm' ? 1.65 : 1.45) * u
  let px = x - ([...texto].reduce((n, c) => n + larg(c), 0) - 0.45 * u) / 2
  for (const c of texto) {
    for (const tr of LETRAS[c] ?? []) l.traco(tr.map(([a, b]) => [px + a * u, y + b * u] as const), 0.17 * u, cor)
    px += larg(c)
  }
}

function medidas(t: Tela, d: Desenho, largura: number, altura: number) {
  const tinta = hex('33414a')
  const w = t.largura
  for (let i = 1; i < 18; i++) {
    const p = (i * w) / 18
    t.poligono([[p, 0], [p + 1, 0], [p + 1, w], [p, w]], hex('e6ecef'))
    t.poligono([[0, p], [w, p], [w, p + 1], [0, p + 1]], hex('e6ecef'))
  }
  const l = new Lapis(t, w * 0.59, w * 0.44, w * 0.28)
  d(l)
  const seta = (x: number, y: number, dx: number, dy: number) => l.poli([[x, y], [x + dx * 0.1 + dy * 0.045, y + dy * 0.1 + dx * 0.045], [x + dx * 0.1 - dy * 0.045, y + dy * 0.1 - dx * 0.045]], tinta)
  l.traco([[-1.24, -0.96], [-1.24, 0.96]], 0.016, tinta)
  seta(-1.24, -1, 0, 1)
  seta(-1.24, 1, 0, -1)
  l.traco([[-0.96, 1.3], [0.96, 1.3]], 0.016, tinta)
  seta(-1, 1.3, 1, 0)
  seta(1, 1.3, -1, 0)
  for (const y of [-1, 1]) l.traco([[-1.34, y], [-1.14, y]], 0.012, tinta)
  for (const x of [-1, 1]) l.traco([[x, 1.2], [x, 1.4]], 0.012, tinta)
  escrever(l, `${altura} cm`, -1.66, -0.1, 0.17, tinta)
  escrever(l, `${largura} cm`, 0, 1.46, 0.17, tinta)
}

function ambiente(t: Tela, d: Desenho, fundo: Cor, jeito: number) {
  const { largura: w, altura: h } = t
  const parede = mistura(fundo, hex('c9b8a4'), 0.18)
  chao(t, { eixo: 'x', cores: jeito % 2 ? [escuro(parede, 0.14), claro(parede, 0.2)] : [claro(parede, 0.22), escuro(parede, 0.12)] })
  const l = new Lapis(t, w / 2, h / 2, h / 2, jeito % 2 ? -1 : 1)
  // Luz da janela na parede.
  for (const [x, y] of [[-0.95, -0.9], [-0.45, -0.98], [-0.86, -0.32], [-0.36, -0.4]] as const) l.poli([[x, y], [x + 0.42, y - 0.07], [x + 0.5, y + 0.42], [x + 0.08, y + 0.49]], [255, 250, 232], 0.5)
  if (jeito % 3 === 0) {
    l.ret(0.5, -0.8, 0.56, 0.72, 0.01, hex('6b4a33'))
    l.ret(0.54, -0.76, 0.48, 0.64, 0.01, hex('f7f1e4'))
    l.elipse(0.78, -0.54, 0.12, 0.12, hex('e0a458'))
    l.poli([[0.58, -0.18], [0.72, -0.4], [0.82, -0.28], [0.9, -0.36], [0.98, -0.18]], hex('5d7f6d'))
  } else if (jeito % 3 === 1) {
    l.ret(0.34, -0.34, 0.86, 0.05, 0.01, hex('8a5c3a'))
    for (const [x, a, c] of [[0.42, 0.34, '9c4f3d'], [0.5, 0.4, 'd6b26a'], [0.59, 0.31, '4d6b7a'], [0.68, 0.37, 'efe6d2']] as const) l.ret(x, -0.34 - a, 0.075, a, 0.008, hex(c))
    l.ret(0.9, -0.5, 0.18, 0.16, 0.03, hex('7f9c86'))
    for (const a of [-0.9, -0.4, 0, 0.45, 0.9]) l.folha(0.99, -0.48, a, 0.26, 0.1, hex('4f8a5e'))
  } else {
    for (const a of [-1.3, -0.9, -0.5, -0.1]) l.folha(1.3, 0.1, a, 1, 0.3, escuro(parede, 0.16), false)
  }
  const mesa = hex('b98a5e')
  chao(t, { eixo: 'y', cores: [claro(mesa, 0.12), mesa, escuro(mesa, 0.22)] }, h * 0.74)
  chao(t, claro(mesa, 0.4), h * 0.74, h * 0.748)
  for (const [y, a] of [[0.81, 0.14], [0.87, 0.1], [0.94, 0.13]] as const) t.poligono([[0, h * y], [w, h * (y + 0.012)], [w, h * (y + 0.016)], [0, h * (y + 0.004)]], hex('5e3d22'), a)
  const x = [-0.28, -0.12, 0.05][jeito % 3]!
  l.sombra(x + 0.2, 0.71, 0.85, 0.13, 0.55)
  d(l.em(x, 0.1, 0.6))
  if (jeito % 2 === 0) {
    l.sombra(0.76, 0.76, 0.3, 0.06, 0.5)
    l.traco([[0.9, 0.52], [1.02, 0.52], [1.02, 0.66], [0.9, 0.68]], 0.035, hex('e9e2d4'))
    l.poli([[0.58, 0.44], [0.92, 0.44], [0.89, 0.74], [0.86, 0.76], [0.64, 0.76], [0.61, 0.74]], { eixo: 'x', cores: [hex('e9e2d4'), hex('fffaf0'), hex('cfc6b4')] })
    l.elipse(0.75, 0.44, 0.17, 0.035, hex('5b3a26'))
  }
}
