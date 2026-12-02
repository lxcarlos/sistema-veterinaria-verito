// Singleton: una sola sesión de usuario para toda la aplicación.
export class SesionActual {
    constructor() {
        this.usuario = null;
        try {
            const guardado = sessionStorage.getItem("verito-usuario");
            if (guardado) {
                this.usuario = JSON.parse(guardado);
            }
        }
        catch (error) {
            console.warn("No se pudo leer la sesión guardada.", error);
        }
    }
    static getInstancia() {
        if (SesionActual.instancia == null) {
            SesionActual.instancia = new SesionActual();
        }
        return SesionActual.instancia;
    }
    iniciar(usuario) {
        this.usuario = usuario;
        try {
            sessionStorage.setItem("verito-usuario", JSON.stringify(usuario));
        }
        catch (error) {
            console.warn("No se pudo guardar la sesión.", error);
        }
    }
    obtener() {
        return this.usuario;
    }
    cerrar() {
        this.usuario = null;
        try {
            sessionStorage.removeItem("verito-usuario");
        }
        catch (error) {
            console.warn("No se pudo borrar la sesión.", error);
        }
    }
}
SesionActual.instancia = null;
