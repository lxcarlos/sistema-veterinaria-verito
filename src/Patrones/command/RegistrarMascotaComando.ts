import type { Comando } from "./Comando";
import { ConexionBaseDatos } from "../singleton/ConexionBaseDatos";
import { EntidadFactory } from "../factory/EntidadFactory";

export class RegistrarMascotaComando implements Comando {
  /*codigo normal*/
  public tipoAccion: string = "Mascota";
  public idElemento: number | null = null;
  public mascotaCreada: any = null;

  private idEspecie: number;
  private nombreEspecie: string;
  private idUsuario: number;
  private nombreMascota: string;
  private edad: number;
  private peso: number;

  constructor(
    idEspecie: number,
    nombreEspecie: string,
    idUsuario: number,
    nombreMascota: string,
    edad: number,
    peso: number
  ) {
    this.idEspecie = idEspecie;
    this.nombreEspecie = nombreEspecie;
    this.idUsuario = idUsuario;
    this.nombreMascota = nombreMascota;
    this.edad = edad;
    this.peso = peso;
  }

  public async ejecutar(): Promise<void> {
    const idGenerado = await this.sqlInsertarMascota();
    this.idElemento = idGenerado;

    const mascotaObj = EntidadFactory.crearMascota(
      this.idEspecie,
      this.idUsuario,
      this.nombreMascota,
      this.edad,
      this.peso,
      idGenerado
    );

    this.mascotaCreada = {
      Id_Mascota: mascotaObj.getIdMascota(),
      Nombre_Mascota: mascotaObj.getNombreMascota(),
      Nombre_Especie: this.nombreEspecie,
      Edad_Mascota: this.edad,
      Peso_Mascota: this.peso,
    };
  }

  public async deshacer(): Promise<void> {
    if (this.idElemento === null) {
      throw new Error("No se puede deshacer una mascota que no fue registrada.");
    }

    const tieneConsultas = await this.sqlTieneConsultas(this.idElemento);
    if (tieneConsultas) {
      const error: any = new Error("No se puede deshacer una mascota con registros anteriores.");
      error.estado = 409;
      throw error;
    }

    const seBorro = await this.sqlEliminarMascota(this.idElemento, this.idUsuario);
    if (!seBorro) {
      const error: any = new Error("No se puede deshacer una mascota que ya tiene citas.");
      error.estado = 409;
      throw error;
    }
  }

  /*codigo sql*/
  private async sqlInsertarMascota(): Promise<number> {
    const db = ConexionBaseDatos.getInstancia();
    const filas = await db.consultar<{ Id_Mascota: number }>(
      "INSERT INTO Mascotas (FK_ID_Especie, FK_ID_Usuario, Nombre_Mascota, Edad_Mascota, Peso_Mascota) OUTPUT INSERTED.PK_ID_Mascota AS Id_Mascota VALUES (@e, @u, @n, @ed, @p)",
      {
        e: this.idEspecie,
        u: this.idUsuario,
        n: this.nombreMascota,
        ed: this.edad,
        p: this.peso,
      }
    );
    return filas[0].Id_Mascota;
  }

  private async sqlTieneConsultas(idMascota: number): Promise<boolean> {
    const db = ConexionBaseDatos.getInstancia();
    const consultas = await db.consultar<{ Tiene: number }>(
      "SELECT CASE WHEN OBJECT_ID('dbo.Consultas_Akinator','U') IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.Consultas_Akinator WHERE FK_ID_Mascota = @id) THEN 1 ELSE 0 END AS Tiene",
      { id: idMascota }
    );
    return Boolean(consultas[0] && consultas[0].Tiene === 1);
  }

  private async sqlEliminarMascota(idMascota: number, idUsuario: number): Promise<boolean> {
    const db = ConexionBaseDatos.getInstancia();
    const borradas = await db.consultar(
      "DELETE FROM Mascotas OUTPUT DELETED.PK_ID_Mascota WHERE PK_ID_Mascota = @id AND FK_ID_Usuario = @u AND NOT EXISTS (SELECT 1 FROM Citas WHERE FK_ID_Mascota = @id)",
      { id: idMascota, u: idUsuario }
    );
    return Boolean(borradas[0]);
  }
}