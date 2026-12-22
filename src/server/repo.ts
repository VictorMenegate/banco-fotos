import { agrupar, chavePar } from '../core/semelhanca.ts'
import { nomear } from '../core/nomes.ts'
import { arrumar, conferir, progresso, vagas, type Situacao, type Tipo } from '../core/regras.ts'
import type { Db, Valor } from './db.ts'
import { ErroDeRegra } from './erros.ts'

export interface Produto { id: number; sku: string; nome: string }
export interface Foto {
  id: number; produtoId: number; sku: string; produto: string; tipoId: number; tipo: string; capa: boolean; posicao: number; arquivadaEm: string | null
  versaoId: number; versao: number; situacao: Situacao; motivo: string | null; nomeOriginal: string
  enviadaPor: string; enviadaEm: string; revisadaPor: string | null; revisadaEm: string | null
  arquivoId: number; mime: string; largura: number; altura: number; bytes: number; dhash: string; borda: number; problemas: string[]
  /** Última versão aprovada: é ela que vale na exportação, mesmo com outra mais nova em revisão. */
  vigente: { versao: number; arquivoId: number; mime: string; problemas: string[] } | null
}
export interface Versao {
  id: number; numero: number; arquivoId: number; situacao: Situacao; motivo: string | null; nomeOriginal: string
  enviadaPor: string; enviadaEm: string; revisadaPor: string | null; revisadaEm: string | null; largura: number; altura: number
}
export interface Config { padraoNome: string; tolerancia: number }

type LinhaTipo = Omit<Tipo, 'quadrada' | 'fundoBranco' | 'capa'> & { quadrada: number; fundoBranco: number; capa: number }
export const tipos = (db: Db): Tipo[] =>
  db.all<LinhaTipo>('SELECT id, nome, minimo, lado_min AS ladoMin, quadrada, fundo_branco AS fundoBranco, capa FROM tipo ORDER BY capa DESC, id')
    .map((t) => ({ ...t, quadrada: !!t.quadrada, fundoBranco: !!t.fundoBranco, capa: !!t.capa }))
export const produtos = (db: Db) => db.all<Produto>('SELECT id, sku, nome FROM produto ORDER BY nome')
export const config = (db: Db) => db.get<Config>('SELECT padrao_nome AS padraoNome, tolerancia FROM config WHERE id = 1')!

type Bruta = Omit<Foto, 'tipo' | 'capa' | 'problemas' | 'vigente'> & { gVersao: number | null; gArquivo: number; gMime: string; gLargura: number; gAltura: number; gBorda: number }

export function fotos(db: Db, onde = '1 = 1', ...p: Valor[]): Foto[] {
  const porId = new Map(tipos(db).map((t) => [t.id, t]))
  return db.all<Bruta>(`
    SELECT f.id, f.produto_id AS produtoId, p.sku, p.nome AS produto, f.tipo_id AS tipoId, f.posicao, f.arquivada_em AS arquivadaEm,
      v.id AS versaoId, v.numero AS versao, v.situacao, v.motivo, v.nome_original AS nomeOriginal,
      v.enviada_por AS enviadaPor, v.enviada_em AS enviadaEm, v.revisada_por AS revisadaPor, v.revisada_em AS revisadaEm,
      a.id AS arquivoId, a.mime, a.largura, a.altura, a.bytes, a.dhash, a.borda,
      g.numero AS gVersao, ga.id AS gArquivo, ga.mime AS gMime, ga.largura AS gLargura, ga.altura AS gAltura, ga.borda AS gBorda
    FROM foto f
    JOIN produto p ON p.id = f.produto_id
    JOIN versao v ON v.foto_id = f.id AND v.numero = (SELECT max(numero) FROM versao WHERE foto_id = f.id)
    JOIN arquivo a ON a.id = v.arquivo_id
    LEFT JOIN versao g ON g.foto_id = f.id AND g.numero = (SELECT max(numero) FROM versao WHERE foto_id = f.id AND situacao = 'aprovada')
    LEFT JOIN arquivo ga ON ga.id = g.arquivo_id
    WHERE ${onde} ORDER BY p.nome, f.posicao, f.id`, ...p).map(({ gVersao, gArquivo, gMime, gLargura, gAltura, gBorda, ...f }) => {
    const t = porId.get(f.tipoId)!
    return {
      ...f, tipo: t.nome, capa: t.capa, problemas: conferir(t, f),
      vigente: gVersao === null ? null : { versao: gVersao, arquivoId: gArquivo, mime: gMime, problemas: conferir(t, { largura: gLargura, altura: gAltura, borda: gBorda }) },
    }
  })
}

