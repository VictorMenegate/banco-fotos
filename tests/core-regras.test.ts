import { describe, expect, test } from 'vitest'
import { adivinhar, erroDoPadrao, limpar, nomear } from '../src/core/nomes.ts'
import { arrumar, conferir, progresso, recusaDaOrdem, recusaDaRevisao, vagas, type FotoDaVaga } from '../src/core/regras.ts'

describe('conferir', () => {
  const capa = { ladoMin: 600, quadrada: true, fundoBranco: true }
  test('conforme', () => expect(conferir(capa, { largura: 600, altura: 600, borda: 98 })).toEqual([]))
  test('junta todos os problemas', () => expect(conferir(capa, { largura: 599, altura: 900, borda: 97 })).toHaveLength(3))
  test('quadrada tem 1% de folga', () => {
    expect(conferir(capa, { largura: 1000, altura: 990, borda: 100 })).toEqual([])
    expect(conferir(capa, { largura: 1000, altura: 989, borda: 100 })).toEqual(['Não é quadrada'])
  })
  test('tipo livre só olha o lado menor', () => expect(conferir({ ladoMin: 500, quadrada: false, fundoBranco: false }, { largura: 2000, altura: 500, borda: 0 })).toEqual([]))
})

describe('revisão', () => {
  const base = { situacao: 'pendente' as const, aprovar: true, problemas: [] }
  test('aprova conforme e recusa fora da regra', () => {
    expect(recusaDaRevisao(base)).toBeNull()
    expect(recusaDaRevisao({ ...base, problemas: ['Não é quadrada'] })).toContain('Não é quadrada')
  })
  test('reprovar pede motivo e aceita foto fora da regra', () => {
    expect(recusaDaRevisao({ ...base, aprovar: false, motivo: '  ' })).toBe('Informe o motivo')
    expect(recusaDaRevisao({ ...base, aprovar: false, motivo: 'Foco', problemas: ['x'] })).toBeNull()
  })
  test('mudar de ideia pode, repetir não', () => {
    expect(recusaDaRevisao({ ...base, situacao: 'reprovada' })).toBeNull()
    expect(recusaDaRevisao({ ...base, situacao: 'aprovada' })).toBe('A foto já está aprovada')
    expect(recusaDaRevisao({ ...base, situacao: 'reprovada', aprovar: false, motivo: 'x' })).toBe('A foto já está reprovada')
  })
})

describe('vagas', () => {
  const t = [{ id: 1, minimo: 2 }]
  const ok: FotoDaVaga = { tipoId: 1, atual: 'aprovada', vigente: true }
  const pend: FotoDaVaga = { tipoId: 1, atual: 'pendente', vigente: null }
  const repr: FotoDaVaga = { tipoId: 1, atual: 'reprovada', vigente: null }
  const fora: FotoDaVaga = { tipoId: 1, atual: 'aprovada', vigente: false }
  const estado = (...f: FotoDaVaga[]) => vagas(t, f, new Set())[0]!.estado
  test.each([
    ['nada enviado', [], 'falta'], ['uma pronta de duas', [ok], 'falta'], ['duas prontas', [ok, ok], 'ok'],
    ['pendente completa', [ok, pend], 'revisar'], ['pendente não completa', [pend], 'falta'],
    ['reprovada no caminho', [ok, repr], 'refazer'], ['reprovada, mas há outra a revisar', [ok, repr, pend], 'revisar'],
    ['regra mudou', [ok, fora], 'fora'],
  ] as const)('%s', (_, f, e) => expect(estado(...f)).toBe(e))
  test('versão nova em revisão não derruba a aprovada', () => expect(estado(ok, { ...ok, atual: 'pendente' })).toBe('ok'))
  test('versão nova reprovada também não', () => expect(estado(ok, { ...ok, atual: 'reprovada' })).toBe('ok'))
  test('fora da regra com versão nova esperando é a revisar', () => expect(estado(ok, { ...fora, atual: 'pendente' })).toBe('revisar'))
  test('foto de outro tipo não conta', () => expect(estado(ok, { ...ok, tipoId: 2 })).toBe('falta'))
  test('dispensada e mínimo zero não cobram nada', () => {
    expect(vagas(t, [], new Set([1]))[0]!.estado).toBe('dispensada')
    expect(vagas([{ id: 1, minimo: 0 }], [], new Set())[0]!.estado).toBe('ok')
  })
  test('progresso não deixa sobra cobrir falta', () => {
    const ts = [{ id: 1, minimo: 1 }, { id: 2, minimo: 1 }]
    expect(progresso(vagas(ts, [ok, ok, ok], new Set()))).toBe(0.5)
    expect(progresso(vagas(ts, [ok], new Set([2])))).toBe(1)
    expect(progresso([])).toBe(1)
  })
})

