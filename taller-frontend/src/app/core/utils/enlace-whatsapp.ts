export function crearEnlaceWhatsApp(numero: string, mensaje = ''): string | null {
  const telefono = numero.replace(/[\s()+.-]/g, '');
  if (!/^[1-9]\d{9,14}$/.test(telefono)) return null;
  return 'https://wa.me/' + telefono + (mensaje ? '?text=' + encodeURIComponent(mensaje) : '');
}
