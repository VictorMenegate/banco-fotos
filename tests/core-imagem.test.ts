import { inflateSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { crc32, deBase64, paraBase64 } from '../src/core/bytes.ts'
import { BYTES_MAX, lerImagem } from '../src/core/imagem.ts'
import { zipar } from '../src/core/zip.ts'
import { zlib } from '../src/semente/png.ts'
import { jpeg, pixels, png } from './ajuda.ts'

const liso = png(pixels(40, 30, () => [200, 10, 10]))
const erro = (b: Uint8Array) => { const r = lerImagem(b); return r.ok ? null : r.erro }

test('crc32 confere com o valor de referência', () => {
  expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  expect(crc32(new Uint8Array())).toBe(0)
})
test('base64 vai e volta em arquivo maior que um pedaço', () => {
  const b = Uint8Array.from({ length: 100_001 }, (_, i) => (i * 7) & 255)
  expect(deBase64(paraBase64(b))).toEqual(b)
  expect(deBase64('não é')).toBeNull()
})

describe('PNG', () => {
  test('lê as dimensões', () => expect(lerImagem(liso)).toEqual({ ok: true, mime: 'image/png', largura: 40, altura: 30 }))
  test('recusa cortado em qualquer ponto', () => {
    for (const n of [1, 7, 8, 20, 33, liso.length - 1]) expect(lerImagem(liso.slice(0, n)).ok).toBe(false)
  })
  test('recusa cabeçalho adulterado', () => {
    const b = liso.slice()
    b[19] = 99
    expect(erro(b)).toBe('PNG corrompido')
  })
  test('lê de uma fatia que não começa no byte zero', () => {
    const b = new Uint8Array(liso.length + 5)
    b.set(liso, 5)
    expect(lerImagem(b.subarray(5)).ok).toBe(true)
  })
  test('tamanho de bloco absurdo não estoura', () => {
    const b = liso.slice()
    b.set([0xff, 0xff, 0xff, 0xff], 33)
    expect(erro(b)).toBe('PNG incompleto')
  })
})

describe('JPEG', () => {
  test('lê as dimensões depois de pular a tabela de Huffman', () => expect(lerImagem(jpeg({ largura: 1200, altura: 800 }))).toEqual({ ok: true, mime: 'image/jpeg', largura: 1200, altura: 800 }))
  test('progressivo também', () => expect(lerImagem(jpeg({ largura: 300, altura: 200, sof: 0xc2 }))).toMatchObject({ largura: 300, altura: 200 }))
  test.each([['II', 6], ['MM', 8]] as const)('EXIF %s com orientação %i troca os lados', (ordem, orientacao) =>
    expect(lerImagem(jpeg({ largura: 1200, altura: 800, orientacao, ordem }))).toMatchObject({ largura: 800, altura: 1200 }))
  test('orientação 3 (de cabeça para baixo) não troca', () => expect(lerImagem(jpeg({ largura: 1200, altura: 800, orientacao: 3 }))).toMatchObject({ largura: 1200, altura: 800 }))
  test('aceita sobra depois do fim e recusa sem fim', () => {
    expect(lerImagem(jpeg({ largura: 100, altura: 100, sobra: [1, 2, 3] })).ok).toBe(true)
    expect(erro(jpeg({ largura: 100, altura: 100, semFim: true }))).toBe('JPEG incompleto')
  })
  test('nunca lança em arquivo cortado', () => {
    const b = jpeg({ largura: 100, altura: 100, orientacao: 6 })
    for (let n = 0; n < b.length; n++) expect(lerImagem(b.slice(0, n)).ok).toBe(false)
  })
})

test('recusa vazio, outro formato, grande demais e dimensões fora do limite', () => {
  expect(erro(new Uint8Array())).toBe('Arquivo vazio')
  expect(erro(new TextEncoder().encode('<svg onload="x"/>'))).toBe('Só PNG ou JPEG')
  expect(erro(new Uint8Array(BYTES_MAX + 1))).toBe('Arquivo passa de 5 MB')
  expect(erro(png(pixels(15, 40, () => [0, 0, 0])))).toBe('Imagem menor que 16 px')
  expect(erro(jpeg({ largura: 12_001, altura: 100 }))).toBe('Imagem maior que 12000 px')
})

test('o DEFLATE escrito à mão abre no zlib', () => {
  const ruido = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7919 + (i >> 3) * 31) & 255)
  for (const b of [new Uint8Array(), Uint8Array.of(7), new Uint8Array(1000), new Uint8Array(259).fill(9), ruido, liso]) expect(new Uint8Array(inflateSync(zlib(b)))).toEqual(new Uint8Array(b))
})

describe('ZIP', () => {
  const agora = new Date(2026, 4, 17, 13, 45, 30)
  const z = zipar([{ nome: 'ação.png', dados: Uint8Array.of(1, 2, 3) }, { nome: 'b/c.jpg', dados: new Uint8Array() }], agora)
  const v = new DataView(z.buffer)
  test('fecho aponta para o índice e conta as entradas', () => {
    const f = z.length - 22
    expect(v.getUint32(f, true)).toBe(0x06054b50)
    expect(v.getUint16(f + 10, true)).toBe(2)
    expect(v.getUint32(v.getUint32(f + 16, true), true)).toBe(0x02014b50)
    expect(v.getUint32(f + 16, true) + v.getUint32(f + 12, true)).toBe(f)
  })
  test('cada entrada do índice leva ao cabeçalho local certo', () => {
    let p = v.getUint32(z.length - 6, true)
    const nomes: string[] = []
    for (let i = 0; i < 2; i++) {
      const n = v.getUint16(p + 28, true)
      const nome = new TextDecoder().decode(z.subarray(p + 46, p + 46 + n))
      const local = v.getUint32(p + 42, true)
      expect(v.getUint32(local, true)).toBe(0x04034b50)
      expect(new TextDecoder().decode(z.subarray(local + 30, local + 30 + n))).toBe(nome)
      const tam = v.getUint32(p + 24, true)
      expect(crc32(z.subarray(local + 30 + n, local + 30 + n + tam))).toBe(v.getUint32(p + 16, true))
      nomes.push(nome)
      p += 46 + n
    }
    expect(nomes).toEqual(['ação.png', 'b/c.jpg'])
  })
  test('data no formato do DOS e nome marcado como UTF-8', () => {
    expect(v.getUint16(6, true) & 0x0800).toBe(0x0800)
    expect(v.getUint16(10, true)).toBe((13 << 11) | (45 << 5) | 15)
    expect(v.getUint16(12, true)).toBe((46 << 9) | (5 << 5) | 17)
  })
  test('vazio ainda é um ZIP válido', () => expect(zipar([], agora)).toHaveLength(22))
})
