import { useState } from 'react'
import { CAMPOS, erroDoPadrao, nomear } from '../../core/nomes.ts'
import type { Tipo } from '../../core/regras.ts'
import { gravar, useVivo, type Catalogo } from '../dados.ts'
import { Botao, Campo, Cartao, Dialogo, Estado, Selo, Topo } from '../kit/ui.tsx'

const NOVO: Omit<Tipo, 'id'> = { nome: '', minimo: 1, ladoMin: 500, quadrada: false, fundoBranco: false, capa: false }

function FormTipo(p: { tipo: Tipo | null; aoFechar: () => void }) {
  const [t, setT] = useState<Omit<Tipo, 'id'>>(p.tipo ?? NOVO)
  const muda = (m: Partial<Tipo>) => setT({ ...t, ...m })
  const { nome, minimo, ladoMin, quadrada, fundoBranco } = t
  const salvar = async () => { if (await gravar(p.tipo ? `/api/tipos/${p.tipo.id}` : '/api/tipos', p.tipo ? 'PUT' : 'POST', { nome, minimo, ladoMin, quadrada, fundoBranco }, 'Tipo salvo')) p.aoFechar() }
  return (
    <Dialogo titulo={p.tipo ? p.tipo.nome : 'Novo tipo'} aoFechar={p.aoFechar} pe={<>
      {p.tipo && !p.tipo.capa && <Botao tipo="perigo" onClick={async () => { if (await gravar(`/api/tipos/${p.tipo!.id}`, 'DELETE', undefined, 'Tipo excluído')) p.aoFechar() }}>Excluir</Botao>}
      <Botao tipo="primario" type="submit" form="form-tipo" disabled={!nome.trim()}>Salvar</Botao>
    </>}>
      <form id="form-tipo" className="grade" onSubmit={(e) => { e.preventDefault(); void salvar() }}>
        <Campo rotulo="Nome">{(id) => <input id={id} autoFocus maxLength={40} value={nome} onChange={(e) => muda({ nome: e.target.value })} />}</Campo>
        <div className="grade dois">
          <Campo rotulo="Quantidade mínima">{(id) => <input id={id} type="number" required min={t.capa ? 1 : 0} max={20} value={minimo} onChange={(e) => muda({ minimo: e.target.valueAsNumber })} />}</Campo>
          <Campo rotulo="Lado menor (px)">{(id) => <input id={id} type="number" required min={16} max={12000} value={ladoMin} onChange={(e) => muda({ ladoMin: e.target.valueAsNumber })} />}</Campo>
        </div>
        <label className="linha-flex"><input type="checkbox" checked={quadrada} onChange={(e) => muda({ quadrada: e.target.checked })} />Quadrada</label>
        <label className="linha-flex"><input type="checkbox" checked={fundoBranco} onChange={(e) => muda({ fundoBranco: e.target.checked })} />Fundo branco</label>
      </form>
    </Dialogo>
  )
}

function Nomes({ catalogo }: { catalogo: Catalogo }) {
  const [padrao, setPadrao] = useState(catalogo.config.padraoNome)
  const erro = erroDoPadrao(padrao)
  const p = catalogo.produtos[0] ?? { sku: 'ABC-01', nome: 'Produto' }
  const exemplos = erro ? [] : nomear(padrao, catalogo.tipos.map((t, i) => ({ sku: p.sku, produto: p.nome, tipo: t.nome, ordem: i + 1, versao: 1, mime: i % 2 ? 'image/jpeg' : 'image/png' })))
  return (
    <Cartao titulo="Nome na exportação">
      <form className="grade" onSubmit={(e) => { e.preventDefault(); void gravar('/api/config', 'PATCH', { padraoNome: padrao }, 'Padrão salvo') }}>
        <div className="linha-flex"><input className="cresce mono" aria-label="Padrão do nome" maxLength={120} value={padrao} onChange={(e) => setPadrao(e.target.value)} /><Botao type="submit" tipo="primario" disabled={!!erro || padrao.trim() === catalogo.config.padraoNome}>Salvar</Botao></div>
        <div className="linha-flex">{CAMPOS.map((c) => <Botao key={c} pequeno onClick={() => setPadrao((x) => `${x}{${c}}`)}>{`{${c}}`}</Botao>)}</div>
        {erro ? <small className="tom-ruim">{erro}</small> : <ol className="nomes mono">{exemplos.map((n) => <li key={n}>{n}</li>)}</ol>}
      </form>
    </Cartao>
  )
}

export function Regras() {
  const dados = useVivo<Catalogo>('/api/catalogo')
  const [aberto, setAberto] = useState<Tipo | 'novo' | null>(null)
  return (
    <>
      <Topo titulo="Regras"><Botao tipo="primario" onClick={() => setAberto('novo')}>Novo tipo</Botao></Topo>
      <Estado {...dados}>{dados.dados && <>
        <div className="grade gabaritos">{dados.dados.tipos.map((t) => (
          <button type="button" key={t.id} className="cartao gabarito" onClick={() => setAberto(t)}>
            <span className={`moldura ${t.quadrada ? 'quadrada' : ''} ${t.fundoBranco ? 'branca' : ''}`} aria-hidden="true"><i /><em>{t.ladoMin} px</em></span>
            <span><b>{t.nome}</b><small>{t.minimo === 0 ? 'Opcional' : t.minimo === 1 ? '1 foto' : `${t.minimo} fotos`}</small></span>
            <span className="linha-flex">{t.quadrada && <Selo>Quadrada</Selo>}{t.fundoBranco && <Selo>Fundo branco</Selo>}{!t.quadrada && !t.fundoBranco && <Selo>Formato livre</Selo>}</span>
          </button>))}</div>
        <Nomes key={dados.dados.config.padraoNome} catalogo={dados.dados} />
      </>}</Estado>
      {aberto && <FormTipo tipo={aberto === 'novo' ? null : aberto} aoFechar={() => setAberto(null)} />}
    </>
  )
}
