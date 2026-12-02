import { EstadoAceptada } from "./EstadoAceptada.js";
import { EstadoRechazada } from "./EstadoRechazada.js";
export class EstadoPendiente {
    constructor() {
        this.nombre = "Pendiente";
    }
    accionesDisponibles() {
        return [
            { Estado_Cita: "Aceptada", Texto_Accion: "Aceptar", Estilo_Accion: "principal" },
            { Estado_Cita: "Rechazada", Texto_Accion: "Rechazar", Estilo_Accion: "secundario" },
        ];
    }
    transicionar(nuevoEstado) {
        if (nuevoEstado === "Aceptada") {
            return new EstadoAceptada();
        }
        if (nuevoEstado === "Rechazada") {
            return new EstadoRechazada();
        }
        throw new Error("La transición de estado solicitada no está permitida.");
    }
}
