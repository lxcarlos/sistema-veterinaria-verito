import type { Comando } from "./Comando";
import { ConexionBaseDatos } from "../singleton/ConexionBaseDatos";

export class CambiarEstadoCitaComando implements Comando {
  /*codigo normal*/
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
    const seActualizo = await this.sqlActualizarEstado(this.estadoNuevo, this.estadoAnterior);
    if (!seActualizo) {
      const error: any = new Error("La solicitud cambió; actualiza la agenda e inténtalo otra vez.");
      error.estado = 409;
      throw error;
    }
  }

  public async deshacer(): Promise<void> {
    const seActualizo = await this.sqlActualizarEstado(this.estadoAnterior, this.estadoNuevo);
    if (!seActualizo) {
      const error: any = new Error("La solicitud cambió; actualiza la agenda e inténtalo otra vez.");
      error.estado = 409;
      throw error;
    }
  }

  /*codigo sql*/
  private async sqlActualizarEstado(estadoDestino: string, estadoEsperado: string): Promise<boolean> {
    const db = ConexionBaseDatos.getInstancia();
    const actualizadas = await db.consultar(
      "UPDATE Citas SET Estado_Cita = @n OUTPUT INSERTED.Estado_Cita WHERE PK_ID_Cita = @id AND FK_ID_Usuario = @v AND Estado_Cita = @ant",
      {
        id: this.idElemento,
        v: this.idVeterinario,
        n: estadoDestino,
        ant: estadoEsperado,
      }
    );
    return Boolean(actualizadas[0]);
  }
}