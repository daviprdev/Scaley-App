import { Modal } from './Modal';
import { useConfirmacao } from './confirmacao';

export function ConfirmacaoGlobal() {
  const pedido = useConfirmacao((s) => s.pedido);
  const responder = (ok: boolean) => {
    pedido?.resolver(ok);
    useConfirmacao.setState({ pedido: null });
  };
  return (
    <Modal
      aberto={pedido !== null}
      aoFechar={() => responder(false)}
      titulo={pedido?.titulo ?? ''}
      rodape={
        <>
          <button type="button" className="btn-secundario" onClick={() => responder(false)}>
            Cancelar
          </button>
          <button type="button" className={pedido?.perigo ? 'btn-perigo' : 'btn-primario'} onClick={() => responder(true)} autoFocus>
            {pedido?.confirmar ?? 'Confirmar'}
          </button>
        </>
      }
    >
      <p className="text-sm">{pedido?.texto}</p>
    </Modal>
  );
}
