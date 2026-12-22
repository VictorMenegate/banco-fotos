import { crc32 } from './bytes.ts'

export const BYTES_MAX = 5 * 1024 * 1024
export const LADO_MIN = 16
export const LADO_MAX = 12_000

export interface Cabecalho { mime: 'image/png' | 'image/jpeg'; largura: number; altura: number }
export type Leitura = ({ ok: true } & Cabecalho) | { ok: false; erro: string }

const falha = (erro: string): Leitura => ({ ok: false, erro })
const ASSINATURA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Decide o formato pelos bytes, nunca pela extensão, e lê as dimensões sem decodificar a imagem. */
export function lerImagem(b: Uint8Array): Leitura {
  if (!b.length) return falha('Arquivo vazio')
  if (b.length > BYTES_MAX) return falha('Arquivo passa de 5 MB')
  const r = ASSINATURA_PNG.every((v, i) => b[i] === v) ? lerPng(b)
    : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? lerJpeg(b)
    : falha('Só PNG ou JPEG')
  if (!r.ok) return r
  if (Math.min(r.largura, r.altura) < LADO_MIN) return falha(`Imagem menor que ${LADO_MIN} px`)
  if (Math.max(r.largura, r.altura) > LADO_MAX) return falha(`Imagem maior que ${LADO_MAX} px`)
  return r
}

function lerPng(b: Uint8Array): Leitura {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let largura = 0, altura = 0, temDados = false
  let i = 8
  while (i + 12 <= b.length) {
    const tam = v.getUint32(i)
    const tipo = String.fromCharCode(b[i + 4]!, b[i + 5]!, b[i + 6]!, b[i + 7]!)
    if (i + 12 + tam > b.length) break
    if (i === 8) {
      if (tipo !== 'IHDR' || tam !== 13) return falha('PNG sem cabeçalho')
      if (crc32(b.subarray(12, 29)) !== v.getUint32(29)) return falha('PNG corrompido')
      largura = v.getUint32(16)
      altura = v.getUint32(20)
    }
    if (tipo === 'IDAT') temDados = true
    if (tipo === 'IEND') return temDados ? { ok: true, mime: 'image/png', largura, altura } : falha('PNG sem imagem')
    i += 12 + tam
  }
  return falha('PNG incompleto')
}

const ehSof = (m: number) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc

function lerJpeg(b: Uint8Array): Leitura {
  let largura = 0, altura = 0, orientacao = 1
  let i = 2
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return falha('JPEG corrompido')
    const marca = b[i + 1]!
    if (marca === 0xff) { i++; continue } // bytes de enchimento
    if (marca === 0x01 || (marca >= 0xd0 && marca <= 0xd7)) { i += 2; continue }
    if (marca === 0xd9) break
    const tam = (b[i + 2]! << 8) | b[i + 3]!
    if (tam < 2 || i + 2 + tam > b.length) break
    if (ehSof(marca)) {
      if (tam < 8) return falha('JPEG corrompido')
      altura = (b[i + 5]! << 8) | b[i + 6]!
      largura = (b[i + 7]! << 8) | b[i + 8]!
    } else if (marca === 0xe1) {
      orientacao = lerOrientacao(b.subarray(i + 4, i + 2 + tam)) ?? orientacao
    } else if (marca === 0xda) {
      if (!largura || !altura) return falha('JPEG sem dimensões')
      if (!temFim(b, i + 2 + tam)) return falha('JPEG incompleto')
      // Câmera em pé grava a foto deitada e avisa no EXIF; o navegador mostra já girada.
      return orientacao >= 5 ? { ok: true, mime: 'image/jpeg', largura: altura, altura: largura } : { ok: true, mime: 'image/jpeg', largura, altura }
    }
    i += 2 + tam
  }
  return falha('JPEG incompleto')
}

function temFim(b: Uint8Array, inicio: number) {
  // De trás para a frente: há câmera que grava dados próprios depois do fim da imagem.
  for (let i = b.length - 2; i >= inicio; i--) if (b[i] === 0xff && b[i + 1] === 0xd9) return true
  return false
}

function lerOrientacao(s: Uint8Array): number | null {
  if (s.length < 14 || String.fromCharCode(...s.subarray(0, 6)) !== 'Exif\0\0') return null
  const v = new DataView(s.buffer, s.byteOffset + 6, s.byteLength - 6)
  const ordem = v.getUint16(0)
  if (ordem !== 0x4949 && ordem !== 0x4d4d) return null
  const le = ordem === 0x4949
  const ifd = v.getUint32(4, le)
  if (ifd + 2 > v.byteLength) return null
  const n = v.getUint16(ifd, le)
  for (let k = 0; k < n; k++) {
    const p = ifd + 2 + k * 12
    if (p + 12 > v.byteLength) return null
    if (v.getUint16(p, le) === 0x0112) {
      const o = v.getUint16(p + 8, le)
      return o >= 1 && o <= 8 ? o : null
    }
  }
  return null
}
