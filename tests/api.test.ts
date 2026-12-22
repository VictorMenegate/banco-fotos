import { beforeEach, describe, expect, test } from 'vitest'
import { createApp } from '../src/server/app.ts'
import type { Db } from '../src/server/db.ts'
import { abrirNode } from '../src/server/db-node.ts'
import type { Foto, Versao } from '../src/server/repo.ts'
import { criarTabelas, semear } from '../src/server/schema.ts'
import { corpo, quadrado } from './ajuda.ts'

let db: Db
let app: ReturnType<typeof createApp>
const chamar = async (url: string, method = 'GET', dados?: unknown) => {
  const r = await app.request(url, { method, ...(dados === undefined ? {} : { body: JSON.stringify(dados), headers: { 'content-type': 'application/json' } }) })
  const texto = r.headers.get('content-type')?.includes('json') ? await r.json() : null
  return { s: r.status, d: texto as any }
}
const CAPA = 1, DETALHE = 2
const foto = (x: number, lado = 64) => corpo(lado, lado, quadrado(lado, x))
const enviar = async (x: number, tipoId = DETALHE, produtoId = 1, lado = 64) => (await chamar('/api/fotos', 'POST', { ...foto(x, lado), tipoId, produtoId }))
const ver = async (id: number): Promise<Foto> => (await chamar('/api/fotos')).d.find((f: Foto) => f.id === id)
const aprovar = async (id: number) => chamar(`/api/fotos/${id}/revisao`, 'POST', { versaoId: (await ver(id)).versaoId, aprovar: true, por: 'Bia' })
const total = (t: string) => db.get<{ n: number }>(`SELECT count(*) AS n FROM ${t}`)!.n

beforeEach(async () => {
  db = abrirNode()
  criarTabelas(db)
  app = createApp(db, () => new Date('2026-05-17T12:00:00Z'))
  db.run("INSERT INTO tipo (nome, minimo, lado_min, quadrada, fundo_branco, capa) VALUES ('Capa', 1, 64, 1, 1, 1)")
  await chamar('/api/tipos', 'POST', { nome: 'Detalhe', minimo: 1, ladoMin: 32, quadrada: false, fundoBranco: false })
  await chamar('/api/produtos', 'POST', { sku: 'AAA-1', nome: 'Primeiro' })
  await chamar('/api/produtos', 'POST', { sku: 'BBB-2', nome: 'Segundo' })
})

describe('envio', () => {
  test('grava, serve de volta e avisa das parecidas', async () => {
    const r = await enviar(0.2)
    expect(r).toMatchObject({ s: 201, d: { semelhantes: 0 } })
    const f = await ver(r.d.id)
    expect(f).toMatchObject({ situacao: 'pendente', versao: 1, largura: 64, vigente: null })
    const img = await app.request(`/api/arquivos/${f.arquivoId}/original`)
    expect(img.headers.get('content-type')).toBe('image/png')
    expect(img.headers.get('x-content-type-options')).toBe('nosniff')
    expect(Buffer.from(await img.arrayBuffer()).toString('base64')).toBe(foto(0.2).dados)
    expect((await enviar(0.2, DETALHE, 2, 96)).d.semelhantes).toBe(1)
  })
  test('o mesmo arquivo é recusado no produto, aceito em outro e guardado uma vez', async () => {
    await enviar(0.2)
    expect(await enviar(0.2, CAPA)).toMatchObject({ s: 409, d: { erro: 'Este arquivo já está no produto, em Detalhe' } })
    expect((await enviar(0.2, DETALHE, 2)).s).toBe(201)
    expect(total('arquivo')).toBe(1)
  })
  test('recusa conteúdo que não é imagem, base64 e hash inválidos, produto e tipo inexistentes', async () => {
    const base = { ...foto(0.1), tipoId: DETALHE, produtoId: 1 }
    expect((await chamar('/api/fotos', 'POST', { ...base, dados: btoa('<html>') })).d.erro).toBe('Só PNG ou JPEG')
    expect((await chamar('/api/fotos', 'POST', { ...base, dados: '***' })).s).toBe(400)
    expect((await chamar('/api/fotos', 'POST', { ...base, dhash: 'zz' })).s).toBe(400)
    expect((await chamar('/api/fotos', 'POST', { ...base, mini: btoa('x') })).s).toBe(400)
    expect((await chamar('/api/fotos', 'POST', { ...base, produtoId: 99 })).s).toBe(404)
    expect((await chamar('/api/fotos', 'POST', { ...base, tipoId: 99 })).s).toBe(404)
    expect([total('foto'), total('arquivo')]).toEqual([0, 0])
  })
  test('corpo grande demais para em 413', async () => {
    const r = await app.request('/api/fotos', { method: 'POST', body: 'x'.repeat(9 * 1024 * 1024), headers: { 'content-length': String(9 * 1024 * 1024) } })
    expect(r.status).toBe(413)
  })
  test('JSON quebrado é 400', async () => expect((await app.request('/api/fotos', { method: 'POST', body: '{' })).status).toBe(400))
})

