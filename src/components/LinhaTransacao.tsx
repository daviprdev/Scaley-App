import type { Cartao, Categoria, ContaBancaria, Transacao } from '@/types/domain';
import { dataCurta } from '@/lib/format';
import { ROTULO_TIPO } from '@/lib/rotulos';
import { rotuloOrigem, valorAssinado } from '@/store/visoes';
import { Valor } from './ui/Valor';
import { Selo } from './ui/Selo';


export function LinhaTransacao({
  t,
  contas,
  cartoes,
  categorias,
  compacta = true,
}: {
  t: Transacao;
  contas: ReadonlyMap<string, ContaBancaria>;
  cartoes: ReadonlyMap<string, Cartao>;
  categorias: ReadonlyMap<string, Categoria>;
  compacta?: boolean;
}) {
  const cat = t.categoriaId ? categorias.get(t.categoriaId) : undefined;
  return (
    <div className={`flex min-w-0 items-center justify-between gap-3 text-sm ${compacta ? 'p-3' : ''}`}>
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface2" aria-hidden>
          {cat?.icone ?? (t.tipo === 'transferencia' ? '⇄' : t.tipo === 'ajuste' ? '±' : '•')}
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium">{t.descricao || cat?.nome || ROTULO_TIPO[t.tipo]}</p>
          <p className="truncate text-xs text-fraco">
            <span className="num">{dataCurta(t.data)}</span> · {rotuloOrigem(t, contas, cartoes)}
            {cat && t.descricao ? ` · ${cat.nome}` : ''}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        <Valor v={valorAssinado(t)} m={t.moeda} modo={t.tipo === 'transferencia' ? 'neutro' : 'sinal'} />
        {t.tipo !== 'despesa' && t.tipo !== 'receita' && <Selo>{ROTULO_TIPO[t.tipo]}</Selo>}
      </div>
    </div>
  );
}

