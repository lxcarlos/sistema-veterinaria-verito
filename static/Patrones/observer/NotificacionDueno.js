export class NotificacionDueno {
    constructor(registrar) {
        this.registrar = registrar;
    }
    actualizar(mensaje) {
        this.registrar(mensaje);
    }
}