export function foto(db: Db, id: number): Foto {
  const f = fotos(db, 'f.id = ?', id)[0]
  if (!f) throw new ErroDeRegra('Foto não encontrada', 404)
  return f
}
export function produto(db: Db, id: number): Produto {
  const p = db.get<Produto>('SELECT id, sku, nome FROM produto WHERE id = ?', id)
  if (!p) throw new ErroDeRegra('Produto não encontrado', 404)
  return p
}
export function tipo(db: Db, id: number): Tipo {
  const t = tipos(db).find((x) => x.id === id)
  if (!t) throw new ErroDeRegra('Tipo não encontrado', 404)
  return t
}
export const ativas = (db: Db, produtoId: number) => fotos(db, 'f.produto_id = ? AND f.arquivada_em IS NULL', produtoId)
export const versoes = (db: Db, fotoId: number) => db.all<Versao>(`
  SELECT v.id, v.numero, v.arquivo_id AS arquivoId, v.situacao, v.motivo, v.nome_original AS nomeOriginal, v.enviada_por AS enviadaPor,
    v.enviada_em AS enviadaEm, v.revisada_por AS revisadaPor, v.revisada_em AS revisadaEm, a.largura, a.altura
  FROM versao v JOIN arquivo a ON a.id = v.arquivo_id WHERE v.foto_id = ? ORDER BY v.numero DESC`, fotoId)

export function pendencias(db: Db) {
  const ts = tipos(db)
  const todas = Map.groupBy(fotos(db, 'f.arquivada_em IS NULL'), (f) => f.produtoId)
  const dispensas = Map.groupBy(db.all<{ p: number; t: number }>('SELECT produto_id AS p, tipo_id AS t FROM dispensa'), (d) => d.p)
  return produtos(db).map((p) => {
    const suas = todas.get(p.id) ?? []
    const vs = vagas(ts, suas.map((f) => ({ tipoId: f.tipoId, atual: f.situacao, vigente: f.vigente && !f.vigente.problemas.length })), new Set(dispensas.get(p.id)?.map((d) => d.t)))
    return {
      ...p, progresso: progresso(vs),
      vagas: vs.map((v) => ({ ...v, fotos: suas.filter((f) => f.tipoId === v.tipoId).map((f) => ({ id: f.id, arquivoId: f.arquivoId, situacao: f.situacao })) })),
    }
  })
}
export type Pendencia = ReturnType<typeof pendencias>[number]

export function duplicadas(db: Db) {
  const todas = new Map(fotos(db, 'f.arquivada_em IS NULL').map((f) => [f.versaoId, f]))
  const livres = new Set(db.all<{ a: number; b: number }>('SELECT a, b FROM par_dispensado').map((p) => chavePar(p.a, p.b)))
  return agrupar([...todas.values()].map((f) => ({ id: f.versaoId, dhash: f.dhash })), config(db).tolerancia, livres)
    .map((g) => ({ distancia: g.distancia, fotos: g.ids.map((id) => todas.get(id)!) }))
}

/** Grava a ordem dada, com uma capa sempre abrindo a galeria. */
export function gravarOrdem(db: Db, galeria: { id: number; capa: boolean }[]) {
  arrumar(galeria).forEach((f, i) => db.run('UPDATE foto SET posicao = ? WHERE id = ?', i, f.id))
}

/** O que sai na exportação: a versão vigente de cada foto, na ordem da galeria, já com nome. */
export function saida(db: Db, p: Produto) {
  const prontas = arrumar(ativas(db, p.id).filter((f) => f.vigente))
  const nomes = nomear(config(db).padraoNome, prontas.map((f, i) => ({ sku: p.sku, produto: p.nome, tipo: f.tipo, ordem: i + 1, versao: f.vigente!.versao, mime: f.vigente!.mime })))
  return prontas.map((f, i) => ({ fotoId: f.id, arquivoId: f.vigente!.arquivoId, nome: nomes[i]! }))
}
