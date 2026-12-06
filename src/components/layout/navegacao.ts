import type { NomeIcone } from '@/components/ui/Icone';

export interface ItemNav {
  para: string;
  rotulo: string;
  icone: NomeIcone;
}

export const NAV_PRINCIPAL: ItemNav[] = [
  { para: '/', rotulo: 'Início', icone: 'inicio' },
  { para: '/lancamentos', rotulo: 'Lançamentos', icone: 'lista' },
  { para: '/bancos', rotulo: 'Bancos', icone: 'banco' },
  { para: '/cartoes', rotulo: 'Cartões', icone: 'cartao' },
  { para: '/importar', rotulo: 'Importar extrato', icone: 'backup' },
  { para: '/operacoes', rotulo: 'Operações', icone: 'operacao' },
  { para: '/insumos', rotulo: 'Insumos', icone: 'insumo' },
  { para: '/assinaturas', rotulo: 'Assinaturas', icone: 'recorrente' },
  { para: '/gateways', rotulo: 'Gateways', icone: 'cartao' },
  { para: '/categorias', rotulo: 'Categorias', icone: 'categoria' },
  { para: '/calculadora', rotulo: 'Calculadora de ROI', icone: 'simulador' },
  { para: '/relatorios', rotulo: 'Relatórios', icone: 'relatorio' },
];

export const NAV_SECUNDARIA: ItemNav[] = [
  { para: '/backup', rotulo: 'Backup', icone: 'backup' },
  { para: '/configuracoes', rotulo: 'Configurações', icone: 'config' },
  { para: '/perfil', rotulo: 'Perfil', icone: 'perfil' },
];

/** Bottom nav do celular/tablet: 5 itens. */
export const NAV_INFERIOR: ItemNav[] = [
  { para: '/', rotulo: 'Início', icone: 'inicio' },
  { para: '/bancos', rotulo: 'Bancos', icone: 'banco' },
  { para: '/operacoes', rotulo: 'Operações', icone: 'operacao' },
  { para: '/calculadora', rotulo: 'ROI', icone: 'simulador' },
  { para: '/mais', rotulo: 'Mais', icone: 'mais' },
];
