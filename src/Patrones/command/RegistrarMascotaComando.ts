import type { Comando } from "./Comando";
import { EntidadFactory } from "../factory/EntidadFactory.js";
import * as api from "../../api.js";

export class RegistrarMascotaComando implements Comando {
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
    // Flask guarda la mascota en SQL Server y devuelve el ID
    const respuesta = await api.insertarMascota({
      Id_Especie: this.idEspecie,
      Id_Usuario: this.idUsuario,
      Nombre_Mascota: this.nombreMascota,
      Edad_Mascota: this.edad,
      Peso_Mascota: this.peso,
    });
    this.idElemento = respuesta.Id_Mascota;

    const mascotaObj = EntidadFactory.crearMascota(
      this.idEspecie,
      this.idUsuario,
      this.nombreMascota,
      this.edad,
      this.peso,
      respuesta.Id_Mascota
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
    // Flask valida que no tenga consultas ni citas antes de borrar
    await api.eliminarMascota(this.idElemento, this.idUsuario);
  }
}