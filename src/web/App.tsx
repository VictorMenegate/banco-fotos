import { useEffect } from 'react'
import { PESSOAS, trocarPessoa, usePessoa, useVivo } from './dados.ts'
import { Envio } from './Envio.tsx'
import { abrirEnvio, useAlvo } from './envio-estado.ts'
import { useRota } from './kit/rota.ts'
import { Casca, Topo } from './kit/ui.tsx'
import { temArquivo } from './preparo.ts'
import { Duplicadas } from './telas/Duplicadas.tsx'
import { Mesa } from './telas/Mesa.tsx'
import { Pendencias } from './telas/Pendencias.tsx'
import { Produto } from './telas/Produto.tsx'
import { Regras } from './telas/Regras.tsx'

function Tela() {
  const { partes } = useRota()
  const [a, b] = partes
  if (!a) return <Mesa />
  if (a === 'produtos') return b ? <Produto key={b} id={Number(b)} /> : <Pendencias />
  if (a === 'duplicadas') return <Duplicadas />
  if (a === 'regras') return <Regras />
  return <Topo titulo="Página não encontrada"><a href="#/">Voltar</a></Topo>
}

export function App() {
  const resumo = useVivo<{ revisar: number; incompletos: number; duplicadas: number }>('/api/resumo').dados
  const pessoa = usePessoa()
  const alvo = useAlvo()
  // Soltar um arquivo em qualquer ponto abre o envio, em vez de o navegador sair da página para mostrá-lo.
  useEffect(() => {
    const sobre = (e: DragEvent) => { if (temArquivo(e)) e.preventDefault() }
    const soltar = (e: DragEvent) => { if (!temArquivo(e)) return; e.preventDefault(); if (!document.querySelector('dialog[open]')) abrirEnvio({ arquivos: [...e.dataTransfer!.files] }) }
    addEventListener('dragover', sobre)
    addEventListener('drop', soltar)
    return () => { removeEventListener('dragover', sobre); removeEventListener('drop', soltar) }
  }, [])
  return (
    <Casca nome="Banco de Fotos" itens={[
      { para: '/', rotulo: 'Mesa de luz', conta: resumo?.revisar }, { para: '/produtos', rotulo: 'Pendências', conta: resumo?.incompletos },
      { para: '/duplicadas', rotulo: 'Duplicadas', conta: resumo?.duplicadas }, { para: '/regras', rotulo: 'Regras' },
    ]} rodape={<select aria-label="Quem está usando" value={pessoa} onChange={(e) => trocarPessoa(e.target.value)}>{PESSOAS.map((p) => <option key={p}>{p}</option>)}</select>}>
      <Tela />
      {alvo && <Envio alvo={alvo} aoFechar={() => abrirEnvio(null)} />}
    </Casca>
  )
}
