/*codigo normal*/
import type { AccionCita, EstadoCita } from "./EstadoCita";

export class EstadoRechazada implements EstadoCita {
  public nombre: string = "Rechazada";

  public accionesDisponibles(): AccionCita[] {
    return [];
  }

  public transicionar(nuevoEstado: string): EstadoCita {
    throw new Error("La transición de estado solicitada no está permitida.");
  }
}
