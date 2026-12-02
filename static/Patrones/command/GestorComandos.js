export class GestorComandos {
    constructor() {
        this.historiales = new Map();
    }
    async ejecutar(token, comando) {
        await comando.ejecutar();
        let historial = this.historiales.get(token);
        if (!historial) {
            historial = [];
            this.historiales.set(token, historial);
        }
        historial.push(comando);
    }
    async deshacerUltimo(token) {
        const historial = this.historiales.get(token);
        if (!historial || historial.length === 0) {
            return null;
        }
        const ultimoComando = historial[historial.length - 1];
        await ultimoComando.deshacer();
        historial.pop();
        return ultimoComando;
    }
    limpiar(token) {
        this.historiales.delete(token);
    }
}
