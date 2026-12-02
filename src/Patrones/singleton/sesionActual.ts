import type { UsuarioPublico } from "../../api.js";

// Singleton: una sola sesión de usuario para toda la aplicación.
export class SesionActual {
  private static instancia: SesionActual | null = null;

  private usuario: UsuarioPublico | null = null;

  private constructor() {
    try {
      const guardado = sessionStorage.getItem("verito-usuario");
      if (guardado) {
        this.usuario = JSON.parse(guardado) as UsuarioPublico;
      }
    } catch (error) {
      console.warn("No se pudo leer la sesión guardada.", error);
    }
  }

  public static getInstancia(): SesionActual {
    if (SesionActual.instancia == null) {
      SesionActual.instancia = new SesionActual();
    }
    return SesionActual.instancia;
  }

  public iniciar(usuario: UsuarioPublico): void {
    this.usuario = usuario;
    try {
      sessionStorage.setItem("verito-usuario", JSON.stringify(usuario));
    } catch (error) {
      console.warn("No se pudo guardar la sesión.", error);
    }
  }

  public obtener(): UsuarioPublico | null {
    return this.usuario;
  }

  public cerrar(): void {
    this.usuario = null;
    try {
      sessionStorage.removeItem("verito-usuario");
    } catch (error) {
      console.warn("No se pudo borrar la sesión.", error);
    }
  }
}