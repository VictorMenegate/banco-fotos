import { paraBase64, sha256 } from '../core/bytes.ts'
import { lerImagem } from '../core/imagem.ts'
import type { Situacao } from '../core/regras.ts'
import type { Db } from '../server/db.ts'
import { fotografar, type Cena, type Pedido } from './cenas.ts'
import type { NomeObjeto } from './objetos.ts'

interface Envio { s?: Situacao; motivo?: string; fundo?: string; lado?: number; jeito?: number; /** Dias atrás. */ ha?: number }
type Item = [Cena, ...Envio[]]
const ok: Envio = { s: 'aprovada' }
const fila = (ha: number, resto: Envio = {}): Envio => ({ s: 'pendente', ha, ...resto })
const nao = (motivo: string, resto: Envio = {}): Envio => ({ s: 'reprovada', motivo, ...resto })
const CINZA = 'd3d0c9'

const PRODUTOS: { sku: string; nome: string; objeto: NomeObjeto; dispensa?: Cena; fotos: Item[] }[] = [
  { sku: 'VAS-BAR-18', nome: 'Vaso de barro 18 cm', objeto: 'barro', fotos: [['capa', ok], ['detalhe', ok], ['detalhe', { ...ok, jeito: 1 }], ['medidas', ok], ['ambiente', { ...ok, ha: 1 }]] },
  { sku: 'VAS-AZU-18', nome: 'Vaso esmaltado azul 18 cm', objeto: 'azul', fotos: [['capa', ok], ['detalhe', { ...ok, jeito: 1 }], ['detalhe', { ...ok, jeito: 2 }], ['medidas', ok], ['ambiente', { ...ok, jeito: 1 }]] },
  { sku: 'REG-ACO-05', nome: 'Regador de aço 5 L', objeto: 'regador', fotos: [['capa', ok], ['ambiente', { ...ok, jeito: 2 }], ['ambiente', fila(1, { jeito: 2, lado: 520 })], ['detalhe', ok], ['detalhe', fila(1, { jeito: 1 })], ['medidas', ok]] },
  { sku: 'SUC-ROS-01', nome: 'Suculenta rosa no vaso', objeto: 'suculenta', fotos: [['capa', ok], ['detalhe', ok], ['medidas', nao('Largura não confere com a etiqueta')], ['ambiente', { ...ok, jeito: 3, ha: 0 }]] },
  { sku: 'CAC-FLO-02', nome: 'Cacto com flor', objeto: 'cacto', fotos: [['capa', fila(0)], ['detalhe', fila(0, { jeito: 2 })], ['detalhe', fila(0)], ['ambiente', { ...ok, jeito: 4 }]] },
  { sku: 'PAZ-JAR-01', nome: 'Pazinha de jardim', objeto: 'pa', fotos: [['capa', ok], ['detalhe', ok], ['detalhe', { ...ok, jeito: 2 }], ['medidas', ok], ['ambiente', { ...ok, jeito: 5 }]] },
  { sku: 'BOR-AMB-05', nome: 'Borrifador âmbar 500 ml', objeto: 'borrifador', fotos: [['capa', { ...ok, ha: 20 }, fila(1, { lado: 720 })], ['detalhe', ok], ['detalhe', nao('Rótulo cortado', { jeito: 1, ha: 1 })], ['medidas', ok], ['ambiente', ok]] },
  { sku: 'SUB-UNI-20', nome: 'Substrato universal 20 kg', objeto: 'substrato', fotos: [['capa', nao('Fundo cinza', { fundo: CINZA, ha: 6 }), fila(2)], ['detalhe', { ...ok, jeito: 1 }], ['ambiente', { ...ok, jeito: 1 }]] },
  { sku: 'COS-ADA-40', nome: 'Costela-de-adão', objeto: 'costela', fotos: [['capa', fila(3, { lado: 400 })], ['ambiente', { ...ok, jeito: 2 }], ['detalhe', fila(3)]] },
  { sku: 'VAS-TRI-03', nome: 'Trio de vasos coloridos', objeto: 'trio', fotos: [['capa', ok], ['detalhe', { ...ok, jeito: 1 }], ['detalhe', fila(2, { jeito: 2 })], ['medidas', fila(2)], ['ambiente', { ...ok, jeito: 3 }]] },
  { sku: 'SEM-MAN-01', nome: 'Sementes de manjericão', objeto: 'sementes', dispensa: 'ambiente', fotos: [['capa', ok], ['detalhe', ok], ['detalhe', { ...ok, jeito: 1 }], ['medidas', ok]] },
  { sku: 'CES-PAL-28', nome: 'Cesto de palha 28 cm', objeto: 'cesto', fotos: [['capa', nao('Fundo precisa ser branco', { fundo: CINZA, ha: 0 })], ['detalhe', { ...ok, jeito: 2 }], ['ambiente', fila(1, { jeito: 3 })]] },
  { sku: 'MAN-ESP-15', nome: 'Mangueira espiral 15 m', objeto: 'mangueira', fotos: [['capa', ok], ['ambiente', { ...ok, jeito: 2, lado: 480 }], ['detalhe', fila(0)]] },
]

