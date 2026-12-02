export class EstadoCompletada {
    constructor() {
        this.nombre = "Completada";
    }
    accionesDisponibles() {
        return [];
    }
    transicionar(nuevoEstado) {
        throw new Error("La transición de estado solicitada no está permitida.");
    }
}
