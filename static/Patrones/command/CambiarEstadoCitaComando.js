import * as api from "../../api.js";
export class CambiarEstadoCitaComando {
    constructor(idCita, idVeterinario, estadoAnterior, estadoNuevo) {
        this.tipoAccion = "Estado_Cita";
        this.idElemento = idCita;
        this.idVeterinario = idVeterinario;
        this.estadoAnterior = estadoAnterior;
        this.estadoNuevo = estadoNuevo;
    }
    async ejecutar() {
        await api.actualizarEstadoCita(this.idElemento, this.idVeterinario, this.estadoAnterior, this.estadoNuevo);
    }
    async deshacer() {
        await api.actualizarEstadoCita(this.idElemento, this.idVeterinario, this.estadoNuevo, this.estadoAnterior);
    }
}
