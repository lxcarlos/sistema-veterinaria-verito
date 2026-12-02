import type { Comando } from "./Comando";
import * as api from "../../api.js";

export class CambiarEstadoCitaComando implements Comando {
  public tipoAccion: string = "Estado_Cita";
  public idElemento: number;

  private idVeterinario: number;
  private estadoAnterior: string;
  private estadoNuevo: string;

  constructor(
    idCita: number,
    idVeterinario: number,
    estadoAnterior: string,
    estadoNuevo: string
  ) {
    this.idElemento = idCita;
    this.idVeterinario = idVeterinario;
    this.estadoAnterior = estadoAnterior;
    this.estadoNuevo = estadoNuevo;
  }

  public async ejecutar(): Promise<void> {
    await api.actualizarEstadoCita(
      this.idElemento,
      this.idVeterinario,
      this.estadoAnterior,
      this.estadoNuevo
    );
  }

  public async deshacer(): Promise<void> {
    await api.actualizarEstadoCita(
      this.idElemento,
      this.idVeterinario,
      this.estadoNuevo,
      this.estadoAnterior
    );
  }
}