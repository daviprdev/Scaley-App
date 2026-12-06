import { lazy, Suspense, useEffect } from 'react';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { existeCofre } from '@/lib/crypto/vault';
import { useApp } from '@/store/app';
import { useBloqueioAutomatico } from '@/hooks/useBloqueioAutomatico';
import { useSessaoUnica } from '@/hooks/useSessaoUnica';
import { pedirArmazenamentoPersistente } from '@/lib/armazenamento';
import { Shell } from '@/components/layout/Shell';
import { Toasts } from '@/components/ui/Toasts';
import { ConfirmacaoGlobal } from '@/components/ui/Confirmar';
import { TelaCriar, TelaDesbloquear, TelaErroCofre } from '@/pages/Desbloqueio';
import { Inicio } from '@/pages/Inicio';

const Lancamentos = lazy(() => import('@/pages/Lancamentos'));
const Bancos = lazy(() => import('@/pages/Bancos'));
const Cartoes = lazy(() => import('@/pages/Cartoes'));
const Fatura = lazy(() => import('@/pages/Fatura'));
const Categorias = lazy(() => import('@/pages/Categorias'));
const Assinaturas = lazy(() => import('@/pages/Assinaturas'));
const Gateways = lazy(() => import('@/pages/Gateways'));
const Operacoes = lazy(() => import('@/pages/Operacoes'));
const OperacaoDetalhe = lazy(() => import('@/pages/OperacaoDetalhe'));
const Insumos = lazy(() => import('@/pages/Insumos'));
const Simulador = lazy(() => import('@/pages/Simulador'));
const ImportarExtrato = lazy(() => import('@/pages/ImportarExtrato'));
const Relatorios = lazy(() => import('@/pages/Relatorios'));
const Configuracoes = lazy(() => import('@/pages/Configuracoes'));
const Perfil = lazy(() => import('@/pages/Perfil'));
const Backup = lazy(() => import('@/pages/Backup'));
const Mais = lazy(() => import('@/pages/Mais'));
const NaoEncontrado = lazy(() => import('@/pages/NaoEncontrado'));

const carregando = <p className="p-6 text-sm text-fraco" role="status">Carregando…</p>;
const s = (el: React.ReactNode) => <Suspense fallback={carregando}>{el}</Suspense>;

const router = createBrowserRouter([
  {
    path: '/',
    element: <Shell />,
    children: [
      { index: true, element: <Inicio /> },
      { path: 'lancamentos', element: s(<Lancamentos />) },
      { path: 'bancos', element: s(<Bancos />) },
      { path: 'cartoes', element: s(<Cartoes />) },
      { path: 'faturas/:id', element: s(<Fatura />) },
      { path: 'categorias', element: s(<Categorias />) },
      { path: 'assinaturas', element: s(<Assinaturas />) },
      { path: 'gateways', element: s(<Gateways />) },
      { path: 'operacoes', element: s(<Operacoes />) },
      { path: 'operacoes/:id', element: s(<OperacaoDetalhe />) },
      { path: 'insumos', element: s(<Insumos />) },
      { path: 'calculadora', element: s(<Simulador />) },
      { path: 'simulador', element: <Navigate to="/calculadora" replace /> },
      { path: 'importar', element: s(<ImportarExtrato />) },
      { path: 'relatorios', element: s(<Relatorios />) },
      { path: 'configuracoes', element: s(<Configuracoes />) },
      { path: 'perfil', element: s(<Perfil />) },
      { path: 'backup', element: s(<Backup />) },
      { path: 'mais', element: s(<Mais />) },
      { path: '*', element: s(<NaoEncontrado />) },
    ],
  },
]);

/** Tema e acento do escopo aplicados no <html>. */
function useTema() {
  const tema = useApp((st) => st.estado?.config.tema ?? 'escuro');
  // Pessoal e operação unificados: um único acento de cor.
  const escopo = 'operacional';
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.tema = tema;
    html.dataset.escopo = escopo;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema === 'claro' ? '#f5f6f8' : '#0b0d10');
  }, [tema, escopo]);
}

export function App() {
  const fase = useApp((st) => st.fase);
  const erro = useApp((st) => st.erroFatal);
  useTema();
  useBloqueioAutomatico();
  useSessaoUnica();

  // Ao abrir o cofre, pede ao navegador para nunca apagar os dados sozinho.
  useEffect(() => {
    if (fase === 'aberto') void pedirArmazenamentoPersistente();
  }, [fase]);

  useEffect(() => {
    existeCofre()
      .then((existe) => useApp.getState().definirFase(existe ? 'bloqueado' : 'novo'))
      .catch((e: unknown) => useApp.getState().definirFase('erro', `Armazenamento local indisponível: ${String(e)}`));
  }, []);

  return (
    <>
      {fase === 'iniciando' && carregando}
      {fase === 'novo' && <TelaCriar />}
      {fase === 'bloqueado' && <TelaDesbloquear />}
      {fase === 'erro' && <TelaErroCofre mensagem={erro ?? 'Erro desconhecido.'} />}
      {fase === 'aberto' && <RouterProvider router={router} />}
      <Toasts />
      <ConfirmacaoGlobal />
    </>
  );
}
