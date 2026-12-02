export class EstadoRechazada {
    constructor() {
        this.nombre = "Rechazada";
    }
    accionesDisponibles() {
        return [];
    }
    transicionar(nuevoEstado) {
        throw new Error("La transición de estado solicitada no está permitida.");
    }
}
