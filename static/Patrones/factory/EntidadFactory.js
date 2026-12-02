import { Mascota } from "../../Modelos/Mascota.js";
import { Usuario } from "../../Modelos/Usuario.js";
export class EntidadFactory {
    static crearUsuario(idRol, nombre, email, passwordHash, idUsuario) {
        return new Usuario(idRol, nombre, email, passwordHash, idUsuario);
    }
    static crearMascota(idEspecie, idDueno, nombre, edad, peso, idMascota) {
        return new Mascota(idEspecie, idDueno, nombre, edad, peso, idMascota);
    }
}
