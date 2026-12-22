import { useEffect, useRef, useState } from 'react'
import { adivinhar } from '../core/nomes.ts'
import { conferir } from '../core/regras.ts'
import { distancia } from '../core/semelhanca.ts'
import { gravarEnvio, type Alvo } from './envio-estado.ts'
import { mudou, peso, type Catalogo, type Foto } from './dados.ts'
import { useDados } from './kit/api.ts'
import { Botao, Dialogo, Estado, Selo, avisar } from './kit/ui.tsx'
import { ACEITA, prepararArquivo, temArquivo, type ArquivoPronto } from './preparo.ts'

interface Linha { chave: number; arquivo: File; url: string; pronto?: ArquivoPronto; erro?: string; produtoId: number | null; tipoId: number | null; fase: 'espera' | 'enviando' | 'enviada' }
let seq = 0

export function Envio(p: { alvo: Alvo; aoFechar: () => void }) {
  const catalogo = useDados<Catalogo>('/api/catalogo')
  const fotos = useDados<Foto[]>('/api/fotos')
  const carregou = !!catalogo.dados && !!fotos.dados
  return (
    carregou ? <Lista {...p} catalogo={catalogo.dados!} fotos={fotos.dados!} />
      : <Dialogo titulo="Enviar fotos" largo aoFechar={p.aoFechar}><Estado carregando={!catalogo.erro && !fotos.erro} erro={catalogo.erro ?? fotos.erro}>{null}</Estado></Dialogo>
  )
}

function Lista(p: { alvo: Alvo; aoFechar: () => void; catalogo: Catalogo; fotos: Foto[] }) {
  const { produtos, tipos, config } = p.catalogo
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [sobre, setSobre] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const entrada = useRef<HTMLInputElement>(null)
  const mudar = (chave: number, m: Partial<Linha>) => setLinhas((l) => l.map((x) => (x.chave === chave ? { ...x, ...m } : x)))

  const juntar = async (arquivos: File[]) => {
    const novas = arquivos.map((arquivo): Linha => {
      const g = adivinhar(arquivo.name, produtos, tipos)
      return { chave: ++seq, arquivo, url: URL.createObjectURL(arquivo), produtoId: p.alvo.produtoId ?? g.produtoId, tipoId: p.alvo.tipoId ?? g.tipoId, fase: 'espera' }
    })
    setLinhas((l) => [...l, ...novas])
    // Uma de cada vez: decodificar vinte fotos grandes juntas derruba a aba.
    for (const n of novas) {
      try { mudar(n.chave, { pronto: await prepararArquivo(n.arquivo) }) } catch (e) { mudar(n.chave, { erro: (e as Error).message }) }
    }
  }
  const iniciou = useRef(false)
  useEffect(() => { if (!iniciou.current) { iniciou.current = true; if (p.alvo.arquivos?.length) void juntar(p.alvo.arquivos) } })

  const urls = useRef<string[]>([])
  urls.current = linhas.map((l) => l.url)
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const prontas = linhas.filter((l) => l.pronto && l.produtoId && l.tipoId && l.fase === 'espera')
  const enviar = async () => {
    setEnviando(true)
    let foram = 0
    for (const l of prontas) {
      mudar(l.chave, { fase: 'enviando', erro: undefined })
      try {
        await gravarEnvio(l.pronto!, l.produtoId!, l.tipoId!)
        mudar(l.chave, { fase: 'enviada' })
        foram++
      } catch (e) { mudar(l.chave, { fase: 'espera', erro: (e as Error).message }) }
    }
    setEnviando(false)
    mudou()
    if (foram) avisar(foram === 1 ? '1 foto enviada' : `${foram} fotos enviadas`)
    if (foram === linhas.length) p.aoFechar()
  }

  return (
    <Dialogo titulo="Enviar fotos" largo aoFechar={p.aoFechar} pe={<>
      <Botao onClick={() => entrada.current!.click()}>Escolher arquivos</Botao>
      <Botao tipo="primario" disabled={!prontas.length || enviando} onClick={enviar}>{enviando ? 'Enviando' : prontas.length ? `Enviar ${prontas.length}` : 'Enviar'}</Botao>
    </>}>
      <input ref={entrada} type="file" accept={ACEITA} multiple hidden onChange={(e) => { void juntar([...e.target.files!]); e.target.value = '' }} />
      <div className={`soltar ${sobre ? 'sobre' : ''} ${linhas.length ? 'cheio' : ''}`}
        onDragOver={(e) => { if (temArquivo(e)) { e.preventDefault(); setSobre(true) } }} onDragLeave={() => setSobre(false)}
        onDrop={(e) => { if (temArquivo(e)) { e.preventDefault(); e.stopPropagation(); setSobre(false); void juntar([...e.dataTransfer.files]) } }}>
        {!linhas.length && <p><b>Solte as fotos aqui</b><br />PNG ou JPEG, até 5 MB. O SKU no nome do arquivo já escolhe o produto.</p>}
        <ul>{linhas.map((l) => {
          const tipo = tipos.find((t) => t.id === l.tipoId)
          const parecidas = l.pronto ? p.fotos.filter((f) => !f.arquivadaEm && distancia(f.dhash, l.pronto!.corpo.dhash) <= config.tolerancia) : []
          const problemas = tipo && l.pronto ? conferir(tipo, { ...l.pronto, borda: l.pronto.corpo.borda }) : []
          return (
            <li key={l.chave}>
              {l.pronto ? <img src={l.url} alt="" /> : <span />}
              <div>
                <b>{l.arquivo.name}</b>
                <small>{l.pronto ? `${l.pronto.largura} × ${l.pronto.altura}, ` : ''}{peso(l.arquivo.size)}</small>
                {l.erro && <small className="tom-ruim" role="alert">{l.erro}</small>}
                {problemas.map((x) => <small key={x} className="tom-aviso">{x}</small>)}
                {l.fase !== 'enviada' && parecidas[0] && <small className="tom-aviso">Parecida com {parecidas[0].sku}, {parecidas[0].tipo}{parecidas.length > 1 ? ` e mais ${parecidas.length - 1}` : ''}</small>}
              </div>
              {l.fase === 'enviada' ? <Selo tom="bom">Enviada</Selo> : <>
                <select aria-label="Produto" value={l.produtoId ?? ''} disabled={enviando} onChange={(e) => mudar(l.chave, { produtoId: Number(e.target.value) || null })}>
                  <option value="">Produto</option>{produtos.map((x) => <option key={x.id} value={x.id}>{x.sku} {x.nome}</option>)}
                </select>
                <select aria-label="Tipo" value={l.tipoId ?? ''} disabled={enviando} onChange={(e) => mudar(l.chave, { tipoId: Number(e.target.value) || null })}>
                  <option value="">Tipo</option>{tipos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                </select>
                <Botao tipo="fantasma" pequeno aria-label={`Tirar ${l.arquivo.name}`} disabled={enviando} onClick={() => setLinhas((x) => x.filter((y) => y.chave !== l.chave))}>×</Botao>
              </>}
            </li>)
        })}</ul>
      </div>
    </Dialogo>
  )
}
