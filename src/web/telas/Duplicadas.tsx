import { useEffect, useState } from 'react'
import { BITS } from '../../core/semelhanca.ts'
import { Imagem } from '../Imagem.tsx'
import { SITUACAO, gravar, useVivo, type Catalogo, type Foto } from '../dados.ts'
import { Botao, Dialogo, Estado, Selo, Topo, Vazio } from '../kit/ui.tsx'

interface Grupo { distancia: number; fotos: Foto[] }

function Comparar(p: { a: Foto; b: Foto; aoFechar: () => void }) {
  const [x, setX] = useState(50)
  return (
    <Dialogo titulo="Comparar" aoFechar={p.aoFechar}>
      <div className="cortina">
        <Imagem id={p.a.arquivoId} inteira alt={`${p.a.sku}, ${p.a.tipo}`} />
        <div style={{ clipPath: `inset(0 0 0 ${x}%)` }}><Imagem id={p.b.arquivoId} inteira alt={`${p.b.sku}, ${p.b.tipo}`} /></div>
        <i style={{ left: `${x}%` }} />
        <input type="range" aria-label="Posição da divisão" min={0} max={100} value={x} onChange={(e) => setX(Number(e.target.value))} />
      </div>
      <div className="cortina-pe"><span><b>{p.a.sku}</b> {p.a.largura} × {p.a.altura}</span><span><b>{p.b.sku}</b> {p.b.largura} × {p.b.altura}</span></div>
    </Dialogo>
  )
}

export function Duplicadas() {
  const dados = useVivo<Grupo[]>('/api/duplicadas')
  const catalogo = useVivo<Catalogo>('/api/catalogo')
  const [par, setPar] = useState<[Foto, Foto] | null>(null)
  const gravada = catalogo.dados?.config.tolerancia
  const [tol, setTol] = useState<number>()
  useEffect(() => { setTol(gravada) }, [gravada])
  useEffect(() => {
    if (tol === undefined || gravada === undefined || tol === gravada) return
    const t = setTimeout(() => void gravar('/api/config', 'PATCH', { tolerancia: tol }), 250)
    return () => clearTimeout(t)
  }, [tol, gravada])
  const resolver = (g: Grupo, manter: number | null) => gravar('/api/duplicadas/resolver', 'POST', { versoes: g.fotos.map((f) => f.versaoId), manter },
    manter === null ? 'Mantidas' : g.fotos.length === 2 ? '1 foto arquivada' : `${g.fotos.length - 1} fotos arquivadas`)
  return (
    <>
      <Topo titulo="Duplicadas">
        {tol !== undefined && <label className="tolerancia">Tolerância <input type="range" min={0} max={30} value={tol} onChange={(e) => setTol(Number(e.target.value))} /><output>{tol} de {BITS}</output></label>}
      </Topo>
      <Estado {...dados}>
        {dados.dados?.length === 0 && <section className="cartao"><Vazio>Nenhuma foto parecida</Vazio></section>}
        <div className="grade grupos">{dados.dados?.map((g) => {
          const iguais = new Set(g.fotos.map((f) => f.arquivoId)).size === 1
          const outros = new Set(g.fotos.map((f) => f.produtoId)).size > 1
          return (
            <section className="cartao" key={g.fotos.map((f) => f.versaoId).join('-')}>
              <header>
                <div className="linha-flex"><Selo tom={iguais ? 'ruim' : 'aviso'}>{iguais ? 'Mesmo arquivo' : g.distancia === 0 ? 'Mesma imagem' : `${g.distancia} ${g.distancia === 1 ? 'ponto diferente' : 'pontos diferentes'}`}</Selo>{outros && <Selo>Produtos diferentes</Selo>}</div>
                <div className="linha-flex">{!iguais && <Botao pequeno onClick={() => setPar([g.fotos[0]!, g.fotos[1]!])}>Comparar</Botao>}<Botao pequeno onClick={() => resolver(g, null)}>Manter todas</Botao></div>
              </header>
              <div className="gemeas">{g.fotos.map((f) => (
                <figure key={f.id}>
                  <div className="janela"><Imagem id={f.arquivoId} alt={`${f.produto}, ${f.tipo}`} /></div>
                  <figcaption><a href={`#/produtos/${f.produtoId}`}>{f.produto}</a><small>{f.tipo}, {f.largura} × {f.altura}</small><small className={`tom-${SITUACAO[f.situacao][1]}`}>{SITUACAO[f.situacao][0]}</small></figcaption>
                  <Botao pequeno onClick={() => resolver(g, f.versaoId)}>Ficar só com esta</Botao>
                </figure>))}</div>
            </section>)
        })}</div>
      </Estado>
      {par && <Comparar a={par[0]} b={par[1]} aoFechar={() => setPar(null)} />}
    </>
  )
}
