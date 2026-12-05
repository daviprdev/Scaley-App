/**
 * Lista responsiva: tabela densa e ordenável no desktop; cards com swipe (editar/excluir) no celular/tablet.
 * Ações de swipe também ficam acessíveis pelo botão "Ações" (teclado e quem não faz gesto).
 */
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useDesktop } from '@/hooks/useMedia';
import { Icone, type NomeIcone } from './Icone';
import { MenuAcoes } from './MenuAcoes';
import { Modal } from './Modal';

export interface Coluna<T> {
  chave: string;
  titulo: string;
  render: (t: T) => ReactNode;
  ordenar?: (t: T) => string | number;
  direita?: boolean;
  classe?: string;
}

export interface Acao<T> {
  rotulo: string;
  icone: NomeIcone;
  aoClicar: (t: T) => void;
  perigo?: boolean;
  oculta?: (t: T) => boolean;
}

interface Props<T> {
  rotulo: string;
  itens: readonly T[];
  chave: (t: T) => string;
  colunas: Coluna<T>[];
  cartao: (t: T) => ReactNode;
  acoes?: Acao<T>[];
  ordemInicial?: { chave: string; desc?: boolean };
  aoAbrir?: (t: T) => void;
}

export function Lista<T>({ rotulo, itens, chave, colunas, cartao, acoes = [], ordemInicial, aoAbrir }: Props<T>) {
  const desktop = useDesktop();
  const [ordem, setOrdem] = useState(ordemInicial ?? null);

  const ordenados = useMemo(() => {
    if (!ordem) return itens;
    const col = colunas.find((c) => c.chave === ordem.chave);
    if (!col?.ordenar) return itens;
    const f = col.ordenar;
    return [...itens].sort((a, b) => {
      const x = f(a);
      const y = f(b);
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR');
      return ordem.desc ? -r : r;
    });
  }, [itens, ordem, colunas]);

  if (desktop) {
    return (
      <div className="cartao min-w-0">
        <table className="w-full table-fixed border-collapse text-sm">
          <caption className="sr-only">{rotulo}</caption>
          <thead>
            <tr className="border-b border-borda text-left text-xs uppercase tracking-wide text-fraco">
              {colunas.map((c) => {
                const ativo = ordem?.chave === c.chave;
                return (
                  <th
                    key={c.chave}
                    scope="col"
                    className={`px-3 py-2 font-medium ${c.direita ? 'text-right' : ''} ${c.classe ?? ''}`}
                    aria-sort={ativo ? (ordem?.desc ? 'descending' : 'ascending') : c.ordenar ? 'none' : undefined}
                  >
                    {c.ordenar ? (
                      <button
                        type="button"
                        className={`inline-flex items-center gap-1 rounded uppercase hover:text-texto ${c.direita ? 'flex-row-reverse' : ''}`}
                        onClick={() => setOrdem({ chave: c.chave, desc: ativo ? !ordem?.desc : false })}
                      >
                        {c.titulo}
                        {ativo && <Icone nome={ordem?.desc ? 'setaBaixo' : 'setaCima'} tamanho={12} />}
                      </button>
                    ) : (
                      c.titulo
                    )}
                  </th>
                );
              })}
              {acoes.length > 0 && (
                <th scope="col" className={`${acoes.length > 2 ? 'w-[108px]' : acoes.length === 2 ? 'w-[108px]' : 'w-[64px]'} px-3 py-2 text-right font-medium`}>
                  <span className="sr-only">Ações</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {ordenados.map((t) => (
              <tr
                key={chave(t)}
                className={`border-b border-borda last:border-0 ${aoAbrir ? 'cursor-pointer hover:bg-surface2' : ''}`}
                onClick={aoAbrir ? () => aoAbrir(t) : undefined}
              >
                {colunas.map((c) => (
                  <td key={c.chave} className={`min-w-0 truncate px-3 py-2 align-middle ${c.direita ? 'text-right' : ''} ${c.classe ?? ''}`}>
                    {c.render(t)}
                  </td>
                ))}
                {acoes.length > 0 && (
                  <td className="px-1 py-1 text-right" onClick={(ev) => ev.stopPropagation()}>
                    <AcoesLinha acoes={acoes.filter((a) => !a.oculta?.(t))} item={t} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <ul className="flex min-w-0 flex-col gap-2" aria-label={rotulo}>
      {ordenados.map((t) => (
        <li key={chave(t)} className="min-w-0">
          <LinhaDeslizante acoes={acoes.filter((a) => !a.oculta?.(t))} item={t} aoAbrir={aoAbrir}>
            {cartao(t)}
          </LinhaDeslizante>
        </li>
      ))}
    </ul>
  );
}

/** Até 2 ações: ícones lado a lado com espaço. Mais que isso: a 1ª visível + menu com as demais (rotuladas). */
function AcoesLinha<T>({ acoes, item }: { acoes: Acao<T>[]; item: T }) {
  const visiveis = acoes.length <= 2 ? acoes : acoes.slice(0, 1);
  const resto = acoes.length <= 2 ? [] : acoes.slice(1);
  return (
    <div className="flex items-center justify-end gap-1">
      {visiveis.map((a) => (
        <button
          key={a.rotulo}
          type="button"
          className={`btn-fantasma px-2 ${a.perigo ? 'text-neg' : ''}`}
          onClick={() => a.aoClicar(item)}
          aria-label={a.rotulo}
          title={a.rotulo}
        >
          <Icone nome={a.icone} tamanho={18} />
        </button>
      ))}
      {resto.length > 0 && <MenuAcoes itens={resto.map((a) => ({ rotulo: a.rotulo, icone: a.icone, perigo: a.perigo, aoClicar: () => a.aoClicar(item) }))} />}
    </div>
  );
}

const LARGURA_ACAO = 72;

function LinhaDeslizante<T>({ acoes: todas, item, children, aoAbrir }: { acoes: Acao<T>[]; item: T; children: ReactNode; aoAbrir?: (t: T) => void }) {
  const [aberto, setAberto] = useState(false);
  const [menu, setMenu] = useState(false);
  // No máximo 3 botões cabem no deslize; o resto vai para "Mais".
  const excedentes = todas.length > 3 ? todas.slice(2) : [];
  const acoes: Acao<T>[] = excedentes.length ? [...todas.slice(0, 2), { rotulo: 'Mais', icone: 'mais', aoClicar: () => setMenu(true) }] : todas;
  const [dx, setDx] = useState(0);
  const inicio = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null);
  const total = acoes.length * LARGURA_ACAO;
  const deslocamento = aberto ? -total + dx : dx;

  return (
    <div className="cartao relative min-w-0 overflow-hidden">
      {acoes.length > 0 && (
        <div className="absolute inset-y-0 right-0 flex" aria-hidden={!aberto}>
          {acoes.map((a) => (
            <button
              key={a.rotulo}
              type="button"
              tabIndex={aberto ? 0 : -1}
              className={`flex h-full flex-col items-center justify-center gap-1 text-xs font-semibold ${a.perigo ? 'bg-[#b91c1c] text-white' : 'bg-surface2 text-texto'}`}
              style={{ width: LARGURA_ACAO }}
              onClick={() => {
                setAberto(false);
                a.aoClicar(item);
              }}
            >
              <Icone nome={a.icone} tamanho={18} />
              {a.rotulo}
            </button>
          ))}
        </div>
      )}
      <div
        className="relative flex min-w-0 items-stretch bg-surface transition-transform"
        style={{ transform: `translateX(${Math.min(0, Math.max(-total, deslocamento))}px)`, touchAction: 'pan-y' }}
        onPointerDown={(ev) => {
          if (acoes.length === 0 || ev.pointerType === 'mouse') return;
          inicio.current = { x: ev.clientX, y: ev.clientY, horizontal: null };
        }}
        onPointerMove={(ev) => {
          const i = inicio.current;
          if (!i) return;
          const mx = ev.clientX - i.x;
          const my = ev.clientY - i.y;
          if (i.horizontal === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) i.horizontal = Math.abs(mx) > Math.abs(my);
          if (i.horizontal) setDx(mx);
        }}
        onPointerUp={() => {
          const i = inicio.current;
          inicio.current = null;
          if (i?.horizontal) {
            const final = (aberto ? -total : 0) + dx;
            setAberto(final < -total / 2);
          }
          setDx(0);
        }}
        onPointerCancel={() => {
          inicio.current = null;
          setDx(0);
        }}
      >
        <div
          className={`min-w-0 flex-1 p-3 ${aoAbrir ? 'cursor-pointer' : ''}`}
          onClick={() => {
            if (aberto) setAberto(false);
            else aoAbrir?.(item);
          }}
          role={aoAbrir ? 'button' : undefined}
          tabIndex={aoAbrir ? 0 : undefined}
          onKeyDown={aoAbrir ? (ev) => (ev.key === 'Enter' || ev.key === ' ') && (ev.preventDefault(), aoAbrir(item)) : undefined}
        >
          {children}
        </div>
        {acoes.length > 0 && (
          <button
            type="button"
            className="min-h-toque min-w-toque shrink-0 text-fraco"
            aria-expanded={aberto}
            aria-label={aberto ? 'Esconder ações' : 'Mostrar ações (editar, excluir)'}
            onClick={() => setAberto((x) => !x)}
          >
            <Icone nome={aberto ? 'fechar' : 'mais'} className="mx-auto" />
          </button>
        )}
      </div>
      {menu && (
        <Modal aberto aoFechar={() => setMenu(false)} titulo="Ações">
          <ul className="flex flex-col gap-1">
            {excedentes.map((a) => (
              <li key={a.rotulo}>
                <button
                  type="button"
                  className={`flex min-h-[48px] w-full items-center gap-3 rounded-raio px-3 text-left hover:bg-surface2 ${a.perigo ? 'text-neg' : ''}`}
                  onClick={() => {
                    setMenu(false);
                    a.aoClicar(item);
                  }}
                >
                  <Icone nome={a.icone} /> {a.rotulo}
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}
