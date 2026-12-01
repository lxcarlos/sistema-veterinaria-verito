import type { Comando } from "./Comando";
import { ConexionBaseDatos } from "../singleton/ConexionBaseDatos";

export class AgendarCitaComando implements Comando {
  /*codigo normal*/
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
    const fila = await this.sqlInsertarCita();

    if (fila && fila.Conflicto === "horario") {
      const error: any = new Error("Ese horario ya está solicitado. Elige otro.");
      error.estado = 409;
      throw error;
    }

    if (!fila || !fila.Id_Cita) {
      throw new Error("No se pudo guardar la solicitud de cita.");
    }

    this.idElemento = fila.Id_Cita;
  }

  public async deshacer(): Promise<void> {
    if (this.idElemento === null) {
      throw new Error("No se puede deshacer una cita que no fue creada.");
    }

    const seBorro = await this.sqlEliminarCitaPendiente(this.idElemento, this.idDueno);
    if (!seBorro) {
      const error: any = new Error("Solo se puede deshacer una solicitud que sigue pendiente.");
      error.estado = 409;
      throw error;
    }
  }

  /*codigo sql*/
  private async sqlInsertarCita(): Promise<{ Id_Cita?: number; Conflicto?: string } | undefined> {
    const db = ConexionBaseDatos.getInstancia();
    const resultado = await db.consultar<{ Id_Cita?: number; Conflicto?: string }>(
      `SET XACT_ABORT ON;
       BEGIN TRY
         BEGIN TRANSACTION;
         IF EXISTS (SELECT 1 FROM Citas WITH (UPDLOCK, HOLDLOCK) WHERE FK_ID_Usuario = @v AND Fecha_Propuesta = @f AND Estado_Cita IN ('Pendiente', 'Aceptada'))
         BEGIN
           ROLLBACK TRANSACTION;
           SELECT 'horario' AS Conflicto;
           RETURN;
         END;
         INSERT INTO Citas (FK_ID_Mascota, FK_ID_Usuario, FK_ID_Consulta, Tipo_Cita, Fecha_Propuesta, Estado_Cita)
         OUTPUT INSERTED.PK_ID_Cita AS Id_Cita
         VALUES (@m, @v, @q, @t, @f, 'Pendiente');
         COMMIT TRANSACTION;
       END TRY
       BEGIN CATCH
         IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
         THROW;
       END CATCH;`,
      {
        v: this.idVeterinario,
        m: this.idMascota,
        q: this.idConsulta,
        t: this.tipoCita,
        f: this.fechaPropuesta,
      }
    );
    return resultado[0];
  }

  private async sqlEliminarCitaPendiente(idCita: number, idDueno: number): Promise<boolean> {
    const db = ConexionBaseDatos.getInstancia();
    const borradas = await db.consultar(
      "DELETE FROM Citas OUTPUT DELETED.PK_ID_Cita WHERE PK_ID_Cita = @id AND Estado_Cita = 'Pendiente' AND EXISTS (SELECT 1 FROM Mascotas WHERE PK_ID_Mascota = Citas.FK_ID_Mascota AND FK_ID_Usuario = @u)",
      { id: idCita, u: idDueno }
    );
    return Boolean(borradas[0]);
  }
}