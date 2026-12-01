export function imprimirDocumento(html: string, nombre: string): void {
  const ventana = window.open('', '_blank', 'width=380,height=650');
  if (!ventana) {
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `${nombre.replace(/[^a-zA-Z0-9_-]/g, '_')}.html`;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    alert('El navegador bloqueó la ventana de impresión. Se descargó el comprobante: ábrelo y pulsa Ctrl + P para imprimir.');
    return;
  }
  ventana.opener = null;
  ventana.document.write(html);
  ventana.document.close();
  ventana.focus();
  setTimeout(() => { if (!ventana.closed) ventana.print(); }, 500);
}
