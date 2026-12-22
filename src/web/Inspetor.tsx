import { useRef, useState } from 'react'
import { Imagem, Lupa } from './Imagem.tsx'
import { SITUACAO, eu, gravar, mudou, peso, useVivo, type Catalogo, type Foto, type Versao } from './dados.ts'
import { api } from './kit/api.ts'
import { dataHora } from './kit/formato.ts'
import { Botao, Dialogo, Selo, tentar } from './kit/ui.tsx'
import { ACEITA, prepararArquivo } from './preparo.ts'

const MOTIVOS = ['Fundo', 'Foco', 'Corte', 'Cor', 'Produto errado']
export const revisar = (f: Foto, aprovar: boolean, motivo?: string) =>
  gravar(`/api/fotos/${f.id}/revisao`, 'POST', { versaoId: f.versaoId, aprovar, motivo, por: eu() }, aprovar ? 'Aprovada' : 'Reprovada')

export function Inspetor(p: { foto: Foto; reprovando: boolean; setReprovando: (v: boolean) => void; aoDecidir?: () => void; aoSumir?: () => void }) {
  const f = p.foto
  const catalogo = useVivo<Catalogo>('/api/catalogo')
  const versoes = useVivo<Versao[]>(`/api/fotos/${f.id}/versoes`)
  const [motivo, setMotivo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)
  const [rotulo, tom] = SITUACAO[f.situacao]
  const fazer = async (fn: () => Promise<boolean>, depois?: () => void) => { setOcupado(true); const ok = await fn(); setOcupado(false); if (ok) depois?.() }
  const decidir = (aprovar: boolean) => fazer(() => revisar(f, aprovar, motivo), () => { p.setReprovando(false); setMotivo(''); p.aoDecidir?.() })
  const novaVersao = (a: File) => fazer(() => tentar(async () => { await api(`/api/fotos/${f.id}/versoes`, 'POST', (await prepararArquivo(a)).corpo); mudou() }, 'Versão enviada'))

  return (
    <div className="inspetor">
      <Lupa id={f.arquivoId} alt={`${f.produto}, ${f.tipo}`} largura={f.largura} altura={f.altura} />
      <div className="inspetor-nome"><div><a href={`#/produtos/${f.produtoId}`}>{f.produto}</a><small>{f.sku}</small></div><Selo tom={f.arquivadaEm ? 'neutro' : tom}>{f.arquivadaEm ? 'Arquivada' : rotulo}</Selo></div>
      {f.motivo && <p className="motivo">{f.motivo}</p>}
      {f.problemas.length > 0 && <ul className="problemas">{f.problemas.map((x) => <li key={x}>{x}</li>)}</ul>}
      {f.arquivadaEm ? (
        <div className="linha-flex">
          <Botao tipo="primario" disabled={ocupado} onClick={() => fazer(() => gravar(`/api/fotos/${f.id}/restaurar`, 'POST', undefined, 'Restaurada'), p.aoDecidir)}>Restaurar</Botao>
          <Botao tipo="perigo" disabled={ocupado} onClick={() => { if (confirm('Excluir a foto e todas as versões?')) void fazer(() => gravar(`/api/fotos/${f.id}`, 'DELETE', undefined, 'Excluída'), p.aoSumir ?? p.aoDecidir) }}>Excluir</Botao>
        </div>
      ) : p.reprovando ? (
        <form className="reprovar" onSubmit={(e) => { e.preventDefault(); void decidir(false) }}>
          <div className="linha-flex">{MOTIVOS.map((m) => <Botao key={m} pequeno aria-pressed={motivo === m} onClick={() => setMotivo(m)}>{m}</Botao>)}</div>
          <input autoFocus aria-label="Motivo" placeholder="Motivo" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); p.setReprovando(false) } }} />
          <div className="linha-flex"><Botao type="submit" tipo="primario" disabled={!motivo.trim() || ocupado}>Reprovar</Botao><Botao tipo="fantasma" onClick={() => p.setReprovando(false)}>Cancelar</Botao></div>
        </form>
      ) : (
        <div className="decisao">
          {f.situacao !== 'aprovada' && <Botao tipo="primario" disabled={ocupado || f.problemas.length > 0} onClick={() => decidir(true)}>Aprovar <kbd>A</kbd></Botao>}
          {f.situacao !== 'reprovada' && <Botao tipo="perigo" disabled={ocupado} onClick={() => p.setReprovando(true)}>Reprovar <kbd>R</kbd></Botao>}
        </div>
      )}
      <dl className="ficha">
        <dt>Tipo</dt><dd><select aria-label="Tipo" value={f.tipoId} disabled={!!f.arquivadaEm || ocupado} onChange={(e) => fazer(() => gravar(`/api/fotos/${f.id}`, 'PATCH', { tipoId: Number(e.target.value) }, 'Tipo trocado'))}>{(catalogo.dados?.tipos ?? [{ id: f.tipoId, nome: f.tipo }]).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></dd>
        <dt>Tamanho</dt><dd>{f.largura} × {f.altura}, {peso(f.bytes)}</dd>
        <dt>Borda branca</dt><dd>{f.borda}%</dd>
      </dl>
      <div className="versoes">
        <header><h3>Versões</h3>{!f.arquivadaEm && <Botao pequeno disabled={ocupado} onClick={() => arquivo.current!.click()}>Nova versão</Botao>}</header>
        <input ref={arquivo} type="file" accept={ACEITA} hidden onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ''; if (a) void novaVersao(a) }} />
        <ol>{(versoes.dados ?? []).map((v) => (
          <li key={v.id}>
            <Imagem id={v.arquivoId} />
            <div><b>v{v.numero}</b> <span className={`tom-${SITUACAO[v.situacao][1]}`}>{SITUACAO[v.situacao][0]}</span>{f.vigente?.versao === v.numero && <Selo tom="destaque">Em uso</Selo>}
              <small>{v.motivo ? `${v.motivo}. ` : ''}{v.revisadaPor ?? v.enviadaPor}, {dataHora(v.revisadaEm ?? v.enviadaEm)}</small></div>
            {!f.arquivadaEm && v.arquivoId !== f.arquivoId && <Botao pequeno disabled={ocupado} onClick={() => fazer(() => gravar(`/api/fotos/${f.id}/voltar`, 'POST', { versaoId: v.id, por: eu() }, `v${v.numero} voltou como versão nova`))}>Voltar</Botao>}
          </li>))}</ol>
      </div>
      {!f.arquivadaEm && <Botao tipo="fantasma" pequeno className="arquivar" disabled={ocupado} onClick={() => fazer(() => gravar(`/api/fotos/${f.id}/arquivar`, 'POST', undefined, 'Arquivada'), p.aoSumir ?? p.aoDecidir)}>Arquivar</Botao>}
    </div>
  )
}

export function InspetorDialogo(p: { foto: Foto; aoFechar: () => void }) {
  const [reprovando, setReprovando] = useState(false)
  return <Dialogo titulo={p.foto.tipo} aoFechar={p.aoFechar}><Inspetor foto={p.foto} reprovando={reprovando} setReprovando={setReprovando} aoSumir={p.aoFechar} /></Dialogo>
}
