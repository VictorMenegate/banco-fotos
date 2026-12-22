import type { Context } from 'hono'
import { z } from 'zod'
import { BYTES_MAX, lerImagem } from '../core/imagem.ts'
import { deBase64, sha256 } from '../core/bytes.ts'
import type { Db } from './db.ts'
import { ErroDeRegra } from './erros.ts'

const texto = z.string().trim().min(1)
const EhId = z.coerce.number().int().positive()
export const idDe = (c: Context, nome = 'id') => EhId.parse(c.req.param(nome))
export const pessoa = texto.max(60)
export const Arquivo = z.object({
  nome: texto.max(200),
  dados: z.string().min(1).max(Math.ceil(BYTES_MAX / 3) * 4, 'Arquivo passa de 5 MB'),
  mini: z.string().max(400_000).optional(),
  dhash: z.string().regex(/^[0-9a-f]{32}$/),
  borda: z.int().min(0).max(100),
  por: pessoa,
})
export type EntradaArquivo = z.infer<typeof Arquivo>

/** Valida e resume o arquivo antes da transação: o SHA-256 é assíncrono e a transação, não. */
export async function preparar(e: EntradaArquivo) {
  const bytes = deBase64(e.dados)
  if (!bytes) throw new ErroDeRegra('Arquivo não está em base64', 400)
  const lida = lerImagem(bytes)
  if (!lida.ok) throw new ErroDeRegra(lida.erro)
  if (e.mini !== undefined) {
    const b = deBase64(e.mini)
    const m = b && lerImagem(b)
    if (!m || !m.ok || m.mime !== 'image/jpeg') throw new ErroDeRegra('Miniatura inválida', 400)
  }
  return { ...e, ...lida, sha: await sha256(bytes), bytes: bytes.length }
}
export type Preparado = Awaited<ReturnType<typeof preparar>>

/** Guarda a imagem uma vez só, mesmo que ela apareça em várias fotos ou versões. */
export function guardar(db: Db, p: Preparado): number {
  const antes = db.get<{ id: number }>('SELECT id FROM arquivo WHERE sha256 = ?', p.sha)
  if (antes) return antes.id
  return db.run('INSERT INTO arquivo (sha256, mime, largura, altura, bytes, dhash, borda, dados, mini) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    p.sha, p.mime, p.largura, p.altura, p.bytes, p.dhash, p.borda, p.dados, p.mini ?? null).id
}

export function novaVersao(db: Db, fotoId: number, arquivoId: number, nome: string, por: string, agora: Date) {
  return db.run(`INSERT INTO versao (foto_id, numero, arquivo_id, nome_original, enviada_por, enviada_em)
    VALUES (?, (SELECT coalesce(max(numero), 0) + 1 FROM versao WHERE foto_id = ?), ?, ?, ?, ?)`, fotoId, fotoId, arquivoId, nome, por, agora.toISOString()).id
}
