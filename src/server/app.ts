import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { deBase64 } from '../core/bytes.ts'
import { erroDoPadrao, limpar } from '../core/nomes.ts'
import { zipar } from '../core/zip.ts'
import type { Db } from './db.ts'
import { idDe } from './envio.ts'
import { ErroDeRegra, tratarErros } from './erros.ts'
import * as repo from './repo.ts'
import { rotasDeFotos } from './rotas-fotos.ts'

const Produto = z.object({
  sku: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9]+([._-][A-Za-z0-9]+)*$/, 'use letras e números, separados por hífen ou ponto'),
  nome: z.string().trim().min(1).max(120),
})
const Tipo = z.object({
  nome: z.string().trim().min(1).max(40), minimo: z.int().min(0).max(20), ladoMin: z.int().min(16).max(12_000),
  quadrada: z.boolean(), fundoBranco: z.boolean(),
})

export function createApp(db: Db, relogio: () => Date = () => new Date()) {
  const app = new Hono()
  tratarErros(app)
  app.use('/api/*', bodyLimit({ maxSize: 8 * 1024 * 1024, onError: (c) => c.json({ erro: 'Arquivo passa de 5 MB' }, 413) }))

  app.get('/api/catalogo', (c) => c.json({ produtos: repo.produtos(db), tipos: repo.tipos(db), config: repo.config(db) }))
  app.get('/api/resumo', (c) => c.json({
    revisar: repo.fotos(db, "f.arquivada_em IS NULL AND v.situacao = 'pendente'").length,
    incompletos: repo.pendencias(db).filter((p) => p.progresso < 1).length,
    duplicadas: repo.duplicadas(db).length,
  }))
  app.get('/api/pendencias', (c) => c.json(repo.pendencias(db)))

  const skuLivre = (sku: string, menos = 0) => {
    if (db.get('SELECT 1 FROM produto WHERE sku = ? AND id <> ?', sku, menos)) throw new ErroDeRegra('SKU já cadastrado', 409)
  }
  app.post('/api/produtos', async (c) => {
    const p = Produto.parse(await c.req.json())
    skuLivre(p.sku)
    return c.json({ id: db.run('INSERT INTO produto (sku, nome, criado_em) VALUES (?, ?, ?)', p.sku, p.nome, relogio().toISOString()).id }, 201)
  })
  app.put('/api/produtos/:id', async (c) => {
    const { id } = repo.produto(db, idDe(c))
    const p = Produto.parse(await c.req.json())
    skuLivre(p.sku, id)
    db.run('UPDATE produto SET sku = ?, nome = ? WHERE id = ?', p.sku, p.nome, id)
    return c.json({ id })
  })
  app.get('/api/produtos/:id', (c) => {
    const p = repo.produto(db, idDe(c))
    const { vagas, progresso } = repo.pendencias(db).find((x) => x.id === p.id)!
    return c.json({ ...p, vagas, progresso, fotos: repo.ativas(db, p.id), saida: repo.saida(db, p) })
  })
  app.put('/api/produtos/:id/dispensas/:tipo', async (c) => {
    const p = repo.produto(db, idDe(c)), t = repo.tipo(db, idDe(c, 'tipo'))
    const { dispensar } = z.object({ dispensar: z.boolean() }).parse(await c.req.json())
    if (dispensar && t.capa) throw new ErroDeRegra('A capa não pode ser dispensada')
    db.run(dispensar ? 'INSERT OR IGNORE INTO dispensa (produto_id, tipo_id) VALUES (?, ?)' : 'DELETE FROM dispensa WHERE produto_id = ? AND tipo_id = ?', p.id, t.id)
    return c.body(null, 204)
  })

  const nomeLivre = (nome: string, menos = 0) => {
    if (db.get('SELECT 1 FROM tipo WHERE nome = ? AND id <> ?', nome, menos)) throw new ErroDeRegra('Já existe um tipo com esse nome', 409)
  }
  app.post('/api/tipos', async (c) => {
    const t = Tipo.parse(await c.req.json())
    nomeLivre(t.nome)
    return c.json({ id: db.run('INSERT INTO tipo (nome, minimo, lado_min, quadrada, fundo_branco) VALUES (?, ?, ?, ?, ?)', t.nome, t.minimo, t.ladoMin, +t.quadrada, +t.fundoBranco).id }, 201)
  })
  app.put('/api/tipos/:id', async (c) => {
    const { id, capa } = repo.tipo(db, idDe(c))
    const t = Tipo.parse(await c.req.json())
    nomeLivre(t.nome, id)
    if (capa && t.minimo < 1) throw new ErroDeRegra('A capa é sempre exigida')
    db.run('UPDATE tipo SET nome = ?, minimo = ?, lado_min = ?, quadrada = ?, fundo_branco = ? WHERE id = ?', t.nome, t.minimo, t.ladoMin, +t.quadrada, +t.fundoBranco, id)
    return c.json({ id })
  })
  app.delete('/api/tipos/:id', (c) => {
    const { id, capa } = repo.tipo(db, idDe(c))
    if (capa) throw new ErroDeRegra('O tipo de capa não pode ser excluído')
    if (db.get('SELECT 1 FROM foto WHERE tipo_id = ? LIMIT 1', id)) throw new ErroDeRegra('Há fotos deste tipo, contando as arquivadas', 409)
    db.run('DELETE FROM tipo WHERE id = ?', id)
    return c.body(null, 204)
  })
  app.patch('/api/config', async (c) => {
    const e = z.object({ padraoNome: z.string().trim().min(1).max(120).optional(), tolerancia: z.int().min(0).max(30).optional() }).parse(await c.req.json())
    const erro = e.padraoNome && erroDoPadrao(e.padraoNome)
    if (erro) throw new ErroDeRegra(erro)
    const nova = { ...repo.config(db), ...e }
    db.run('UPDATE config SET padrao_nome = ?, tolerancia = ? WHERE id = 1', nova.padraoNome, nova.tolerancia)
    return c.json(nova)
  })

  app.get('/api/exportar', (c) => {
    const ids = z.string().regex(/^\d+(,\d+)*$/, 'informe os produtos').transform((s) => [...new Set(s.split(',').map(Number))]).parse(c.req.query('produtos') ?? '')
    const escolhidos = ids.map((id) => repo.produto(db, id))
    const entradas = escolhidos.flatMap((p) => repo.saida(db, p).map((s) => ({
      nome: escolhidos.length > 1 ? `${limpar(p.sku)}/${s.nome}` : s.nome,
      dados: deBase64(db.get<{ dados: string }>('SELECT dados FROM arquivo WHERE id = ?', s.arquivoId)!.dados)!,
    })))
    if (!entradas.length) throw new ErroDeRegra('Nenhuma foto aprovada para exportar')
    const nome = escolhidos.length > 1 ? 'fotos' : limpar(escolhidos[0]!.sku)
    return c.body(zipar(entradas, relogio()), 200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${nome}.zip"` })
  })

  rotasDeFotos(app, db, relogio)
  return app
}
