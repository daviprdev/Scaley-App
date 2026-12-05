import { Link } from 'react-router-dom';
import { Pagina } from '@/components/ui/Pagina';
import { Vazio } from '@/components/ui/Vazio';

export default function NaoEncontrado() {
  return (
    <Pagina titulo="Página não encontrada">
      <Vazio titulo="Esse endereço não existe" acao={<Link to="/" className="btn-primario">Ir para o início</Link>} />
    </Pagina>
  );
}
