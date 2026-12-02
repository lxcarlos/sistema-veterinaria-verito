import { EntidadFactory } from "../factory/EntidadFactory.js";
import * as api from "../../api.js";
export class RegistrarMascotaComando {
    constructor(idEspecie, nombreEspecie, idUsuario, nombreMascota, edad, peso) {
        this.tipoAccion = "Mascota";
        this.idElemento = null;
        this.mascotaCreada = null;
        this.idEspecie = idEspecie;
        this.nombreEspecie = nombreEspecie;
        this.idUsuario = idUsuario;
        this.nombreMascota = nombreMascota;
        this.edad = edad;
        this.peso = peso;
    }
    async ejecutar() {
        // Flask guarda la mascota en SQL Server y devuelve el ID
        const respuesta = await api.insertarMascota({
            Id_Especie: this.idEspecie,
            Id_Usuario: this.idUsuario,
            Nombre_Mascota: this.nombreMascota,
            Edad_Mascota: this.edad,
            Peso_Mascota: this.peso,
        });
        this.idElemento = respuesta.Id_Mascota;
        const mascotaObj = EntidadFactory.crearMascota(this.idEspecie, this.idUsuario, this.nombreMascota, this.edad, this.peso, respuesta.Id_Mascota);
        this.mascotaCreada = {
            Id_Mascota: mascotaObj.getIdMascota(),
            Nombre_Mascota: mascotaObj.getNombreMascota(),
            Nombre_Especie: this.nombreEspecie,
            Edad_Mascota: this.edad,
            Peso_Mascota: this.peso,
        };
    }
    async deshacer() {
        if (this.idElemento === null) {
            throw new Error("No se puede deshacer una mascota que no fue registrada.");
        }
        // Flask valida que no tenga consultas ni citas antes de borrar
        await api.eliminarMascota(this.idElemento, this.idUsuario);
    }
}