describe('revisão e versões', () => {
  test('a aprovada continua valendo enquanto a versão nova não passa', async () => {
    const { id } = (await enviar(0.2)).d
    expect((await aprovar(id)).s).toBe(200)
    expect((await chamar(`/api/fotos/${id}/versoes`, 'POST', foto(0.5))).s).toBe(201)
    expect(await ver(id)).toMatchObject({ versao: 2, situacao: 'pendente', vigente: { versao: 1 } })
    const v = (await ver(id)).versaoId
    await chamar(`/api/fotos/${id}/revisao`, 'POST', { versaoId: v, aprovar: false, motivo: 'Foco', por: 'Bia' })
    expect(await ver(id)).toMatchObject({ situacao: 'reprovada', motivo: 'Foco', vigente: { versao: 1 } })
    await aprovar(id)
    expect(await ver(id)).toMatchObject({ situacao: 'aprovada', motivo: null, vigente: { versao: 2 } })
  })
  test('decisão sobre versão antiga dá conflito', async () => {
    const { id } = (await enviar(0.2)).d
    const antiga = (await ver(id)).versaoId
    await chamar(`/api/fotos/${id}/versoes`, 'POST', foto(0.5))
    expect((await chamar(`/api/fotos/${id}/revisao`, 'POST', { versaoId: antiga, aprovar: true, por: 'Bia' })).s).toBe(409)
  })
  test('fora da regra não aprova; reprovar sem motivo não passa', async () => {
    const { id } = (await enviar(0.2, CAPA, 1, 48)).d
    expect((await aprovar(id)).d.erro).toContain('mínimo 64')
    expect((await chamar(`/api/fotos/${id}/revisao`, 'POST', { versaoId: (await ver(id)).versaoId, aprovar: false, por: 'Bia' })).d.erro).toBe('Informe o motivo')
  })
  test('voltar cria versão nova com a imagem antiga', async () => {
    const { id } = (await enviar(0.2)).d
    await chamar(`/api/fotos/${id}/versoes`, 'POST', foto(0.5))
    const vs: Versao[] = (await chamar(`/api/fotos/${id}/versoes`)).d
    expect((await chamar(`/api/fotos/${id}/voltar`, 'POST', { versaoId: vs[0]!.id, por: 'Bia' })).s).toBe(409)
    expect((await chamar(`/api/fotos/${id}/voltar`, 'POST', { versaoId: vs[1]!.id, por: 'Bia' })).s).toBe(201)
    expect(await ver(id)).toMatchObject({ versao: 3, arquivoId: vs[1]!.arquivoId, situacao: 'pendente' })
    expect(total('arquivo')).toBe(2)
  })
  test('trocar o tipo derruba a aprovação', async () => {
    const { id } = (await enviar(0.2)).d
    await aprovar(id)
    await chamar(`/api/fotos/${id}`, 'PATCH', { tipoId: CAPA })
    expect(await ver(id)).toMatchObject({ tipo: 'Capa', situacao: 'pendente', vigente: null })
  })
  test('apertar a regra marca a aprovada como fora', async () => {
    await aprovar((await enviar(0.2)).d.id)
    await chamar('/api/tipos/2', 'PUT', { nome: 'Detalhe', minimo: 1, ladoMin: 100, quadrada: false, fundoBranco: false })
    expect((await chamar('/api/produtos/1')).d.vagas[1].estado).toBe('fora')
  })
})

