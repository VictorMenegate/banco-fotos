import type { Hono } from 'hono'
import { z } from 'zod'
import { deBase64 } from '../core/bytes.ts'
import { recusaDaOrdem, recusaDaRevisao } from '../core/regras.ts'
import { distancia } from '../core/semelhanca.ts'
import type { Db } from './db.ts'
import { Arquivo, guardar, idDe, novaVersao, pessoa, preparar } from './envio.ts'
import { ErroDeRegra } from './erros.ts'
import * as repo from './repo.ts'

const Id = z.int().positive()

export function rotasDeFotos(app: Hono, db: Db, relogio: () => Date) {
  const viva = (id: number) => {
    const f = repo.foto(db, id)
    if (f.arquivadaEm) throw new ErroDeRegra('A foto está arquivada', 409)
    return f
  }
  /** A tela decide sobre a versão que estava vendo. Se chegou outra, a decisão não vale para ela. */
  const mesmaVersao = (f: repo.Foto, versaoId: number) => {
    if (f.versaoId !== versaoId) throw new ErroDeRegra('Chegou uma versão nova desta foto. Recarregue.', 409)
  }
  const jaNoProduto = (produtoId: number, sha: string) => {
    const f = db.get<{ tipo: string }>(`SELECT t.nome AS tipo FROM foto f JOIN tipo t ON t.id = f.tipo_id JOIN versao v ON v.foto_id = f.id
      JOIN arquivo a ON a.id = v.arquivo_id WHERE f.produto_id = ? AND f.arquivada_em IS NULL AND a.sha256 = ?
      AND v.numero = (SELECT max(numero) FROM versao WHERE foto_id = f.id)`, produtoId, sha)
    if (f) throw new ErroDeRegra(`Este arquivo já está no produto, em ${f.tipo}`, 409)
  }
  const semelhantes = (id: number) => {
    const f = repo.foto(db, id)
    const { tolerancia } = repo.config(db)
    return repo.fotos(db, 'f.arquivada_em IS NULL AND f.id <> ?', id).filter((x) => distancia(x.dhash, f.dhash) <= tolerancia).length
  }

  app.get('/api/fotos', (c) => c.json(repo.fotos(db)))
  app.get('/api/fotos/:id/versoes', (c) => c.json(repo.versoes(db, repo.foto(db, idDe(c)).id)))
  app.get('/api/arquivos/:id/:qual{original|mini}', (c) => {
    const a = db.get<{ mime: string; dados: string; mini: string | null }>('SELECT mime, dados, mini FROM arquivo WHERE id = ?', idDe(c))
    if (!a) throw new ErroDeRegra('Arquivo não encontrado', 404)
    const mini = c.req.param('qual') === 'mini' && a.mini !== null
    return c.body(deBase64(mini ? a.mini! : a.dados)!, 200, {
      'content-type': mini ? 'image/jpeg' : a.mime, 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff',
    })
  })

  app.post('/api/fotos', async (c) => {
    const e = Arquivo.extend({ produtoId: Id, tipoId: Id }).parse(await c.req.json())
    const p = await preparar(e)
    const id = db.tx(() => {
      const produto = repo.produto(db, e.produtoId), tipo = repo.tipo(db, e.tipoId)
      jaNoProduto(produto.id, p.sha)
      const galeria = repo.ativas(db, produto.id)
      const nova = db.run('INSERT INTO foto (produto_id, tipo_id, posicao) VALUES (?, ?, ?)', produto.id, tipo.id, galeria.length).id
      novaVersao(db, nova, guardar(db, p), p.nome, p.por, relogio())
      repo.gravarOrdem(db, [...galeria, { id: nova, capa: tipo.capa }])
      return nova
    })
    return c.json({ id, semelhantes: semelhantes(id) }, 201)
  })
  app.post('/api/fotos/:id/versoes', async (c) => {
    const id = idDe(c)
    const p = await preparar(Arquivo.parse(await c.req.json()))
    db.tx(() => {
      const f = viva(id)
      jaNoProduto(f.produtoId, p.sha)
      novaVersao(db, f.id, guardar(db, p), p.nome, p.por, relogio())
    })
    return c.json({ id, semelhantes: semelhantes(id) }, 201)
  })
  app.post('/api/fotos/:id/voltar', async (c) => {
    const e = z.object({ versaoId: Id, por: pessoa }).parse(await c.req.json())
    const f = viva(idDe(c))
    const v = repo.versoes(db, f.id).find((x) => x.id === e.versaoId)
    if (!v) throw new ErroDeRegra('Versão não encontrada', 404)
    if (v.arquivoId === f.arquivoId) throw new ErroDeRegra('Esta imagem já é a versão atual', 409)
    novaVersao(db, f.id, v.arquivoId, v.nomeOriginal, e.por, relogio())
    return c.json({ id: f.id }, 201)
  })

  app.post('/api/fotos/:id/revisao', async (c) => {
    const e = z.object({ versaoId: Id, aprovar: z.boolean(), motivo: z.string().trim().max(200).optional(), por: pessoa }).parse(await c.req.json())
    const f = viva(idDe(c))
    mesmaVersao(f, e.versaoId)
    const erro = recusaDaRevisao({ situacao: f.situacao, aprovar: e.aprovar, motivo: e.motivo, problemas: f.problemas })
    if (erro) throw new ErroDeRegra(erro, 409)
    db.run('UPDATE versao SET situacao = ?, motivo = ?, revisada_por = ?, revisada_em = ? WHERE id = ?',
      e.aprovar ? 'aprovada' : 'reprovada', e.aprovar ? null : e.motivo!, e.por, relogio().toISOString(), f.versaoId)
    return c.json({ id: f.id })
  })
  app.patch('/api/fotos/:id', async (c) => {
    const { tipoId } = z.object({ tipoId: Id }).parse(await c.req.json())
    const f = viva(idDe(c)), t = repo.tipo(db, tipoId)
    if (t.id !== f.tipoId) db.tx(() => {
      db.run('UPDATE foto SET tipo_id = ? WHERE id = ?', t.id, f.id)
      // Aprovada como detalhe não vale como capa: volta para a fila.
      db.run("UPDATE versao SET situacao = 'pendente', revisada_por = NULL, revisada_em = NULL WHERE foto_id = ? AND situacao = 'aprovada'", f.id)
      repo.gravarOrdem(db, repo.ativas(db, f.produtoId))
    })
    return c.json({ id: f.id })
  })

  const arquivar = (f: repo.Foto) => {
    db.run('UPDATE foto SET arquivada_em = ? WHERE id = ?', relogio().toISOString(), f.id)
    repo.gravarOrdem(db, repo.ativas(db, f.produtoId))
  }
  app.post('/api/fotos/:id/arquivar', (c) => {
    const f = viva(idDe(c))
    db.tx(() => arquivar(f))
    return c.json({ id: f.id })
  })
  app.post('/api/fotos/:id/restaurar', (c) => {
    const f = repo.foto(db, idDe(c))
    if (!f.arquivadaEm) throw new ErroDeRegra('A foto não está arquivada', 409)
    db.tx(() => {
      const galeria = repo.ativas(db, f.produtoId)
      db.run('UPDATE foto SET arquivada_em = NULL WHERE id = ?', f.id)
      repo.gravarOrdem(db, [...galeria, f])
    })
    return c.json({ id: f.id })
  })
  app.delete('/api/fotos/:id', (c) => {
    const f = repo.foto(db, idDe(c))
    if (!f.arquivadaEm) throw new ErroDeRegra('Arquive a foto antes de excluir', 409)
    db.tx(() => {
      const arquivos = new Set(repo.versoes(db, f.id).map((v) => v.arquivoId))
      db.run('DELETE FROM foto WHERE id = ?', f.id)
      for (const a of arquivos) db.run('DELETE FROM arquivo WHERE id = ? AND NOT EXISTS (SELECT 1 FROM versao WHERE arquivo_id = ?)', a, a)
    })
    return c.body(null, 204)
  })
  app.put('/api/produtos/:id/ordem', async (c) => {
    const { fotos } = z.object({ fotos: z.array(Id).max(500) }).parse(await c.req.json())
    const atual = repo.ativas(db, repo.produto(db, idDe(c)).id)
    const recusa = recusaDaOrdem(atual, fotos)
    if (recusa) throw new ErroDeRegra(recusa.erro, recusa.conflito ? 409 : 422)
    db.tx(() => repo.gravarOrdem(db, fotos.map((id) => atual.find((f) => f.id === id)!)))
    return c.body(null, 204)
  })

  app.get('/api/duplicadas', (c) => c.json(repo.duplicadas(db)))
  /** `manter` nulo: são fotos diferentes mesmo, e os pares não voltam a aparecer até chegar versão nova. */
  app.post('/api/duplicadas/resolver', async (c) => {
    const e = z.object({ versoes: z.array(Id).min(2).max(200), manter: Id.nullable() }).parse(await c.req.json())
    const ids = [...new Set(e.versoes)].sort((a, b) => a - b)
    if (ids.length < 2) throw new ErroDeRegra('Escolha ao menos duas fotos', 400)
    if (e.manter !== null && !ids.includes(e.manter)) throw new ErroDeRegra('A foto mantida precisa ser do grupo', 400)
    const todas = repo.fotos(db, 'f.arquivada_em IS NULL')
    const grupo = ids.map((id) => {
      const f = todas.find((x) => x.versaoId === id)
      if (!f) throw new ErroDeRegra('O grupo mudou. Recarregue.', 409)
      return f
    })
    db.tx(() => {
      if (e.manter !== null) for (const f of grupo) { if (f.versaoId !== e.manter) arquivar(f) }
      else ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => db.run('INSERT OR IGNORE INTO par_dispensado (a, b) VALUES (?, ?)', a, b)))
    })
    return c.json({ arquivadas: e.manter === null ? 0 : grupo.length - 1 })
  })
}
