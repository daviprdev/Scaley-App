import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DiaCalculado } from '@/lib/calc/operacao';
import { dataCurta, eixo, moeda } from '@/lib/format';

/** Receita vs custo acumulados. Linhas diferem por cor E traço (custo tracejado). */
export function GraficoAcumulado({ serie, titulo = 'Receita vs custo acumulados' }: { serie: readonly DiaCalculado[]; titulo?: string }) {
  const ultimo = serie[serie.length - 1];
  return (
    <figure className="cartao min-w-0 p-3">
      <figcaption className="mb-2 text-sm font-semibold">{titulo}</figcaption>
      {ultimo && (
        <p className="sr-only">
          Até {ultimo.data}: receita acumulada {moeda(ultimo.receitaAcum)}, custo acumulado {moeda(ultimo.custoAcum)}.
        </p>
      )}
      <div className="h-60 w-full min-w-0" aria-hidden>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart data={serie as DiaCalculado[]} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--borda)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="data" tickFormatter={dataCurta} tick={{ fill: 'var(--texto-fraco)', fontSize: 11 }} stroke="var(--borda)" minTickGap={16} />
            <YAxis
              width={56}
              tick={{ fill: 'var(--texto-fraco)', fontSize: 11 }}
              stroke="var(--borda)"
              tickFormatter={eixo}
            />
            <Tooltip
              contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--borda)', borderRadius: 12, color: 'var(--texto)' }}
              labelFormatter={(l: string) => dataCurta(l)}
              formatter={(v: number, n: string) => [moeda(v), n]}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="monotone" dataKey="receitaAcum" name="Receita acumulada" stroke="var(--positivo)" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="custoAcum" name="Custo acumulado" stroke="var(--negativo)" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
