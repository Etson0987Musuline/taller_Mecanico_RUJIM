export type TipoConsulta = 'placa' | 'dni' | 'nombre';

const clave = 'rujim-consulta-pendiente';

export function guardarConsultaPendiente(tipo: TipoConsulta, valor: string): void {
  try { sessionStorage.setItem(clave, JSON.stringify({ tipo, valor })); } catch {}
}

export function hayConsultaPendiente(): boolean {
  try { return !!sessionStorage.getItem(clave); } catch { return false; }
}

export function limpiarConsultaPendiente(): void {
  try { sessionStorage.removeItem(clave); } catch {}
}

export function recuperarConsultaPendiente(): { tipo: TipoConsulta; valor: string } | null {
  try {
    const datos = JSON.parse(sessionStorage.getItem(clave) || 'null');
    sessionStorage.removeItem(clave);
    if (datos && ['placa', 'dni', 'nombre'].includes(datos.tipo) && typeof datos.valor === 'string')
      return { tipo: datos.tipo, valor: datos.valor.slice(0, 120) };
  } catch {}
  return null;
}
