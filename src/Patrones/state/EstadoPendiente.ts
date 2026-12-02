/*codigo normal*/
import type { AccionCita, EstadoCita } from "./EstadoCita";
import { EstadoAceptada } from "./EstadoAceptada.js";
import { EstadoRechazada } from "./EstadoRechazada.js";

export class EstadoPendiente implements EstadoCita {
  public nombre: string = "Pendiente";

  public accionesDisponibles(): AccionCita[] {
    return [
      { Estado_Cita: "Aceptada", Texto_Accion: "Aceptar", Estilo_Accion: "principal" },
      { Estado_Cita: "Rechazada", Texto_Accion: "Rechazar", Estilo_Accion: "secundario" },
    ];
  }

  public transicionar(nuevoEstado: string): EstadoCita {
    if (nuevoEstado === "Aceptada") {
      return new EstadoAceptada();
    }
    if (nuevoEstado === "Rechazada") {
      return new EstadoRechazada();
    }
    throw new Error("La transición de estado solicitada no está permitida.");
  }
}
