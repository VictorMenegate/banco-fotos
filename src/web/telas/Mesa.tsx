import { useEffect, useMemo, useState } from 'react'
import { Imagem } from '../Imagem.tsx'
import { Inspetor, InspetorDialogo, revisar } from '../Inspetor.tsx'
import { SITUACAO, useVivo, type Catalogo, type Foto } from '../dados.ts'
import { abrirEnvio } from '../envio-estado.ts'
import { useRota } from '../kit/rota.ts'
import { Abas, Botao, Estado, Vazio } from '../kit/ui.tsx'

type Ver = 'todas' | 'revisar' | 'reprovadas' | 'aprovadas' | 'arquivadas'
const PASSA: Record<Ver, (f: Foto) => boolean> = {
  todas: (f) => !f.arquivadaEm,
  revisar: (f) => !f.arquivadaEm && f.situacao === 'pendente',
  reprovadas: (f) => !f.arquivadaEm && f.situacao === 'reprovada',
  aprovadas: (f) => !f.arquivadaEm && f.situacao === 'aprovada',
  arquivadas: (f) => !!f.arquivadaEm,
}
const ROTULO: Record<Ver, string> = { todas: 'Todas', revisar: 'A revisar', reprovadas: 'Reprovadas', aprovadas: 'Aprovadas', arquivadas: 'Arquivadas' }
const VISTAS = Object.keys(PASSA) as Ver[]

const estreita = matchMedia('(max-width: 1080px)')
function useEstreita() {
  const [v, setV] = useState(estreita.matches)
  useEffect(() => { const f = () => setV(estreita.matches); estreita.addEventListener('change', f); return () => estreita.removeEventListener('change', f) }, [])
  return v
}

/** Marca de lápis dermatográfico, como em cópia de contato. */
export function Marca({ situacao }: { situacao: Foto['situacao'] }) {
  if (situacao === 'pendente') return null
  return (
    <svg className={`marca-lapis marca-${situacao}`} viewBox="0 0 100 100" aria-hidden="true">
      {situacao === 'aprovada'
        ? <path d="M70 84c4 4 7 8 9 11 4-11 9-20 17-28" />
        : <><path d="M14 17C35 36 62 60 87 84" /><path d="M85 14C64 37 39 60 15 88" /></>}
    </svg>
  )
}

export function Mesa() {
  const fotos = useVivo<Foto[]>('/api/fotos')
  const catalogo = useVivo<Catalogo>('/api/catalogo')
  const { busca } = useRota()
  const [tipo, setTipo] = useState(0)
  const [q, setQ] = useState('')
  const [reprovando, setReprovando] = useState(false)
  const pequena = useEstreita()
  const ver = VISTAS.find((v) => v === busca.get('ver')) ?? 'todas'
  const fotoId = Number(busca.get('foto')) || null
  // Trocar de foto não deve encher o histórico do navegador.
  const ir = (v: Ver, id: number | null) => { setReprovando(false); location.replace(`#/?ver=${v}${id ? `&foto=${id}` : ''}`) }

  const base = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (fotos.dados ?? []).filter((f) => (!tipo || f.tipoId === tipo) && (!t || `${f.sku} ${f.produto}`.toLowerCase().includes(t)))
      .sort((a, b) => b.enviadaEm.localeCompare(a.enviadaEm) || b.id - a.id)
  }, [fotos.dados, tipo, q])
  const lista = base.filter(PASSA[ver])
  const escolhida = lista.find((f) => f.id === fotoId) ?? (pequena ? undefined : lista[0])
  const seguir = () => {
    const i = lista.findIndex((f) => f.id === escolhida?.id)
    ir(ver, pequena ? null : (lista[i + 1] ?? lista[i - 1])?.id ?? null)
  }

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      if (e.ctrlKey || e.metaKey || e.altKey || alvo.closest('input, select, textarea, dialog') || document.querySelector('dialog[open]') || !escolhida) return
      const i = lista.indexOf(escolhida)
      const quadros = [...document.querySelectorAll<HTMLElement>('.mesa .cromo')]
      const colunas = Math.max(1, quadros.filter((x) => x.offsetTop === quadros[0]!.offsetTop).length)
      const passo = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: colunas, ArrowUp: -colunas }[e.key]
      if (passo) {
        e.preventDefault()
        const j = i + passo
        if (lista[j]) { ir(ver, lista[j].id); quadros[j]?.focus({ preventScroll: true }); quadros[j]?.scrollIntoView({ block: 'nearest' }) }
      } else if (e.key.toLowerCase() === 'a' && !escolhida.arquivadaEm && escolhida.situacao !== 'aprovada' && !e.repeat) {
        void revisar(escolhida, true).then((ok) => { if (ok) seguir() })
      } else if (e.key.toLowerCase() === 'r' && !escolhida.arquivadaEm && escolhida.situacao !== 'reprovada') {
        e.preventDefault()
        setReprovando(true)
      }
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  })

  return (
    <>
      <header className="topo mesa-topo">
        <h1>Mesa de luz</h1>
        <div className="acoes">
          <input type="search" aria-label="Buscar" placeholder="SKU ou produto" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Tipo" value={tipo} onChange={(e) => setTipo(Number(e.target.value))}><option value={0}>Todos os tipos</option>{catalogo.dados?.tipos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
          <Botao tipo="primario" onClick={() => abrirEnvio({})}>Enviar fotos</Botao>
        </div>
      </header>
      <Abas atual={ver} aoTrocar={(v) => ir(v, null)} itens={VISTAS.map((id) => ({ id, rotulo: ROTULO[id], conta: base.filter(PASSA[id]).length }))} />
      <Estado {...fotos}>
        <div className="bancada">
          <div className="mesa">
            {lista.length ? <div className="vidro">{lista.map((f) => (
              <button type="button" key={f.id} className="cromo" aria-pressed={f.id === escolhida?.id} aria-label={`${f.produto}, ${f.tipo}, ${SITUACAO[f.situacao][0]}`} onClick={() => ir(ver, f.id)}>
                <span className="janela"><Imagem id={f.arquivoId} /><Marca situacao={f.situacao} /></span>
                <span className="etiqueta"><b>{f.sku}</b><span>{f.tipo}{f.versao > 1 ? ` v${f.versao}` : ''}</span></span>
                {f.situacao === 'pendente' && <i className={f.problemas.length ? 'ponto ponto-ruim' : 'ponto'} />}
              </button>))}</div> : <Vazio>Nenhuma foto</Vazio>}
          </div>
          {escolhida && !pequena && <aside className="cartao lateral"><Inspetor key={escolhida.id} foto={escolhida} reprovando={reprovando} setReprovando={setReprovando} aoDecidir={ver === 'todas' ? undefined : seguir} aoSumir={seguir} /></aside>}
        </div>
      </Estado>
      {escolhida && pequena && <InspetorDialogo key={escolhida.id} foto={escolhida} aoFechar={() => ir(ver, null)} />}
    </>
  )
}
