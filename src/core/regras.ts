export type Situacao = 'pendente' | 'aprovada' | 'reprovada'
export interface Tipo { id: number; nome: string; minimo: number; ladoMin: number; quadrada: boolean; fundoBranco: boolean; capa: boolean }
export interface Medidas { largura: number; altura: number; borda: number }

export const BORDA_MIN = 98

/** O que impede a foto de valer para o tipo. Lista vazia: conforme. */
export function conferir(tipo: Pick<Tipo, 'ladoMin' | 'quadrada' | 'fundoBranco'>, m: Medidas): string[] {
  const r: string[] = []
  const menor = Math.min(m.largura, m.altura)
  if (menor < tipo.ladoMin) r.push(`Lado menor com ${menor} px, mínimo ${tipo.ladoMin}`)
  // 1% de folga: recorte manual raramente sai exato.
  if (tipo.quadrada && Math.abs(m.largura - m.altura) > Math.max(m.largura, m.altura) * 0.01) r.push('Não é quadrada')
  if (tipo.fundoBranco && m.borda < BORDA_MIN) r.push(`Fundo não é branco (${m.borda}% da borda)`)
  return r
}

/** Motivo da recusa, ou null se a decisão pode ser gravada. */
export function recusaDaRevisao(p: { situacao: Situacao; aprovar: boolean; motivo?: string; problemas: string[] }): string | null {
  if (p.situacao === (p.aprovar ? 'aprovada' : 'reprovada')) return `A foto já está ${p.situacao}`
  if (p.aprovar && p.problemas.length) return `Fora da regra: ${p.problemas.join('; ')}`
  if (!p.aprovar && !p.motivo?.trim()) return 'Informe o motivo'
  return null
}

export type EstadoVaga = 'ok' | 'revisar' | 'refazer' | 'falta' | 'fora' | 'dispensada'
/** `vigente` é a última versão aprovada: true se segue a regra de hoje, false se ficou fora, null se não há. */
export interface FotoDaVaga { tipoId: number; atual: Situacao; vigente: boolean | null }
export interface Vaga { tipoId: number; estado: EstadoVaga; prontas: number; minimo: number }

export function vagas(tipos: Pick<Tipo, 'id' | 'minimo'>[], fotos: FotoDaVaga[], dispensados: ReadonlySet<number>): Vaga[] {
  return tipos.map((t) => {
    const suas = fotos.filter((f) => f.tipoId === t.id)
    const prontas = suas.filter((f) => f.vigente === true).length
    const base = { tipoId: t.id, prontas, minimo: t.minimo }
    if (dispensados.has(t.id)) return { ...base, estado: 'dispensada' }
    if (prontas >= t.minimo) return { ...base, estado: 'ok' }
    // Uma foto fora da regra com versão nova esperando revisão já está sendo resolvida.
    const aRevisar = suas.filter((f) => f.vigente !== true && f.atual === 'pendente').length
    if (prontas + aRevisar >= t.minimo) return { ...base, estado: 'revisar' }
    if (suas.some((f) => f.vigente === false && f.atual !== 'pendente')) return { ...base, estado: 'fora' }
    if (suas.some((f) => f.vigente === null && f.atual === 'reprovada')) return { ...base, estado: 'refazer' }
    return { ...base, estado: 'falta' }
  })
}

/** Fração do que é exigido que já está pronta. Sobra em um tipo não cobre falta em outro. */
export function progresso(vs: Vaga[]): number {
  const exigidas = vs.filter((v) => v.estado !== 'dispensada')
  const total = exigidas.reduce((n, v) => n + v.minimo, 0)
  return total ? exigidas.reduce((n, v) => n + Math.min(v.prontas, v.minimo), 0) / total : 1
}

export interface NaGaleria { id: number; capa: boolean }
/** Se há foto de capa, uma delas abre a galeria. O resto mantém a ordem. */
export function arrumar<T extends { capa: boolean }>(galeria: T[]): T[] {
  const i = galeria.findIndex((f) => f.capa)
  return i <= 0 ? [...galeria] : [galeria[i]!, ...galeria.slice(0, i), ...galeria.slice(i + 1)]
}

export function recusaDaOrdem(atual: NaGaleria[], pedida: number[]): { erro: string; conflito: boolean } | null {
  const ids = new Set(atual.map((f) => f.id))
  if (pedida.length !== atual.length || new Set(pedida).size !== pedida.length || pedida.some((id) => !ids.has(id))) {
    return { erro: 'As fotos do produto mudaram. Recarregue.', conflito: true }
  }
  const primeira = atual.find((f) => f.id === pedida[0])
  if (primeira && !primeira.capa && atual.some((f) => f.capa)) return { erro: 'A primeira foto precisa ser de capa', conflito: false }
  return null
}