describe('galeria', () => {
  const g = [{ id: 1, capa: false }, { id: 2, capa: true }, { id: 3, capa: false }, { id: 4, capa: true }]
  test('a primeira capa sobe e o resto mantém a ordem', () => {
    expect(arrumar(g).map((f) => f.id)).toEqual([2, 1, 3, 4])
    expect(arrumar([g[0]!, g[2]!]).map((f) => f.id)).toEqual([1, 3])
    expect(arrumar([])).toEqual([])
  })
  test('ordem pedida precisa ter exatamente as mesmas fotos', () => {
    for (const p of [[2, 1, 3], [2, 1, 3, 3], [2, 1, 3, 9], [2, 1, 3, 4, 4]]) expect(recusaDaOrdem(g, p)?.conflito).toBe(true)
    expect(recusaDaOrdem(g, [4, 3, 2, 1])).toBeNull()
  })
  test('sem capa na frente é recusada, a não ser que não haja capa', () => {
    expect(recusaDaOrdem(g, [1, 2, 3, 4])).toMatchObject({ conflito: false })
    expect(recusaDaOrdem([g[0]!, g[2]!], [3, 1])).toBeNull()
    expect(recusaDaOrdem([], [])).toBeNull()
  })
})

describe('nomes', () => {
  const d = { sku: 'VAS-01', ordem: 1, tipo: 'Ambiente', produto: 'Vaso de Barro 18 cm', versao: 2, mime: 'image/png' }
  test('preenche os campos sem acento nem espaço', () => {
    expect(nomear('{sku}_{ordem}_{tipo}', [d])).toEqual(['VAS-01_01_ambiente.png'])
    expect(nomear('{produto}-{versao}', [{ ...d, produto: 'Pá de Jardim', mime: 'image/jpeg' }])).toEqual(['pa-de-jardim-v2.jpg'])
  })
  test('repetidos ganham número, inclusive contra nome que já existia', () => {
    expect(nomear('{sku}', [d, { ...d, sku: 'vas-01' }, { ...d, sku: 'VAS-01-2' }])).toEqual(['VAS-01.png', 'vas-01-2.png', 'VAS-01-2-2.png'])
  })
  test('não escapa da pasta nem usa nome reservado', () => {
    expect(limpar('../../etc/passwd')).toBe('etc-passwd')
    expect(nomear('{sku}', [{ ...d, sku: 'con' }])).toEqual(['_con.png'])
    expect(nomear('{produto}', [{ ...d, produto: '日本' }])).toEqual(['foto.png'])
  })
  test('padrão inválido', () => {
    expect(erroDoPadrao('{sku}_{ordem}')).toBeNull()
    expect(erroDoPadrao('{cor}')).toBe('Campo desconhecido: {cor}')
    expect(erroDoPadrao('{sku')).toBe('Chave sem par')
    expect(erroDoPadrao('a/{sku}')).toBe('O nome não pode ter barra')
    expect(erroDoPadrao('foto')).toBe('Use ao menos um campo')
  })
  test('adivinha produto e tipo pelo nome do arquivo', () => {
    const ps = [{ id: 1, sku: 'VAS-01' }, { id: 2, sku: 'VAS-01-AZ' }]
    const ts = [{ id: 7, nome: 'Capa' }, { id: 8, nome: 'Medidas' }]
    expect(adivinhar('vas_01_az CAPA.jpg', ps, ts)).toEqual({ produtoId: 2, tipoId: 7 })
    expect(adivinhar('VAS-01-medidas-final.png', ps, ts)).toEqual({ produtoId: 1, tipoId: 8 })
    expect(adivinhar('VAS-012-capacete.png', ps, ts)).toEqual({ produtoId: null, tipoId: null })
  })
})
