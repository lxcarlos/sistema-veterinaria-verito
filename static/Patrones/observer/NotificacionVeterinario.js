export class NotificacionVeterinario {
    constructor(registrar) {
        this.registrar = registrar;
    }
    actualizar(mensaje) {
        this.registrar(mensaje);
    }
}
