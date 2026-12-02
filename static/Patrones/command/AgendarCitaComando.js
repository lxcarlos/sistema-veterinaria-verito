import * as api from "../../api.js";
export class AgendarCitaComando {
    constructor(idDueno, idVeterinario, idMascota, idConsulta, tipoCita, fechaPropuesta) {
        this.tipoAccion = "Cita";
        this.idElemento = null;
        this.idDueno = idDueno;
        this.idVeterinario = idVeterinario;
        this.idMascota = idMascota;
        this.idConsulta = idConsulta;
        this.tipoCita = tipoCita;
        this.fechaPropuesta = fechaPropuesta;
    }
    async ejecutar() {
        // Flask revisa que el horario no esté ocupado y guarda la cita
        const respuesta = await api.insertarCita({
            Id_Mascota: this.idMascota,
            Id_Veterinario: this.idVeterinario,
            Id_Consulta_Akinator: this.idConsulta,
            Tipo_Cita: this.tipoCita,
            Fecha_Propuesta: this.fechaPropuesta.toISOString(),
        });
        if (!respuesta || !respuesta.Id_Cita) {
            throw new Error("No se pudo guardar la solicitud de cita.");
        }
        this.idElemento = respuesta.Id_Cita;
    }
    async deshacer() {
        if (this.idElemento === null) {
            throw new Error("No se puede deshacer una cita que no fue creada.");
        }
        // Flask solo borra si la cita sigue pendiente
        await api.eliminarCita(this.idElemento, this.idDueno);
    }
}
