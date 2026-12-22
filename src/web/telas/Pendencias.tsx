import { useState } from 'react'
import type { EstadoVaga } from '../../core/regras.ts'
import { Imagem } from '../Imagem.tsx'
import { exportar, gravar, useVivo, type Catalogo, type Pendencia, type Produto } from '../dados.ts'
import { ir } from '../kit/rota.ts'
import { pct } from '../kit/formato.ts'
import { Abas, Botao, Campo, Dialogo, Estado, Topo, Vazio, type Tom } from '../kit/ui.tsx'

export const VAGA: Record<EstadoVaga, [string, Tom]> = {
  ok: ['Pronta', 'bom'], revisar: ['A revisar', 'aviso'], refazer: ['Refazer', 'ruim'], falta: ['Falta', 'neutro'], fora: ['Fora da regra', 'ruim'], dispensada: ['Dispensada', 'neutro'],
}

export function Vagas({ v }: { v: Pendencia['vagas'][number] }) {
  const buracos = v.estado === 'dispensada' ? 0 : Math.max(0, v.minimo - v.fotos.length)
  return (
    <div className="vagas">
      <div>{v.fotos.map((f) => <span key={f.id} className={`vaga vaga-${f.situacao}`}><Imagem id={f.arquivoId} /></span>)}{Array.from({ length: buracos }, (_, i) => <span key={i} className="vaga vazia" />)}</div>
      <small className={`tom-${VAGA[v.estado][1]}`}>{VAGA[v.estado][0]}{v.estado !== 'ok' && v.estado !== 'dispensada' && v.minimo > 1 ? ` ${v.prontas}/${v.minimo}` : ''}</small>
    </div>
  )
}

export function FormProduto(p: { produto?: Produto; aoFechar: () => void }) {
  const [sku, setSku] = useState(p.produto?.sku ?? '')
  const [nome, setNome] = useState(p.produto?.nome ?? '')
  const salvar = async () => {
    if (await gravar(p.produto ? `/api/produtos/${p.produto.id}` : '/api/produtos', p.produto ? 'PUT' : 'POST', { sku, nome }, p.produto ? 'Produto salvo' : 'Produto criado')) p.aoFechar()
  }
  return (
    <Dialogo titulo={p.produto ? 'Editar produto' : 'Novo produto'} aoFechar={p.aoFechar} pe={<Botao tipo="primario" type="submit" form="form-produto" disabled={!sku.trim() || !nome.trim()}>Salvar</Botao>}>
      <form id="form-produto" className="grade" onSubmit={(e) => { e.preventDefault(); void salvar() }}>
        <Campo rotulo="SKU">{(id) => <input id={id} autoFocus maxLength={40} value={sku} onChange={(e) => setSku(e.target.value)} />}</Campo>
        <Campo rotulo="Nome">{(id) => <input id={id} maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />}</Campo>
      </form>
    </Dialogo>
  )
}

type Ver = 'faltam' | 'completos' | 'todos'
export function Pendencias() {
  const dados = useVivo<Pendencia[]>('/api/pendencias')
  const catalogo = useVivo<Catalogo>('/api/catalogo')
  const [ver, setVer] = useState<Ver>('faltam')
  const [marcados, setMarcados] = useState<ReadonlySet<number>>(new Set())
  const [novo, setNovo] = useState(false)
  const todos = (dados.dados ?? []).toSorted((a, b) => a.progresso - b.progresso)
  const partes: Record<Ver, Pendencia[]> = { faltam: todos.filter((p) => p.progresso < 1), completos: todos.filter((p) => p.progresso === 1), todos }
  const lista = partes[ver]
  const escolhidos = lista.filter((p) => marcados.has(p.id))
  const tipos = catalogo.dados?.tipos ?? []
  const alternar = (id: number) => setMarcados((m) => { const n = new Set(m); if (!n.delete(id)) n.add(id); return n })
  return (
    <>
      <Topo titulo="Pendências">
        <Botao onClick={() => setNovo(true)}>Novo produto</Botao>
        <Botao tipo="primario" disabled={!escolhidos.length} onClick={() => exportar(escolhidos.map((p) => p.id), escolhidos.length === 1 ? escolhidos[0]!.sku : 'fotos')}>{escolhidos.length ? `Exportar ${escolhidos.length}` : 'Exportar'}</Botao>
      </Topo>
      <Abas atual={ver} aoTrocar={(v) => { setVer(v); setMarcados(new Set()) }} itens={[{ id: 'faltam', rotulo: 'Incompletos', conta: partes.faltam.length }, { id: 'completos', rotulo: 'Completos', conta: partes.completos.length }, { id: 'todos', rotulo: 'Todos', conta: todos.length }]} />
      <Estado {...dados}>
        <section className="cartao">
          {lista.length ? <div className="rolagem"><table className="pendencias">
            <thead><tr>
              <th><input type="checkbox" aria-label="Marcar todos" checked={escolhidos.length === lista.length} onChange={(e) => setMarcados(new Set(e.target.checked ? lista.map((p) => p.id) : []))} /></th>
              <th>Produto</th>
              {tipos.map((t) => { const n = lista.filter((p) => !['ok', 'dispensada'].includes(p.vagas.find((v) => v.tipoId === t.id)?.estado ?? 'ok')).length; return <th key={t.id}>{t.nome}{n > 0 && <b>{n}</b>}</th> })}
            </tr></thead>
            <tbody>{lista.map((p) => (
              <tr key={p.id} className="abre" onClick={(e) => { if (!(e.target as HTMLElement).closest('a, input')) ir(`/produtos/${p.id}`) }}>
                <td><input type="checkbox" aria-label={`Marcar ${p.sku}`} checked={marcados.has(p.id)} onChange={() => alternar(p.id)} /></td>
                <td><a href={`#/produtos/${p.id}`}>{p.nome}</a><small>{p.sku}</small><span className="barra" title={pct(p.progresso, 0)}><i style={{ width: pct(p.progresso, 0).replace(/\s/g, '') }} /></span></td>
                {p.vagas.map((v) => <td key={v.tipoId}><Vagas v={v} /></td>)}
              </tr>))}</tbody>
          </table></div> : <Vazio>{ver === 'faltam' ? 'Tudo completo' : 'Nenhum produto'}</Vazio>}
        </section>
      </Estado>
      {novo && <FormProduto aoFechar={() => setNovo(false)} />}
    </>
  )
}
