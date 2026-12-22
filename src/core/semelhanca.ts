/** Pixels crus, com 3 (RGB) ou 4 (RGBA) canais. */
export interface Pixels { largura: number; altura: number; canais: 3 | 4; dados: ArrayLike<number> }

export const BITS = 128
const LADO = 8
/** Diferença mínima de brilho para o ponto contar. Sem ela, o ruído do JPEG em fundo liso vira bits aleatórios. */
const DEGRAU = 1.5

/** Brilho médio de cada célula de uma grade cols × lins. */
export function reduzir(p: Pixels, cols: number, lins: number): number[] {
  const soma = new Float64Array(cols * lins)
  const conta = new Float64Array(cols * lins)
  const coluna = Array.from({ length: p.largura }, (_, x) => Math.min(cols - 1, Math.floor((x * cols) / p.largura)))
  for (let y = 0; y < p.altura; y++) {
    const l = Math.min(lins - 1, Math.floor((y * lins) / p.altura)) * cols
    for (let x = 0; x < p.largura; x++) {
      const i = (y * p.largura + x) * p.canais
      const c = l + coluna[x]!
      soma[c]! += 0.299 * p.dados[i]! + 0.587 * p.dados[i + 1]! + 0.114 * p.dados[i + 2]!
      conta[c]!++
    }
  }
  return Array.from(soma, (s, i) => (conta[i] ? s / conta[i]! : 0))
}

/** dHash nos dois sentidos: 64 comparações com o vizinho da direita e 64 com o de baixo, em 32 dígitos hexadecimais. */
export function dHash(p: Pixels): string {
  const h = reduzir(p, LADO + 1, LADO)
  const v = reduzir(p, LADO, LADO + 1)
  let bits = ''
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) bits += h[y * 9 + x]! > h[y * 9 + x + 1]! + DEGRAU ? '1' : '0'
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) bits += v[y * 8 + x]! > v[(y + 1) * 8 + x]! + DEGRAU ? '1' : '0'
  return bits.replace(/.{4}/g, (q) => parseInt(q, 2).toString(16))
}

const UNS = Array.from({ length: 16 }, (_, n) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1) + (n >> 3))
export function distancia(a: string, b: string): number {
  if (a.length !== b.length) throw new RangeError('Hashes de tamanhos diferentes')
  let d = 0
  for (let i = 0; i < a.length; i++) d += UNS[parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16)]!
  return d
}

/** Percentual (0 a 100) da moldura externa que é branca. */
export function bordaBranca(p: Pixels): number {
  const m = Math.max(1, Math.round(Math.min(p.largura, p.altura) * 0.02))
  let brancos = 0, total = 0
  for (let y = 0; y < p.altura; y++) {
    const faixa = y < m || y >= p.altura - m
    for (let x = 0; x < p.largura; x++) {
      if (!faixa && x === m) x = Math.max(m, p.largura - m)
      const i = (y * p.largura + x) * p.canais
      total++
      if (Math.min(p.dados[i]!, p.dados[i + 1]!, p.dados[i + 2]!) >= 245) brancos++
    }
  }
  return Math.floor((brancos / total) * 100)
}

export interface Par { a: number; b: number; distancia: number }
export interface Grupo { ids: number[]; distancia: number }
export const chavePar = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`)

/**
 * Junta imagens parecidas. Um grupo só cresce se TODOS os pares dele cabem na tolerância: ligar em corrente
 * (A parece B, B parece C) acabaria pondo no mesmo grupo fotos que não se parecem.
 */
export function agrupar(itens: { id: number; dhash: string }[], tolerancia: number, dispensados: ReadonlySet<string> = new Set()): Grupo[] {
  const pares: Par[] = []
  const perto = new Map<string, number>()
  for (let i = 0; i < itens.length; i++) for (let j = i + 1; j < itens.length; j++) {
    const a = itens[i]!, b = itens[j]!
    const chave = chavePar(a.id, b.id)
    if (dispensados.has(chave)) continue
    const d = distancia(a.dhash, b.dhash)
    if (d <= tolerancia) { pares.push({ a: a.id, b: b.id, distancia: d }); perto.set(chave, d) }
  }
  pares.sort((x, y) => x.distancia - y.distancia || x.a - y.a || x.b - y.b)
  const grupoDe = new Map<number, number[]>()
  for (const p of pares) {
    const ga = grupoDe.get(p.a) ?? [p.a]
    const gb = grupoDe.get(p.b) ?? [p.b]
    if (ga === gb || !ga.every((x) => gb.every((y) => perto.has(chavePar(x, y))))) continue
    const junto = [...ga, ...gb]
    for (const id of junto) grupoDe.set(id, junto)
  }
  return [...new Set(grupoDe.values())].map((g) => {
    const ids = g.toSorted((a, b) => a - b)
    let maior = 0
    for (const a of ids) for (const b of ids) if (a < b) maior = Math.max(maior, perto.get(chavePar(a, b))!)
    return { ids, distancia: maior }
  }).sort((a, b) => a.distancia - b.distancia || a.ids[0]! - b.ids[0]!)
}