const pedidoDe = (objeto: NomeObjeto, cena: Cena, e: Envio): Pedido =>
  ({ objeto, cena, jeito: e.jeito ?? 0, ...(e.lado ? { lado: e.lado } : {}), ...(e.fundo ? { fundo: e.fundo } : {}) })

async function revelar(p: Pedido) {
  const f = fotografar(p)
  const c = lerImagem(f.bytes)
  if (!c.ok) throw new Error(c.erro)
  return { ...f, ...c, sha: await sha256(f.bytes) }
}

/** Dados fictícios, com fotos desenhadas por código. Só entra com o banco vazio. */
export async function semear(db: Db, agora = new Date()) {
  if (db.get('SELECT 1 FROM produto LIMIT 1')) return
  const quando = (dias: number, minutos: number) => new Date(agora.getTime() - dias * 86_400_000 - minutos * 60_000).toISOString()
  // Desenha e resume tudo antes: o SHA-256 é assíncrono e a transação, não.
  const fotos = new Map<string, Awaited<ReturnType<typeof revelar>>>()
  for (const p of PRODUTOS) for (const [cena, ...envios] of p.fotos) for (const e of envios) {
    const pedido = pedidoDe(p.objeto, cena, e)
    fotos.set(JSON.stringify(pedido), await revelar(pedido))
  }
  const gravados = new Map<string, number>()
  db.tx(() => {
    const tipos = new Map<Cena, number>()
    for (const [cena, nome, minimo, lado, quadrada, branco] of [
      ['capa', 'Capa', 1, 600, 1, 1], ['detalhe', 'Detalhe', 2, 500, 0, 0], ['medidas', 'Medidas', 1, 500, 1, 0], ['ambiente', 'Ambiente', 1, 500, 0, 0],
    ] as const) {
      tipos.set(cena, db.run('INSERT INTO tipo (nome, minimo, lado_min, quadrada, fundo_branco, capa) VALUES (?, ?, ?, ?, ?, ?)', nome, minimo, lado, quadrada, branco, cena === 'capa' ? 1 : 0).id)
    }
    const arquivo = (p: Pedido) => {
      const chave = JSON.stringify(p)
      const antes = gravados.get(chave)
      if (antes) return antes
      const f = fotos.get(chave)!
      const id = db.run('INSERT INTO arquivo (sha256, mime, largura, altura, bytes, dhash, borda, dados) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        f.sha, f.mime, f.largura, f.altura, f.bytes.length, f.dhash, f.borda, paraBase64(f.bytes)).id
      gravados.set(chave, id)
      return id
    }
    let n = 0
    const novaFoto = (produtoId: number, posicao: number, sku: string, cena: Cena, objeto: NomeObjeto, envios: Envio[]) => {
      const foto = db.run('INSERT INTO foto (produto_id, tipo_id, posicao) VALUES (?, ?, ?)', produtoId, tipos.get(cena)!, posicao).id
      envios.forEach((e, k) => {
        n++
        const s = e.s ?? 'pendente'
        const ha = e.ha ?? 4 + (n % 9)
        const revisada = s !== 'pendente'
        db.run(`INSERT INTO versao (foto_id, numero, arquivo_id, nome_original, situacao, motivo, enviada_por, enviada_em, revisada_por, revisada_em)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          foto, k + 1, arquivo(pedidoDe(objeto, cena, e)),
          `${sku}_${cena}${k ? `_v${k + 1}` : ''}.png`, s, e.motivo ?? null, n % 3 ? 'Téo Vasconcelos' : 'Lia Sarmento', quando(ha, 60 + n * 7),
          revisada ? 'Bia Nogueira' : null, revisada ? quando(ha, n) : null)
      })
    }
    for (const p of PRODUTOS) {
      const id = db.run('INSERT INTO produto (sku, nome, criado_em) VALUES (?, ?, ?)', p.sku, p.nome, quando(30, 0)).id
      if (p.dispensa) db.run('INSERT INTO dispensa (produto_id, tipo_id) VALUES (?, ?)', id, tipos.get(p.dispensa)!)
      p.fotos.forEach(([cena, ...envios], i) => novaFoto(id, i, p.sku, cena, p.objeto, envios))
      // O mesmo arquivo enviado também no produto errado.
      if (p.objeto === 'mangueira') novaFoto(id, p.fotos.length, 'REG-ACO-05', 'detalhe', 'regador', [fila(0, { jeito: 0 })])
    }
  })
}
