import { useRef, useState } from 'react'
import { Imagem } from '../Imagem.tsx'
import { InspetorDialogo } from '../Inspetor.tsx'
import { SITUACAO, exportar, gravar, useVivo, type Catalogo, type Foto, type Pendencia } from '../dados.ts'
import { abrirEnvio } from '../envio-estado.ts'
import { Botao, Cartao, Estado, Selo, Topo, Vazio } from '../kit/ui.tsx'
import { ACEITA, temArquivo } from '../preparo.ts'
import { FormProduto, VAGA } from './Pendencias.tsx'
import { Marca } from './Mesa.tsx'

type Detalhe = Pendencia & { fotos: Foto[]; saida: { fotoId: number; arquivoId: number; nome: string }[] }
type TipoDe = Catalogo['tipos'][number]

function Requisitos({ t }: { t: TipoDe }) {
  return <small>{[`${t.minimo} no mínimo`, `${t.ladoMin} px`, t.quadrada && 'quadrada', t.fundoBranco && 'fundo branco'].filter(Boolean).join(', ')}</small>
}

function Solta(p: { produtoId: number; tipo: TipoDe }) {
  const [sobre, setSobre] = useState(false)
  const entrada = useRef<HTMLInputElement>(null)
  const abrir = (arquivos: File[]) => { if (arquivos.length) abrirEnvio({ arquivos, produtoId: p.produtoId, tipoId: p.tipo.id }) }
  return (
    <>
      <button type="button" className={`solta ${sobre ? 'sobre' : ''}`} aria-label={`Enviar ${p.tipo.nome}`} onClick={() => entrada.current!.click()}
        onDragOver={(e) => { if (temArquivo(e)) { e.preventDefault(); setSobre(true) } }} onDragLeave={() => setSobre(false)}
        onDrop={(e) => { if (temArquivo(e)) { e.preventDefault(); e.stopPropagation(); setSobre(false); abrir([...e.dataTransfer.files]) } }}>+</button>
      <input ref={entrada} type="file" accept={ACEITA} multiple hidden onChange={(e) => { abrir([...e.target.files!]); e.target.value = '' }} />
    </>
  )
}

export function Produto({ id }: { id: number }) {
  const dados = useVivo<Detalhe>(`/api/produtos/${id}`)
  const catalogo = useVivo<Catalogo>('/api/catalogo')
  const [aberta, setAberta] = useState<number | null>(null)
  const [editar, setEditar] = useState(false)
  const [arrasta, setArrasta] = useState<number | null>(null)
  const [alvo, setAlvo] = useState<number | null>(null)
  const p = dados.dados
  const foto = p?.fotos.find((f) => f.id === aberta)
  const mover = (de: number, para: number) => {
    const ids = p!.fotos.map((f) => f.id)
    const [x] = ids.splice(de, 1)
    ids.splice(para, 0, x!)
    void gravar(`/api/produtos/${id}/ordem`, 'PUT', { fotos: ids })
  }
  const soltar = (para: number) => { if (arrasta !== null && arrasta !== para) mover(arrasta, para); setArrasta(null); setAlvo(null) }
  return (
    <>
      <Topo titulo={p?.nome ?? 'Produto'} sub={p && <><a href="#/produtos">Pendências</a> / {p.sku}</>}>
        {p && <><Botao onClick={() => setEditar(true)}>Editar</Botao><Botao tipo="primario" disabled={!p.saida.length} onClick={() => exportar([p.id], p.sku)}>Exportar {p.saida.length || ''}</Botao></>}
      </Topo>
      <Estado {...dados}>{p && <>
        {p.fotos.length > 0 && <section className="filme" aria-label="Ordem das fotos"><ol>{p.fotos.map((f, i) => {
          const nome = p.saida.find((s) => s.fotoId === f.id)?.nome
          return (
            <li key={f.id} draggable className={`${arrasta === i ? 'indo' : ''} ${alvo === i && arrasta !== i ? 'alvo' : ''}`}
              onDragStart={(e) => { setArrasta(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(f.id)) }} onDragEnd={() => { setArrasta(null); setAlvo(null) }}
              onDragOver={(e) => { if (arrasta !== null) { e.preventDefault(); setAlvo(i) } }} onDrop={(e) => { if (arrasta !== null) { e.preventDefault(); soltar(i) } }}>
              <button type="button" className="quadro" aria-label={`Abrir ${f.tipo}`} onClick={() => setAberta(f.id)}><Imagem id={f.arquivoId} /><Marca situacao={f.situacao} />{f.situacao === 'pendente' && <i className="ponto" />}</button>
              <div className="quadro-pe"><button type="button" aria-label="Mover para antes" disabled={i === 0} onClick={() => mover(i, i - 1)}>‹</button><b>{i + 1}</b><span>{f.tipo}</span><button type="button" aria-label="Mover para depois" disabled={i === p.fotos.length - 1} onClick={() => mover(i, i + 1)}>›</button></div>
              <small title={nome}>{nome ?? SITUACAO[f.situacao][0]}</small>
            </li>)
        })}</ol></section>}
        <div className="grade g2 tipos">{catalogo.dados?.tipos.map((t) => {
          const v = p.vagas.find((x) => x.tipoId === t.id)
          if (!v) return null
          const suas = p.fotos.filter((f) => f.tipoId === t.id)
          return (
            <Cartao key={t.id} className={v.estado === 'dispensada' ? 'dispensado' : ''} titulo={<>{t.nome} <Selo tom={VAGA[v.estado][1]}>{VAGA[v.estado][0]}</Selo></>}
              acao={!t.capa && <Botao pequeno tipo="fantasma" onClick={() => gravar(`/api/produtos/${p.id}/dispensas/${t.id}`, 'PUT', { dispensar: v.estado !== 'dispensada' })}>{v.estado === 'dispensada' ? 'Exigir' : 'Dispensar'}</Botao>}>
              <Requisitos t={t} />
              <div className="recebidas">
                {suas.map((f) => <button type="button" key={f.id} className={`vaga vaga-${f.situacao}`} aria-label={`Abrir ${f.tipo}, ${SITUACAO[f.situacao][0]}`} onClick={() => setAberta(f.id)}><Imagem id={f.arquivoId} /></button>)}
                <Solta produtoId={p.id} tipo={t} />
              </div>
              {suas.flatMap((f) => (f.motivo ? [`Reprovada: ${f.motivo}`] : f.problemas).map((x) => <p key={`${f.id}${x}`} className="tom-ruim nota">{x}</p>))}
            </Cartao>)
        })}</div>
        {!catalogo.dados && !catalogo.carregando && <Vazio>{catalogo.erro}</Vazio>}
      </>}</Estado>
      {foto && <InspetorDialogo key={foto.id} foto={foto} aoFechar={() => setAberta(null)} />}
      {editar && p && <FormProduto produto={p} aoFechar={() => setEditar(false)} />}
    </>
  )
}