describe('galeria e arquivo morto', () => {
  const ordem = async () => (await chamar('/api/produtos/1')).d.fotos.map((f: Foto) => f.id)
  test('capa enviada depois assume a frente e a ordem é conferida', async () => {
    const a = (await enviar(0.1)).d.id, b = (await enviar(0.3)).d.id, c = (await enviar(0.5, CAPA)).d.id
    expect(await ordem()).toEqual([c, a, b])
    expect((await chamar('/api/produtos/1/ordem', 'PUT', { fotos: [c, b, a] })).s).toBe(204)
    expect(await ordem()).toEqual([c, b, a])
    expect((await chamar('/api/produtos/1/ordem', 'PUT', { fotos: [b, c, a] })).s).toBe(422)
    expect((await chamar('/api/produtos/1/ordem', 'PUT', { fotos: [c, b] })).s).toBe(409)
  })
  test('arquivar, restaurar e excluir sem apagar imagem usada em outro produto', async () => {
    const a = (await enviar(0.1)).d.id
    await enviar(0.1, DETALHE, 2)
    expect((await chamar(`/api/fotos/${a}`, 'DELETE')).s).toBe(409)
    expect((await chamar(`/api/fotos/${a}/arquivar`, 'POST')).s).toBe(200)
    expect((await chamar(`/api/fotos/${a}/arquivar`, 'POST')).s).toBe(409)
    expect((await chamar(`/api/fotos/${a}/versoes`, 'POST', foto(0.4))).s).toBe(409)
    expect(await ordem()).toEqual([])
    expect((await chamar(`/api/fotos/${a}/restaurar`, 'POST')).s).toBe(200)
    expect(await ordem()).toEqual([a])
    await chamar(`/api/fotos/${a}/arquivar`, 'POST')
    expect((await chamar(`/api/fotos/${a}`, 'DELETE')).s).toBe(204)
    expect([total('foto'), total('versao'), total('arquivo')]).toEqual([1, 1, 1])
  })
})

describe('duplicadas', () => {
  const grupos = async () => (await chamar('/api/duplicadas')).d as { distancia: number; fotos: Foto[] }[]
  test('ficar com uma arquiva as outras', async () => {
    await enviar(0.2)
    await enviar(0.2, DETALHE, 1, 96)
    const [g] = await grupos()
    const [a, b] = g!.fotos.map((f) => f.versaoId)
    expect((await chamar('/api/duplicadas/resolver', 'POST', { versoes: [a, b], manter: 999 })).s).toBe(400)
    expect((await chamar('/api/duplicadas/resolver', 'POST', { versoes: [a, b], manter: b })).d).toEqual({ arquivadas: 1 })
    expect(await grupos()).toEqual([])
    expect((await chamar('/api/duplicadas/resolver', 'POST', { versoes: [a, b], manter: b })).s).toBe(409)
  })
  test('par mantido some até chegar versão nova', async () => {
    const { id } = (await enviar(0.2)).d
    await enviar(0.2, DETALHE, 2)
    const v = (await grupos())[0]!.fotos.map((f) => f.versaoId)
    await chamar('/api/duplicadas/resolver', 'POST', { versoes: v, manter: null })
    expect(await grupos()).toEqual([])
    await chamar(`/api/fotos/${id}/versoes`, 'POST', foto(0.2, 96))
    expect(await grupos()).toHaveLength(1)
  })
  test('tolerância é configurável', async () => {
    expect((await chamar('/api/config', 'PATCH', { tolerancia: 31 })).s).toBe(400)
    expect((await chamar('/api/config', 'PATCH', { tolerancia: 0 })).d).toEqual({ padraoNome: '{sku}_{ordem}_{tipo}', tolerancia: 0 })
  })
})

