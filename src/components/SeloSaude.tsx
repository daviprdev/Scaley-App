import type { Alerta } from '@/lib/calc/operacao';
import type { StatusOperacao } from '@/types/domain';
import { ROTULO_STATUS } from '@/lib/rotulos';
import { Selo } from './ui/Selo';

export function SelosSaude({ alertas, vazio }: { alertas: readonly Alerta[]; vazio?: boolean }) {
  if (vazio) return <Selo>Sem dias lançados</Selo>;
  if (!alertas.length) return <Selo icone="ok">Sem alertas</Selo>;
  return (
    <span className="flex flex-wrap gap-1">
      {alertas.map((a) => (
        <Selo key={a.codigo} tom="alerta" icone="alerta" titulo={a.descricao}>
          {a.rotulo}
        </Selo>
      ))}
    </span>
  );
}

export function SeloStatus({ status }: { status: StatusOperacao }) {
  return <Selo tom={status === 'ativa' ? 'escopo' : 'neutro'}>{ROTULO_STATUS[status]}</Selo>;
}

