import { describe, expect, test } from 'vitest'
import { agrupar, bordaBranca, dHash, distancia, reduzir } from '../src/core/semelhanca.ts'
import { pixels, quadrado } from './ajuda.ts'

const f = (n: number) => '0'.repeat(32 - n) + 'f'.repeat(n) // 4 bits por dígito

describe('dHash', () => {
  const base = pixels(200, 200, quadrado(200, 0.2))
  test('32 dígitos, e imagem lisa dá zero', () => {
    expect(dHash(base)).toMatch(/^[0-9a-f]{32}$/)
    expect(dHash(pixels(50, 50, () => [90, 90, 90]))).toBe('0'.repeat(32))
  })
  test('ruído pequeno em fundo liso não vira bit', () => {
    expect(dHash(pixels(90, 90, (x, y) => { const r = 200 + ((x * 31 + y * 17) % 3); return [r, r, r] }))).toBe('0'.repeat(32))
  })
  test('sobrevive a outra resolução e a outro brilho', () => {
    expect(distancia(dHash(base), dHash(pixels(470, 470, quadrado(470, 0.2))))).toBeLessThanOrEqual(2)
    expect(distancia(dHash(base), dHash(pixels(200, 200, (x, y) => quadrado(200, 0.2)(x, y).map((c) => c * 0.8) as [number, number, number])))).toBeLessThanOrEqual(2)
  })
  test('separa composições diferentes', () => expect(distancia(dHash(base), dHash(pixels(200, 200, quadrado(200, 0.6))))).toBeGreaterThan(10))
  test('degradê claro para escuro liga todos os bits do sentido', () => {
    expect(dHash(pixels(90, 90, (x) => [255 - x * 2, 255 - x * 2, 255 - x * 2]))).toBe('f'.repeat(16) + '0'.repeat(16))
    expect(dHash(pixels(90, 90, (_, y) => [255 - y * 2, 255 - y * 2, 255 - y * 2]))).toBe('0'.repeat(16) + 'f'.repeat(16))
  })
  test('RGBA e RGB dão o mesmo', () => {
    const dados = new Uint8Array(200 * 200 * 4)
    for (let i = 0; i < 40_000; i++) dados.set([...base.dados.subarray(i * 3, i * 3 + 3), 255], i * 4)
    expect(dHash({ largura: 200, altura: 200, canais: 4, dados })).toBe(dHash(base))
  })
  test('reduzir faz a média da célula', () => {
    const r = reduzir(pixels(4, 2, (x) => (x < 2 ? [0, 0, 0] : [100, 100, 100])), 2, 1)
    expect(r[0]).toBe(0)
    expect(r[1]).toBeCloseTo(100)
  })
})

test('distância de Hamming', () => {
  expect(distancia(f(0), f(0))).toBe(0)
  expect(distancia(f(0), f(32))).toBe(128)
  expect(distancia('08', '01')).toBe(2)
  expect(() => distancia('0', '00')).toThrow(RangeError)
})

test('borda branca olha só a moldura', () => {
  expect(bordaBranca(pixels(100, 100, quadrado(100, 0.3)))).toBe(100)
  expect(bordaBranca(pixels(100, 100, () => [240, 240, 240]))).toBe(0)
  expect(bordaBranca(pixels(100, 100, (_, y) => (y < 50 ? [255, 255, 255] : [0, 0, 0])))).toBe(50)
  expect(bordaBranca(pixels(100, 100, () => [255, 255, 200]))).toBe(0) // amarelado não é branco
})

describe('agrupar', () => {
  test('exatas e próximas no mesmo grupo, com a maior distância', () => {
    expect(agrupar([{ id: 3, dhash: f(1) }, { id: 1, dhash: f(0) }, { id: 2, dhash: f(0) }, { id: 9, dhash: f(20) }], 4)).toEqual([{ ids: [1, 2, 3], distancia: 4 }])
  })
  test('não encadeia: A~B e B~C, com A longe de C', () => {
    expect(agrupar([{ id: 1, dhash: f(0) }, { id: 2, dhash: f(1) }, { id: 3, dhash: f(2) }], 4)).toEqual([{ ids: [1, 2], distancia: 4 }])
  })
  test('par dispensado não volta, mas uma terceira foto ainda casa', () => {
    const itens = [{ id: 1, dhash: f(0) }, { id: 2, dhash: f(0) }]
    expect(agrupar(itens, 4, new Set(['1-2']))).toEqual([])
    expect(agrupar([...itens, { id: 3, dhash: f(0) }], 4, new Set(['1-2']))).toEqual([{ ids: [1, 3], distancia: 0 }])
  })
  test('tolerância é inclusiva', () => {
    const itens = [{ id: 1, dhash: f(0) }, { id: 2, dhash: f(1) }]
    expect(agrupar(itens, 3)).toEqual([])
    expect(agrupar(itens, 4)).toHaveLength(1)
  })
  test('grupos nunca dividem foto e todo par cabe na tolerância', () => {
    let s = 7
    const itens = Array.from({ length: 60 }, (_, id) => ({ id, dhash: Array.from({ length: 32 }, (_, i) => { s = (s * 48271) % 2147483647; return i < 28 ? '0' : (s % 16).toString(16) }).join('') }))
    const h = new Map(itens.map((i) => [i.id, i.dhash]))
    const gs = agrupar(itens, 5)
    const todos = gs.flatMap((g) => g.ids)
    expect(gs.length).toBeGreaterThan(3)
    expect(new Set(todos).size).toBe(todos.length)
    for (const g of gs) for (const a of g.ids) for (const b of g.ids) expect(distancia(h.get(a)!, h.get(b)!)).toBeLessThanOrEqual(5)
  })
})
