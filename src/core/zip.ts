import { crc32, juntar } from './bytes.ts'

export interface Entrada { nome: string; dados: Uint8Array }

/** ZIP só com armazenamento: PNG e JPEG já são comprimidos, recomprimir gasta tempo e não reduz. */
export function zipar(entradas: Entrada[], agora: Date): Uint8Array<ArrayBuffer> {
  if (entradas.length > 0xffff) throw new RangeError('ZIP aceita até 65.535 arquivos')
  const hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1)
  const dia = (Math.max(0, agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate()
  const corpo: Uint8Array[] = []
  const indice: Uint8Array[] = []
  let pos = 0
  for (const e of entradas) {
    const nome = new TextEncoder().encode(e.nome)
    // Os 26 bytes a partir da versão são iguais no cabeçalho local e no índice.
    const comum = new DataView(new ArrayBuffer(26))
    const campos: [number, number, 2 | 4][] = [
      [0, 20, 2], [2, 0x0800, 2], [4, 0, 2], [6, hora, 2], [8, dia, 2],
      [10, crc32(e.dados), 4], [14, e.dados.length, 4], [18, e.dados.length, 4], [22, nome.length, 2], [24, 0, 2],
    ]
    for (const [i, v, n] of campos) if (n === 2) comum.setUint16(i, v, true); else comum.setUint32(i, v, true)
    const meio = new Uint8Array(comum.buffer)
    const local = juntar([Uint8Array.of(0x50, 0x4b, 3, 4), meio, nome])
    corpo.push(local, e.dados)
    const fim = new DataView(new ArrayBuffer(14))
    fim.setUint32(10, pos, true)
    indice.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), meio, new Uint8Array(fim.buffer), nome)
    pos += local.length + e.dados.length
  }
  const tamIndice = indice.reduce((n, p) => n + p.length, 0)
  if (pos + tamIndice > 0xffffffff) throw new RangeError('ZIP passa de 4 GB')
  const fecho = new DataView(new ArrayBuffer(22))
  fecho.setUint32(0, 0x06054b50, true)
  fecho.setUint16(8, entradas.length, true)
  fecho.setUint16(10, entradas.length, true)
  fecho.setUint32(12, tamIndice, true)
  fecho.setUint32(16, pos, true)
  return juntar([...corpo, ...indice, new Uint8Array(fecho.buffer)])
}
