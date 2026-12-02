// src/api.ts
// Todas las llamadas a Flask. Flask solo guarda y consulta en SQL Server.

export interface Rol {
  Id_Rol: number;
  Nombre_Rol: string;
}

export interface Especie {
  Id_Especie: number;
  Nombre_Especie: string;
}

export interface UsuarioPublico {
  Id_Usuario: number;
  Nombre_Usuario: string;
  Email_Usuario: string;
  Nombre_Rol: string;
}

export interface MascotaFila {
  Id_Mascota: number;
  Nombre_Mascota: string;
  Nombre_Especie: string;
  Edad_Mascota: number;
  Peso_Mascota: number;
}

export interface CitaFila {
  Id_Cita: number;
  Id_Consulta_Akinator: number | null;
  Id_Mascota: number;
  Nombre_Mascota: string;
  Nombre_Especie: string;
  Nombre_Usuario: string;
  Email_Usuario: string;
  Tipo_Cita: string;
  Fecha_Propuesta: string;
  Estado_Cita: string;
  Resultado_Prel: string | null;
  Sintomas_Cap: string | null;
}

export interface CitaVeterinario {
  Estado_Cita: string;
  Fecha_Propuesta: string;
  Id_Dueno: number;
  Nombre_Mascota: string;
}

export interface Notificacion {
  Id_Notificacion: number;
  Mensaje_Notificacion: string;
  Fecha_Notificacion: string;
}

async function solicitar<T>(
  ruta: string,
  metodo: string = "GET",
  datos?: unknown
): Promise<T> {
  const opciones: RequestInit = {
    method: metodo,
    headers: datos ? { "Content-Type": "application/json" } : {},
  };
  if (datos) {
    opciones.body = JSON.stringify(datos);
  }

  const respuesta = await fetch(ruta, opciones);
  const resultado = await respuesta.json();

  if (!respuesta.ok) {
    throw new Error(
      typeof resultado?.error === "string"
        ? resultado.error
        : `La solicitud falló (${respuesta.status}).`
    );
  }
  return resultado as T;
}

// =====================================
// CATÁLOGOS
// =====================================

export function obtenerRoles(): Promise<Rol[]> {
  return solicitar<Rol[]>("/api/roles");
}

export function obtenerEspecies(): Promise<Especie[]> {
  return solicitar<Especie[]>("/api/especies");
}

// =====================================
// USUARIOS
// =====================================

export function insertarUsuario(
  idRol: number,
  nombre: string,
  email: string,
  password: string
): Promise<{ Id_Usuario: number }> {
  return solicitar("/api/usuarios", "POST", {
    Id_Rol: idRol,
    Nombre_Usuario: nombre,
    Email_Usuario: email,
    Password_Hash: password,
  });
}

export function login(
  email: string,
  password: string,
  nombreRol: string
): Promise<UsuarioPublico> {
  return solicitar("/api/login", "POST", {
    Email_Usuario: email,
    Password_Hash: password,
    Nombre_Rol: nombreRol,
  });
}

export function buscarVeterinario(): Promise<{ Id_Usuario: number }> {
  return solicitar("/api/veterinario");
}

// =====================================
// MASCOTAS
// =====================================

export function listarMascotas(
  idUsuario: number,
  esVeterinario: boolean
): Promise<MascotaFila[]> {
  return solicitar(`/api/mascotas?usuario=${idUsuario}&vet=${esVeterinario ? 1 : 0}`);
}

export function insertarMascota(datos: {
  Id_Especie: number;
  Id_Usuario: number;
  Nombre_Mascota: string;
  Edad_Mascota: number;
  Peso_Mascota: number;
}): Promise<{ Id_Mascota: number }> {
  return solicitar("/api/mascotas", "POST", datos);
}

export function buscarMascotaDueno(
  idMascota: number,
  idUsuario: number
): Promise<{ Id_Mascota: number; Nombre_Mascota: string }> {
  return solicitar(`/api/mascotas/${idMascota}?usuario=${idUsuario}`);
}

export function eliminarMascota(idMascota: number, idUsuario: number): Promise<unknown> {
  return solicitar(`/api/mascotas/${idMascota}?usuario=${idUsuario}`, "DELETE");
}

// =====================================
// CONSULTAS DEL ÁRBOL DE SÍNTOMAS
// =====================================

export function insertarConsulta(
  idMascota: number,
  sintomas: string,
  resultado: string
): Promise<{ Id_Consulta_Akinator: number }> {
  return solicitar("/api/consultas", "POST", {
    Id_Mascota: idMascota,
    Sintomas_Cap: sintomas,
    Resultado_Prel: resultado,
  });
}

export function buscarConsulta(
  idConsulta: number,
  idMascota: number,
  idUsuario: number
): Promise<{ Resultado_Prel: string }> {
  return solicitar(
    `/api/consultas/${idConsulta}?mascota=${idMascota}&usuario=${idUsuario}`
  );
}

// =====================================
// CITAS
// =====================================

export function listarCitas(
  idUsuario: number,
  esVeterinario: boolean
): Promise<CitaFila[]> {
  return solicitar(`/api/citas?usuario=${idUsuario}&vet=${esVeterinario ? 1 : 0}`);
}

export function insertarCita(datos: {
  Id_Mascota: number;
  Id_Veterinario: number;
  Id_Consulta_Akinator: number | null;
  Tipo_Cita: string;
  Fecha_Propuesta: string;
}): Promise<{ Id_Cita: number }> {
  return solicitar("/api/citas", "POST", datos);
}

export function buscarCitaVeterinario(
  idCita: number,
  idVeterinario: number
): Promise<CitaVeterinario> {
  return solicitar(`/api/citas/${idCita}?veterinario=${idVeterinario}`);
}

export function eliminarCita(idCita: number, idUsuario: number): Promise<unknown> {
  return solicitar(`/api/citas/${idCita}?usuario=${idUsuario}`, "DELETE");
}

export function actualizarEstadoCita(
  idCita: number,
  idVeterinario: number,
  estadoAnterior: string,
  estadoNuevo: string
): Promise<{ Id_Cita: number; Estado_Cita: string }> {
  return solicitar(`/api/citas/${idCita}/estado`, "PATCH", {
    Id_Veterinario: idVeterinario,
    Estado_Anterior: estadoAnterior,
    Estado_Nuevo: estadoNuevo,
  });
}

// =====================================
// NOTIFICACIONES
// =====================================

export function obtenerNotificaciones(idUsuario: number): Promise<Notificacion[]> {
  return solicitar(`/api/notificaciones?usuario=${idUsuario}`);
}

export function guardarNotificacion(
  idUsuario: number,
  mensaje: string
): Promise<Notificacion> {
  return solicitar("/api/notificaciones", "POST", {
    Id_Usuario: idUsuario,
    Mensaje_Notificacion: mensaje,
  });
}