export class Usuario {
    constructor(idRol, nombreUsuario, emailUsuario, passwordHash, idUsuario) {
        this.idUsuario = idUsuario;
        this.idRol = idRol;
        this.nombreUsuario = nombreUsuario;
        this.emailUsuario = emailUsuario;
        this.passwordHash = passwordHash;
    }
    // Getters para acceder a los datos de forma segura
    getIdUsuario() {
        return this.idUsuario;
    }
    getIdRol() {
        return this.idRol;
    }
    getNombreUsuario() {
        return this.nombreUsuario;
    }
    getEmailUsuario() {
        return this.emailUsuario;
    }
    // Setters con validación básica (ejemplo de lógica de negocio)
    setNombreUsuario(nombre) {
        if (nombre.trim() === "") {
            throw new Error("El nombre de usuario no puede estar vacío.");
        }
        this.nombreUsuario = nombre;
    }
}
