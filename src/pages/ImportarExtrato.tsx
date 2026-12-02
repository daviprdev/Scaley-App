/**
 * Importar extrato (OFX ou CSV) direto no aparelho: nada é enviado para fora.
 * Cada linha vira ganho/gasto na conta escolhida (ou compra no cartão), sem duplicar o que já foi importado.
 */
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { OrigemTransacao } from '@/types/domain';
import { importarExtrato } from '@/domain/extrato';
import { aplicarMapeamento, chaveImportacao, decodificarArquivo, lerCSV, lerOFX, sugerirMapeamento, type LinhaExtrato, type Mapeamento, type TabelaCSV } from '@/lib/extrato';
import { data, moeda } from '@/lib/format';
import { useApp, useEstado } from '@/store/app';
import { toast } from '@/store/toasts';
import { Pagina, Secao } from '@/components/ui/Pagina';
import { Opcoes, Selecao } from '@/components/ui/Campo';
import { Valor } from '@/components/ui/Valor';
import { Selo } from '@/components/ui/Selo';
import { Icone } from '@/components/ui/Icone';

interface Lida {
  nome: string;
  tipo: 'ofx' | 'csv';
  ofx?: ReturnType<typeof lerOFX>;
  csv?: TabelaCSV;
}

export default function ImportarExtrato() {
  const e = useEstado();
  const navegar = useNavigate();
  const arquivo = useRef<HTMLInputElement>(null);
  const destinos = [
    ...e.contas.filter((c) => c.ativa).map((c) => ({ chave: `banco:${c.id}`, rotulo: `🏦 ${c.nome} (${c.moeda})` })),
    ...e.cartoes.filter((c) => c.ativo).map((c) => ({ chave: `cartao:${c.id}`, rotulo: `💳 ${c.nome} (fatura)` })),
  ];
  const [destino, setDestino] = useState(destinos[0]?.chave ?? '');
  const [tipoDest, idDest] = destino.split(':') as [OrigemTransacao, string];
  const [lida, setLida] = useState<Lida | null>(null);
  const [mapa, setMapa] = useState<Mapeamento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [desmarcadas, setDesmarcadas] = useState<Set<number>>(new Set());
  const [cats, setCats] = useState<Record<number, string>>({});
  const [manterSaldo, setManterSaldo] = useState<'manter' | 'somar'>('manter');
  const [ocupado, setOcupado] = useState(false);

  async function ler(f: File) {
    setErro(null);
    setLida(null);
    setDesmarcadas(new Set());
    setCats({});
    if (f.size > 10 * 1024 * 1024) return setErro('Arquivo grande demais (máx. 10 MB).');
    try {
      const texto = decodificarArquivo(await f.arrayBuffer());
      if (/<OFX>/i.test(texto)) {
        const ofx = lerOFX(texto);
        if (!ofx.linhas.length) return setErro('Nenhuma transação encontrada no OFX.');
        setLida({ nome: f.name, tipo: 'ofx', ofx });
      } else {
        const csv = lerCSV(texto);
        setLida({ nome: f.name, tipo: 'csv', csv });
        setMapa(sugerirMapeamento(csv.cabecalho));
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível ler o arquivo.');
    }
  }

  const resultado = useMemo((): { linhas: LinhaExtrato[]; ignoradas: number } => {
    if (!lida) return { linhas: [], ignoradas: 0 };
    if (lida.tipo === 'ofx') return { linhas: lida.ofx!.linhas, ignoradas: 0 };
    return mapa ? aplicarMapeamento(lida.csv!.linhas, mapa) : { linhas: [], ignoradas: 0 };
  }, [lida, mapa]);

  const existentes = useMemo(() => new Set(e.transacoes.map((t) => t.importId).filter(Boolean)), [e.transacoes]);
  const linhas = resultado.linhas.map((l, i) => {
    const duplicada = existentes.has(chaveImportacao(idDest, l));
    const credCartao = tipoDest === 'cartao' && l.valor > 0;
    return { l, i, duplicada, credCartao, marcada: !duplicada && !credCartao && !desmarcadas.has(i) };
  });
  const marcadas = linhas.filter((x) => x.marcada);
  const contaDest = tipoDest === 'banco' ? e.contas.find((c) => c.id === idDest) : undefined;
  const categorias = e.categorias.filter((c) => !c.arquivada).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  function alternar(i: number) {
    setDesmarcadas((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  }

  function categoriaEmLote(sinal: 'gasto' | 'ganho', id: string) {
    setCats((c) => {
      const n = { ...c };
      for (const x of linhas) if ((sinal === 'gasto') === x.l.valor < 0) n[x.i] = id;
      return n;
    });
  }

  function importar() {
    setOcupado(true);
    const app = useApp.getState();
    let res: { importadas: number; duplicadas: number; ignoradas: number } | null = null;
    const r = app.aplicar((est, ctx) => {
      const x = importarExtrato(est, { destino: { tipo: tipoDest, id: idDest }, linhas: marcadas.map((m) => ({ linha: m.l, categoriaId: cats[m.i] || undefined })), manterSaldo: manterSaldo === 'manter' }, ctx);
      res = x;
      return x.estado;
    });
    setOcupado(false);
    if (!r.ok) return setErro(r.erro);
    const x = res as unknown as { importadas: number; duplicadas: number };
    toast(`${x.importadas} lançamento(s) importado(s)${x.duplicadas ? `, ${x.duplicadas} já existiam` : ''}.`);
    navegar(tipoDest === 'banco' ? '/bancos' : '/cartoes');
  }

  const col = (rotulo: string, k: keyof Mapeamento, opcional = false) =>
    lida?.csv && mapa ? (
      <Selecao rotulo={rotulo} value={String(mapa[k])} onChange={(ev) => setMapa({ ...mapa, [k]: Number(ev.target.value) })}>
        {opcional && <option value="-1">— não usar —</option>}
        {lida.csv.cabecalho.map((h, i) => <option key={i} value={i}>{h || `Coluna ${i + 1}`}</option>)}
      </Selecao>
    ) : null;

  return (
    <Pagina titulo="Importar extrato" subtitulo="OFX ou CSV do seu banco. O arquivo é lido só neste aparelho.">
      {destinos.length === 0 ? (
        <p className="cartao p-4 text-sm">Cadastre um banco ou cartão antes de importar.</p>
      ) : (
        <div className="cartao flex flex-col gap-4 p-4">
          <Selecao rotulo="Importar para" value={destino} onChange={(ev) => setDestino(ev.target.value)}>
            {destinos.map((d) => <option key={d.chave} value={d.chave}>{d.rotulo}</option>)}
          </Selecao>
          <div>
            <label htmlFor="arq-extrato" className="rotulo">Arquivo do extrato (.ofx ou .csv)</label>
            <input id="arq-extrato" ref={arquivo} type="file" accept=".ofx,.qfx,.csv,.txt,text/csv,application/x-ofx" className="campo py-2 text-sm" onChange={(ev) => ev.target.files?.[0] && void ler(ev.target.files[0])} />
            <p className="mt-1 text-xs text-fraco">No app do banco, procure "Exportar extrato" em OFX (preferível) ou CSV.</p>
          </div>
          {erro && <p className="text-sm font-medium text-neg" role="alert">{erro}</p>}
        </div>
      )}

      {lida?.tipo === 'csv' && mapa && (
        <Secao titulo="Colunas do CSV">
          <div className="cartao grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {col('Data', 'data')}
            {col('Descrição', 'descricao', true)}
            {col('Valor (com sinal)', 'valor', true)}
            {mapa.valor < 0 && col('Entradas', 'entrada', true)}
            {mapa.valor < 0 && col('Saídas', 'saida', true)}
            {col('Identificador (evita duplicar)', 'id', true)}
            <label className="flex min-h-toque items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" className="h-5 w-5" checked={mapa.inverterSinal} onChange={(ev) => setMapa({ ...mapa, inverterSinal: ev.target.checked })} />
              Inverter sinal (fatura de cartão em que compras vêm positivas)
            </label>
          </div>
          {resultado.ignoradas > 0 && <p className="mt-2 text-xs text-fraco">{resultado.ignoradas} linha(s) sem data ou valor válidos foram ignoradas.</p>}
        </Secao>
      )}

      {lida && linhas.length > 0 && (
        <Secao titulo={`Prévia · ${lida.nome}`}>
          <div className="cartao mb-3 flex flex-col gap-3 p-4 text-sm">
            <p>
              <strong>{marcadas.length}</strong> de {linhas.length} linha(s) marcadas
              {linhas.some((x) => x.duplicada) && <> · {linhas.filter((x) => x.duplicada).length} já importada(s)</>}
              {linhas.some((x) => x.credCartao) && <> · {linhas.filter((x) => x.credCartao).length} crédito(s) de fatura ignorado(s)</>}
            </p>
            {lida.ofx?.saldo && contaDest && (
              <p className="text-fraco">Saldo informado no extrato: <span className="num text-texto">{moeda(lida.ofx.saldo.valor, contaDest.moeda)}</span>{lida.ofx.saldo.data && ` em ${data(lida.ofx.saldo.data)}`} · saldo atual no app: <Valor v={contaDest.saldoAtual} m={contaDest.moeda} /></p>
            )}
            {contaDest && (
              <Opcoes
                rotulo="O saldo atual da conta já inclui esses lançamentos?"
                valor={manterSaldo}
                aoMudar={setManterSaldo}
                opcoes={[{ valor: 'manter', rotulo: 'Sim, manter o saldo atual' }, { valor: 'somar', rotulo: 'Não, somar ao saldo' }]}
              />
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Selecao rotulo="Categoria para todos os gastos" value="" onChange={(ev) => categoriaEmLote('gasto', ev.target.value)}>
                <option value="">Escolher…</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.icone} {c.nome}</option>)}
              </Selecao>
              <Selecao rotulo="Categoria para todos os ganhos" value="" onChange={(ev) => categoriaEmLote('ganho', ev.target.value)}>
                <option value="">Escolher…</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.icone} {c.nome}</option>)}
              </Selecao>
            </div>
          </div>
          <ul className="cartao divide-y divide-borda">
            {linhas.map(({ l, i, duplicada, credCartao, marcada }) => (
              <li key={i} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <input type="checkbox" className="h-5 w-5 shrink-0" checked={marcada} disabled={duplicada || credCartao} onChange={() => alternar(i)} aria-label={`Importar ${l.descricao} de ${data(l.data)}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{l.descricao}</span>
                  <span className="text-xs text-fraco"><span className="num">{data(l.data)}</span>{duplicada && <> · <Selo>já importada</Selo></>}{credCartao && <> · <Selo>crédito ignorado</Selo></>}</span>
                </span>
                <select aria-label={`Categoria de ${l.descricao}`} className="campo w-full sm:w-48" value={cats[i] ?? ''} onChange={(ev) => setCats((c) => ({ ...c, [i]: ev.target.value }))} disabled={!marcada}>
                  <option value="">Sem categoria</option>
                  {categorias.map((c) => <option key={c.id} value={c.id}>{c.icone} {c.nome}</option>)}
                </select>
                <Valor v={l.valor} m={contaDest?.moeda ?? 'BRL'} modo="sinal" className="w-full text-right sm:w-auto" />
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn-primario" disabled={!marcadas.length || ocupado} onClick={importar}>
              <Icone nome="ok" tamanho={18} /> Importar {marcadas.length} lançamento(s)
            </button>
            <button type="button" className="btn-secundario" onClick={() => { setLida(null); if (arquivo.current) arquivo.current.value = ''; }}>Cancelar</button>
          </div>
        </Secao>
      )}
    </Pagina>
  );
}
