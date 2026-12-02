/** Download local de arquivos gerados no próprio aparelho. */
export function baixarArquivo(nome: string, conteudo: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([conteudo], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function lerArquivoTexto(f: File): Promise<string> {
  return f.text();
}
