import { useSyncExternalStore } from 'react'
import { api } from './kit/api.ts'
import type { ArquivoPronto } from './preparo.ts'

export interface Alvo { arquivos?: File[]; produtoId?: number; tipoId?: number }
let alvo: Alvo | null = null
const ouvintes = new Set<() => void>()
/** Abre o envio de qualquer tela; null fecha. */
export function abrirEnvio(a: Alvo | null) { alvo = a; ouvintes.forEach((f) => f()) }
export const useAlvo = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => alvo)

export const gravarEnvio = (a: ArquivoPronto, produtoId: number, tipoId: number) => api('/api/fotos', 'POST', { ...a.corpo, produtoId, tipoId })