describe('exportação', () => {
  test('leva só as aprovadas, na versão vigente e em pasta por produto', async () => {
    const a = (await enviar(0.1)).d.id, c = (await enviar(0.5, CAPA)).d.id
    await enviar(0.3)
    expect((await chamar('/api/exportar?produtos=1')).s).toBe(422)
    await aprovar(a)
    await aprovar(c)
    await chamar(`/api/fotos/${a}/versoes`, 'POST', foto(0.6))
    expect((await chamar('/api/produtos/1')).d.saida.map((s: { nome: string }) => s.nome)).toEqual(['AAA-1_01_capa.png', 'AAA-1_02_detalhe.png'])
    const um = await app.request('/api/exportar?produtos=1')
    expect(um.headers.get('content-disposition')).toContain('AAA-1.zip')
    const z = Buffer.from(await um.arrayBuffer())
    expect(z.readUInt16LE(z.length - 12)).toBe(2)
    expect(z.includes(Buffer.from(foto(0.1).dados, 'base64'))).toBe(true)
    expect(z.includes(Buffer.from(foto(0.6).dados, 'base64'))).toBe(false)
    const dois = Buffer.from(await (await app.request('/api/exportar?produtos=1,2')).arrayBuffer())
    expect(dois.includes('AAA-1/AAA-1_01_capa.png')).toBe(true)
  })
  test('pedido inválido', async () => {
    expect((await chamar('/api/exportar?produtos=1;2')).s).toBe(400)
    expect((await chamar('/api/exportar?produtos=77')).s).toBe(404)
    expect((await chamar('/api/config', 'PATCH', { padraoNome: '{x}' })).s).toBe(422)
  })
})

test('cadastros: SKU e tipo únicos, capa protegida, dispensa', async () => {
  expect((await chamar('/api/produtos', 'POST', { sku: 'aaa-1', nome: 'x' })).s).toBe(409)
  expect((await chamar('/api/produtos', 'POST', { sku: '../x', nome: 'x' })).s).toBe(400)
  expect((await chamar('/api/produtos/1', 'PUT', { sku: 'AAA-1', nome: 'Novo' })).s).toBe(200)
  expect((await chamar('/api/tipos', 'POST', { nome: 'capa', minimo: 1, ladoMin: 100, quadrada: true, fundoBranco: false })).s).toBe(409)
  expect((await chamar('/api/tipos/1', 'DELETE')).s).toBe(422)
  expect((await chamar('/api/produtos/1/dispensas/1', 'PUT', { dispensar: true })).s).toBe(422)
  expect((await chamar('/api/produtos/1/dispensas/2', 'PUT', { dispensar: true })).s).toBe(204)
  expect((await chamar('/api/produtos/1')).d.vagas[1].estado).toBe('dispensada')
  await enviar(0.2)
  expect((await chamar('/api/tipos/2', 'DELETE')).s).toBe(409)
  expect((await chamar('/api/nada')).s).toBe(404)
})

test('a semente fecha com as próprias regras e não entra duas vezes', async () => {
  const s = abrirNode()
  criarTabelas(s)
  await semear(s, new Date('2026-05-17T12:00:00Z'))
  const n = s.get<{ n: number }>('SELECT count(*) AS n FROM foto')!.n
  await semear(s)
  expect(s.get<{ n: number }>('SELECT count(*) AS n FROM foto')!.n).toBe(n)
  const a = createApp(s)
  const pega = async (u: string) => (await a.request(u)).json()
  const fotos = (await pega('/api/fotos')) as Foto[]
  // Só a foto antiga da mangueira foi aprovada e hoje está fora da regra.
  expect(fotos.filter((f) => f.vigente?.problemas.length).map((f) => f.sku)).toEqual(['MAN-ESP-15'])
  const estados = new Set(((await pega('/api/pendencias')) as { vagas: { estado: string }[] }[]).flatMap((p) => p.vagas.map((v) => v.estado)))
  expect(estados).toEqual(new Set(['ok', 'revisar', 'refazer', 'falta', 'fora', 'dispensada']))
  expect(((await pega('/api/duplicadas')) as unknown[]).length).toBeGreaterThanOrEqual(3)
}, 60_000)
