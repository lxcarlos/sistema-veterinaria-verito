import { EstadoCompletada } from "./EstadoCompletada.js";
export class EstadoAceptada {
    constructor() {
        this.nombre = "Aceptada";
    }
    accionesDisponibles() {
        return [
            { Estado_Cita: "Completada", Texto_Accion: "Completar", Estilo_Accion: "principal" },
        ];
    }
    transicionar(nuevoEstado) {
        if (nuevoEstado === "Completada") {
            return new EstadoCompletada();
        }
        throw new Error("La transición de estado solicitada no está permitida.");
    }
}
