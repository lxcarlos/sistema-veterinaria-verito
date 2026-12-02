// src/api.ts
// Todas las llamadas a Flask. Flask solo guarda y consulta en SQL Server.
async function solicitar(ruta, metodo = "GET", datos) {
    const opciones = {
        method: metodo,
        headers: datos ? { "Content-Type": "application/json" } : {},
    };
    if (datos) {
        opciones.body = JSON.stringify(datos);
    }
    const respuesta = await fetch(ruta, opciones);
    const resultado = await respuesta.json();
    if (!respuesta.ok) {
        throw new Error(typeof resultado?.error === "string"
            ? resultado.error
            : `La solicitud falló (${respuesta.status}).`);
    }
    return resultado;
}
// =====================================
// CATÁLOGOS
// =====================================
export function obtenerRoles() {
    return solicitar("/api/roles");
}
export function obtenerEspecies() {
    return solicitar("/api/especies");
}
// =====================================
// USUARIOS
// =====================================
export function insertarUsuario(idRol, nombre, email, password) {
    return solicitar("/api/usuarios", "POST", {
        Id_Rol: idRol,
        Nombre_Usuario: nombre,
        Email_Usuario: email,
        Password_Hash: password,
    });
}
export function login(email, password, nombreRol) {
    return solicitar("/api/login", "POST", {
        Email_Usuario: email,
        Password_Hash: password,
        Nombre_Rol: nombreRol,
    });
}
export function buscarVeterinario() {
    return solicitar("/api/veterinario");
}
// =====================================
// MASCOTAS
// =====================================
export function listarMascotas(idUsuario, esVeterinario) {
    return solicitar(`/api/mascotas?usuario=${idUsuario}&vet=${esVeterinario ? 1 : 0}`);
}
export function insertarMascota(datos) {
    return solicitar("/api/mascotas", "POST", datos);
}
export function buscarMascotaDueno(idMascota, idUsuario) {
    return solicitar(`/api/mascotas/${idMascota}?usuario=${idUsuario}`);
}
export function eliminarMascota(idMascota, idUsuario) {
    return solicitar(`/api/mascotas/${idMascota}?usuario=${idUsuario}`, "DELETE");
}
// =====================================
// CONSULTAS DEL ÁRBOL DE SÍNTOMAS
// =====================================
export function insertarConsulta(idMascota, sintomas, resultado) {
    return solicitar("/api/consultas", "POST", {
        Id_Mascota: idMascota,
        Sintomas_Cap: sintomas,
        Resultado_Prel: resultado,
    });
}
export function buscarConsulta(idConsulta, idMascota, idUsuario) {
    return solicitar(`/api/consultas/${idConsulta}?mascota=${idMascota}&usuario=${idUsuario}`);
}
// =====================================
// CITAS
// =====================================
export function listarCitas(idUsuario, esVeterinario) {
    return solicitar(`/api/citas?usuario=${idUsuario}&vet=${esVeterinario ? 1 : 0}`);
}
export function insertarCita(datos) {
    return solicitar("/api/citas", "POST", datos);
}
export function buscarCitaVeterinario(idCita, idVeterinario) {
    return solicitar(`/api/citas/${idCita}?veterinario=${idVeterinario}`);
}
export function eliminarCita(idCita, idUsuario) {
    return solicitar(`/api/citas/${idCita}?usuario=${idUsuario}`, "DELETE");
}
export function actualizarEstadoCita(idCita, idVeterinario, estadoAnterior, estadoNuevo) {
    return solicitar(`/api/citas/${idCita}/estado`, "PATCH", {
        Id_Veterinario: idVeterinario,
        Estado_Anterior: estadoAnterior,
        Estado_Nuevo: estadoNuevo,
    });
}
// =====================================
// NOTIFICACIONES
// =====================================
export function obtenerNotificaciones(idUsuario) {
    return solicitar(`/api/notificaciones?usuario=${idUsuario}`);
}
export function guardarNotificacion(idUsuario, mensaje) {
    return solicitar("/api/notificaciones", "POST", {
        Id_Usuario: idUsuario,
        Mensaje_Notificacion: mensaje,
    });
}
