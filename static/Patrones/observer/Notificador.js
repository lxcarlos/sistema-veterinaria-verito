export class Notificador {
    constructor() {
        this.observadores = [];
    }
    agregarObservador(observador) {
        this.observadores.push(observador);
    }
    notificar(mensaje) {
        this.observadores.forEach((observador) => observador.actualizar(mensaje));
    }
    eliminarObservador(observador) {
        this.observadores = this.observadores.filter((item) => item !== observador);
    }
}
