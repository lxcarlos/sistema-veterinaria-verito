import type { Comando } from "./Comando";

export class GestorComandos {
  private historiales = new Map<string, Comando[]>();

  public async ejecutar(token: string, comando: Comando): Promise<void> {
    await comando.ejecutar();

    let historial = this.historiales.get(token);
    if (!historial) {
      historial = [];
      this.historiales.set(token, historial);
    }

    historial.push(comando);
  }

  public async deshacerUltimo(token: string): Promise<Comando | null> {
    const historial = this.historiales.get(token);
    if (!historial || historial.length === 0) {
      return null;
    }

    const ultimoComando = historial[historial.length - 1];
    await ultimoComando.deshacer();
    historial.pop();

    return ultimoComando;
  }

  public limpiar(token: string): void {
    this.historiales.delete(token);
  }
}