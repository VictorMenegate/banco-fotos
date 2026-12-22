import { useEffect, useSyncExternalStore } from 'react'
import type { Situacao, Tipo } from '../core/regras.ts'
import type { Config, Produto } from '../server/repo.ts'
import { api, baixar, useDados } from './kit/api.ts'
import { avisar, tentar, type Tom } from './kit/ui.tsx'

export type { Config, Foto, Pendencia, Produto, Versao } from '../server/repo.ts'
export interface Catalogo { produtos: Produto[]; tipos: Tipo[]; config: Config }

const canal = new EventTarget()
/** Avisa todas as telas abertas de que algo foi gravado. */
export const mudou = () => { canal.dispatchEvent(new Event('mudou')) }
export function useVivo<T>(url: string) {
  const d = useDados<T>(url)
  const { recarregar } = d
  useEffect(() => { canal.addEventListener('mudou', recarregar); return () => canal.removeEventListener('mudou', recarregar) }, [recarregar])
  return d
}
export const gravar = (url: string, metodo: string, corpo?: unknown, ok?: string) =>
  tentar(async () => { try { await api(url, metodo, corpo) } finally { mudou() } }, ok)

export const PESSOAS = ['Bia Nogueira', 'Téo Vasconcelos', 'Lia Sarmento']
const CHAVE = 'banco-fotos:pessoa'
let atual = PESSOAS.find((p) => p === localStorage.getItem(CHAVE)) ?? PESSOAS[0]!
export const eu = () => atual
export function trocarPessoa(p: string) { atual = p; localStorage.setItem(CHAVE, p); canal.dispatchEvent(new Event('pessoa')) }
export const usePessoa = () => useSyncExternalStore((f) => { canal.addEventListener('pessoa', f); return () => canal.removeEventListener('pessoa', f) }, eu)

export const SITUACAO: Record<Situacao, [string, Tom]> = { pendente: ['A revisar', 'aviso'], aprovada: ['Aprovada', 'bom'], reprovada: ['Reprovada', 'ruim'] }
export const peso = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`)

export async function exportar(ids: number[], nome: string) {
  await tentar(async () => {
    const url = URL.createObjectURL(await baixar(`/api/exportar?produtos=${ids.join(',')}`))
    const a = document.createElement('a')
    a.href = url
    a.download = `${nome}.zip`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    avisar('ZIP gerado')
  })
}
