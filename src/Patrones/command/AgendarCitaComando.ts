import type { Comando } from "./Comando";
import * as api from "../../api.js";

export class AgendarCitaComando implements Comando {
  public tipoAccion: string = "Cita";
  public idElemento: number | null = null;

  private idDueno: number;
  private idVeterinario: number;
  private idMascota: number;
  private idConsulta: number | null;
  private tipoCita: string;
  private fechaPropuesta: Date;

  constructor(
    idDueno: number,
    idVeterinario: number,
    idMascota: number,
    idConsulta: number | null,
    tipoCita: string,
    fechaPropuesta: Date
  ) {
    this.idDueno = idDueno;
    this.idVeterinario = idVeterinario;
    this.idMascota = idMascota;
    this.idConsulta = idConsulta;
    this.tipoCita = tipoCita;
    this.fechaPropuesta = fechaPropuesta;
  }

  public async ejecutar(): Promise<void> {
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

  public async deshacer(): Promise<void> {
    if (this.idElemento === null) {
      throw new Error("No se puede deshacer una cita que no fue creada.");
    }
    // Flask solo borra si la cita sigue pendiente
    await api.eliminarCita(this.idElemento, this.idDueno);
  }
}