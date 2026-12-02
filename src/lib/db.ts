/**
 * IndexedDB via Dexie. A tabela `vault` guarda um único documento cifrado.
 * A tabela `meta` guarda só o contador de tentativas de PIN (nenhum dado financeiro).
 */
import Dexie, { type Table } from 'dexie';

export interface ChaveEmbrulhada {
  iv: string;
  ciphertext: string;
}

export interface RegistroVault {
  id: 'principal';
  /** Salt da derivação do PIN. */
  salt: string;
  /** IV + ciphertext do estado (JSON cifrado com a chave de dados). */
  iv: string;
  ciphertext: string;
  versao: number;
  atualizadoEm: string;
  /** Chave de dados cifrada pela chave derivada do PIN. */
  chavePin: ChaveEmbrulhada;
  /** Chave de dados cifrada pela chave derivada do código de recuperação. */
  recuperacao: ChaveEmbrulhada & { salt: string };
  iteracoes: number;
}

export interface RegistroTentativas {
  id: 'tentativas';
  falhas: number;
  bloqueadoAte: number;
}

class BancoLocal extends Dexie {
  vault!: Table<RegistroVault, string>;
  meta!: Table<RegistroTentativas, string>;

  constructor() {
    super('painel-financeiro');
    this.version(1).stores({ vault: 'id', meta: 'id' });
  }
}

export const db = new BancoLocal();
