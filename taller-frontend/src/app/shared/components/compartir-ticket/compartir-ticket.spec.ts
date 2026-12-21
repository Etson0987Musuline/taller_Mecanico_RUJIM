import { afterEach, describe, expect, it, vi } from 'vitest';
import { CompartirTicketComponent } from './compartir-ticket';

describe('Compartir ticket', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('entrega el archivo PDF al selector del dispositivo', async () => {
    const compartir = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share: compartir });
    const componente = new CompartirTicketComponent();
    const archivo = new File(['%PDF-1.4'], 'ticket.pdf', { type: 'application/pdf' });
    componente.archivo.set(archivo);
    componente.permiteCompartir.set(true);
    await componente.compartirArchivo();
    expect(compartir).toHaveBeenCalledWith({ files: [archivo] });
  });

  it('ofrece descargar si el dispositivo no puede compartir el archivo', async () => {
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new Error('No disponible')) });
    const componente = new CompartirTicketComponent();
    componente.archivo.set(new File(['%PDF-1.4'], 'ticket.pdf', { type: 'application/pdf' }));
    componente.permiteCompartir.set(true);
    await componente.compartirArchivo();
    expect(componente.permiteCompartir()).toBe(false);
    expect(componente.aviso()).toContain('Descarga el PDF');
  });

  it('prepara el chat peruano con el número ingresado', () => {
    const componente = new CompartirTicketComponent();
    componente.telefono = '987 654 321';
    expect(componente.enlaceWhatsApp).toBe('https://wa.me/51987654321');
    componente.telefono = '123';
    expect(componente.enlaceWhatsApp).toBeNull();
  });
});
