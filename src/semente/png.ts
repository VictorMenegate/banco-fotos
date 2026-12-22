import { crc32, juntar } from '../core/bytes.ts'

/** Codificador PNG mínimo (RGB, 8 bits), síncrono: o banco de exemplo nasce igual no Node e no navegador. */
export function codificarPng(largura: number, altura: number, rgb: ArrayLike<number>): Uint8Array<ArrayBuffer> {
  const linha = largura * 3
  const bruto = new Uint8Array((linha + 1) * altura)
  for (let y = 0, o = 0; y < altura; y++) {
    bruto[o++] = 2 // filtro "Up": linha igual à de cima vira zeros
    for (let x = 0, i = y * linha; x < linha; x++, i++) bruto[o++] = rgb[i]! - (y ? rgb[i - linha]! : 0)
  }
  const ihdr = new Uint8Array(13)
  const v = new DataView(ihdr.buffer)
  v.setUint32(0, largura)
  v.setUint32(4, altura)
  ihdr.set([8, 2, 0, 0, 0], 8)
  return juntar([
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    bloco('IHDR', ihdr), bloco('IDAT', zlib(bruto)), bloco('IEND', new Uint8Array()),
  ])
}

function bloco(tipo: string, dados: Uint8Array) {
  const miolo = juntar([new TextEncoder().encode(tipo), dados])
  const tam = new DataView(new ArrayBuffer(8))
  tam.setUint32(0, dados.length)
  tam.setUint32(4, crc32(miolo))
  return juntar([new Uint8Array(tam.buffer, 0, 4), miolo, new Uint8Array(tam.buffer, 4, 4)])
}

const BASES = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258]
const EXTRAS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]
const espelhar = (v: number, n: number) => { let r = 0; for (let i = 0; i < n; i++) r |= ((v >> i) & 1) << (n - 1 - i); return r }
/** Tabela fixa de Huffman do DEFLATE: [código já espelhado, tamanho]. */
const HUFF = Array.from({ length: 288 }, (_, s): [number, number] => {
  const [v, n] = s < 144 ? [0x30 + s, 8] : s < 256 ? [0x190 + s - 144, 9] : s < 280 ? [s - 256, 7] : [0xc0 + s - 280, 8]
  return [espelhar(v!, n!), n!]
})

/** DEFLATE em um bloco, procurando repetição só a 1 e a 3 bytes: basta para desenho de cor chapada. */
export function zlib(b: Uint8Array): Uint8Array<ArrayBuffer> {
  const sai = new Uint8Array(Math.ceil(b.length * 1.13) + 16)
  let o = 0, acumulo = 0, bits = 0
  const por = (v: number, n: number) => {
    acumulo |= v << bits
    bits += n
    while (bits >= 8) { sai[o++] = acumulo & 255; acumulo >>>= 8; bits -= 8 }
  }
  const simbolo = (s: number) => { const h = HUFF[s]!; por(h[0], h[1]) }
  const repete = (i: number, d: number) => {
    if (i < d) return 0
    let n = 0
    while (n < 258 && i + n < b.length && b[i + n] === b[i + n - d]) n++
    return n
  }
  sai[o++] = 0x78
  sai[o++] = 0x01
  por(1, 1)
  por(1, 2)
  for (let i = 0; i < b.length;) {
    const r1 = repete(i, 1)
    const r3 = r1 === 258 ? 0 : repete(i, 3)
    const n = Math.max(r1, r3)
    if (n < 3) { simbolo(b[i++]!); continue }
    let k = BASES.length - 1
    while (BASES[k]! > n) k--
    simbolo(257 + k)
    por(n - BASES[k]!, EXTRAS[k]!)
    por(espelhar(r1 >= r3 ? 0 : 2, 5), 5)
    i += n
  }
  simbolo(256)
  if (bits) por(0, 8 - bits)
  let s1 = 1, s2 = 0
  for (let i = 0; i < b.length;) {
    for (const fim = Math.min(i + 3800, b.length); i < fim; i++) { s1 += b[i]!; s2 += s1 }
    s1 %= 65521
    s2 %= 65521
  }
  sai.set([s2 >> 8, s2 & 255, s1 >> 8, s1 & 255], o)
  return sai.slice(0, o + 4)
}
