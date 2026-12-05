/** CSV para Excel/LibreOffice pt-BR: separador ';', BOM UTF-8, aspas quando necessário. */
export function gerarCSV(linhas: readonly (readonly (string | number | null | undefined)[])[]): string {
  const cel = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return '';
    let s = typeof v === 'number' ? String(v).replace('.', ',') : v;
    // Neutraliza injeção de fórmula ao abrir em planilha.
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + linhas.map((l) => l.map(cel).join(';')).join('\r\n');
}
