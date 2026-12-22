export const CAMPOS = ['sku', 'ordem', 'tipo', 'produto', 'versao'] as const
export const PADRAO = '{sku}_{ordem}_{tipo}'
export interface DadosDoNome { sku: string; ordem: number; tipo: string; produto: string; versao: number; mime: string }

const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '')
/** Só letras, números, ponto, hífen e sublinhado: vale em qualquer sistema e não escapa da pasta. */
export const limpar = (t: string) => semAcento(t).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-{2,}/g, '-').replace(/^[-.]+|[-.]+$/g, '')

export function erroDoPadrao(padrao: string): string | null {
  const campos = [...padrao.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]!)
  const errado = campos.find((c) => !(CAMPOS as readonly string[]).includes(c))
  if (errado !== undefined) return `Campo desconhecido: {${errado}}`
  if (/[{}]/.test(padrao.replace(/\{[^{}]*\}/g, ''))) return 'Chave sem par'
  if (/[/\\]/.test(padrao)) return 'O nome não pode ter barra'
  if (!campos.length) return 'Use ao menos um campo'
  return null
}

function umNome(padrao: string, d: DadosDoNome): string {
  const valores: Record<string, string> = {
    sku: limpar(d.sku), tipo: limpar(d.tipo).toLowerCase(), produto: limpar(d.produto).toLowerCase(),
    ordem: String(d.ordem).padStart(2, '0'), versao: `v${d.versao}`,
  }
  const nome = limpar(padrao.replace(/\{(\w+)\}/g, (_, c: string) => valores[c] ?? '')).slice(0, 120) || 'foto'
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(nome.split('.')[0]!) ? `_${nome}` : nome
}

/** Um nome por foto, sem repetir nem quando só muda a caixa (Windows e macOS sobrescreveriam). */
export function nomear(padrao: string, fotos: DadosDoNome[]): string[] {
  const usados = new Set<string>()
  return fotos.map((d) => {
    const base = umNome(padrao, d)
    const ext = d.mime === 'image/png' ? '.png' : '.jpg'
    let nome = base + ext
    for (let n = 2; usados.has(nome.toLowerCase()); n++) nome = `${base}-${n}${ext}`
    usados.add(nome.toLowerCase())
    return nome
  })
}

const fichas = (t: string) => `-${semAcento(t).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-`.replace(/-{2,}/g, '-')
/** Acha o produto (pelo SKU) e o tipo no nome do arquivo. Entre dois SKUs que casam, vale o mais longo. */
export function adivinhar<P extends { id: number; sku: string }, T extends { id: number; nome: string }>(arquivo: string, produtos: P[], tipos: T[]) {
  const nome = fichas(arquivo.replace(/\.[^.]+$/, ''))
  const acha = <X>(lista: X[], texto: (x: X) => string) => lista
    .filter((x) => fichas(texto(x)).length > 2 && nome.includes(fichas(texto(x))))
    .sort((a, b) => texto(b).length - texto(a).length)[0]
  return { produtoId: acha(produtos, (p) => p.sku)?.id ?? null, tipoId: acha(tipos, (t) => t.nome)?.id ?? null }
}
