// src/app.ts
import * as api from "./api.js";
import * as vistas from "./vistas.js";
import { GestorComandos } from "./Patrones/command/GestorComandos.js";
import { AgendarCitaComando } from "./Patrones/command/AgendarCitaComando.js";
import { CambiarEstadoCitaComando } from "./Patrones/command/CambiarEstadoCitaComando.js";
import { RegistrarMascotaComando } from "./Patrones/command/RegistrarMascotaComando.js";
import { EntidadFactory } from "./Patrones/factory/EntidadFactory.js";
import { Notificador } from "./Patrones/observer/Notificador.js";
import { NotificacionDueno } from "./Patrones/observer/NotificacionDueno.js";
import { NotificacionVeterinario } from "./Patrones/observer/NotificacionVeterinario.js";
import { SesionActual } from "./Patrones/singleton/sesionActual.js";
import { EstadoPendiente } from "./Patrones/state/EstadoPendiente.js";
import { EstadoAceptada } from "./Patrones/state/EstadoAceptada.js";
import { EstadoRechazada } from "./Patrones/state/EstadoRechazada.js";
import { EstadoCompletada } from "./Patrones/state/EstadoCompletada.js";
import { ArbolSintomas } from "./Patrones/state/ArbolSintomas.js";
import { MotorRecomendaciones } from "./Patrones/strategy/MotorRecomendaciones.js";
import { MotorOrientacionSintomas } from "./Patrones/strategy/MotorOrientacionSintomas.js";
// =====================================
// ELEMENTOS Y ESTADO
// =====================================
const app = document.querySelector("#app");
const accionesCabecera = document.querySelector("#acciones-cabecera");
const aviso = document.querySelector("#aviso");
const preferenciaSistema = window.matchMedia("(prefers-color-scheme: dark)");
const sesion = SesionActual.getInstancia();
const comandos = new GestorComandos();
const motorRec = new MotorRecomendaciones();
const motorSintomas = new MotorOrientacionSintomas();
const TOKEN = "sesion";
let evaluacion = null;
let roles = [];
let rolSeleccionado = "";
let modoAcceso = "login";
let vistaActual = "mascotas";
let idMascotaChat = "";
let mensajesChat = [];
let progresoChat = 0;
let escribiendo = false;
let perfilAbierto = false;
let notificacionesAbiertas = false;
let temaManual = null;
let modoOscuro = preferenciaSistema.matches;
let temporizadorAviso;
try {
    const guardado = localStorage.getItem("verito-tema");
    if (guardado === "claro" || guardado === "oscuro")
        temaManual = guardado;
}
catch (error) {
    console.warn("No se pudo leer la preferencia del tema.", error);
}
if (temaManual)
    modoOscuro = temaManual === "oscuro";
document.documentElement.dataset.tema = modoOscuro ? "oscuro" : "claro";
// =====================================
// UTILIDADES
// =====================================
function mostrarAviso(texto, esError = false) {
    aviso.textContent = texto;
    aviso.classList.toggle("aviso-error", esError);
    aviso.classList.add("visible");
    clearTimeout(temporizadorAviso);
    temporizadorAviso = window.setTimeout(() => aviso.classList.remove("visible"), 3500);
}
function manejarError(error) {
    mostrarAviso(error instanceof Error ? error.message : "Ocurrió un error.", true);
}
function texto(valor, campo, max) {
    if (!valor || !valor.trim() || valor.length > max) {
        throw new Error(`${campo} es obligatorio y no debe exceder ${max} caracteres.`);
    }
    return valor.trim();
}
function entero(valor, campo) {
    const n = Number(valor);
    if (!Number.isSafeInteger(n) || n < 1) {
        throw new Error(`${campo} debe ser un entero positivo.`);
    }
    return n;
}
function leerFormulario(formulario) {
    const datos = {};
    new FormData(formulario).forEach((valor, clave) => {
        datos[clave] = String(valor);
    });
    return datos;
}
function usuarioActual() {
    const u = sesion.obtener();
    if (!u)
        throw new Error("Inicia sesión para continuar.");
    return u;
}
// =====================================
// STATE: estados de la cita
// =====================================
function estadoCita(nombre) {
    if (nombre === "Pendiente")
        return new EstadoPendiente();
    if (nombre === "Aceptada")
        return new EstadoAceptada();
    if (nombre === "Rechazada")
        return new EstadoRechazada();
    if (nombre === "Completada")
        return new EstadoCompletada();
    throw new Error(`Estado de cita desconocido: ${nombre}`);
}
// =====================================
// OBSERVER: notificaciones
// =====================================
function notificar(idDueno, idVet, mascota, estado) {
    const guardar = (id) => (mensaje) => {
        api.guardarNotificacion(id, mensaje).catch((e) => console.warn("No se pudo guardar la notificación.", e));
    };
    const n = new Notificador();
    n.agregarObservador(new NotificacionDueno(guardar(idDueno)));
    n.agregarObservador(new NotificacionVeterinario(guardar(idVet)));
    const mensaje = estado
        ? `La cita de ${mascota} cambió a ${estado}.`
        : `Hay una nueva solicitud de cita para ${mascota}.`;
    n.notificar(mensaje);
}
// =====================================
// ÁRBOL DE SÍNTOMAS (state + strategy)
// =====================================
function siguientePregunta(arbol) {
    const p = arbol.obtenerPregunta();
    if (!p) {
        throw new Error("El árbol de síntomas ya terminó.");
    }
    return {
        Tipo_Respuesta: "Pregunta",
        Numero_Pregunta: p.numero,
        Total_Preguntas: ArbolSintomas.totalPreguntas,
        Pregunta: p.texto,
        Opciones: p.opciones.map((o, i) => ({ Numero_Opcion: i + 1, Texto_Opcion: o.texto })),
    };
}
async function empezarEvaluacion(idMascota) {
    const u = usuarioActual();
    await api.buscarMascotaDueno(idMascota, u.Id_Usuario);
    const arbol = new ArbolSintomas();
    evaluacion = { Id_Mascota: idMascota, Arbol: arbol };
    return siguientePregunta(arbol);
}
async function avanzarEvaluacion(numeroOpcion) {
    const ev = evaluacion;
    if (!ev) {
        throw new Error("Inicia primero el árbol de síntomas.");
    }
    ev.Arbol.responder(numeroOpcion);
    if (ev.Arbol.obtenerPregunta()) {
        return siguientePregunta(ev.Arbol);
    }
    const orientacion = motorSintomas.evaluar(ev.Arbol.obtenerPuntos());
    const sintomas = ev.Arbol.obtenerRespuestas().join(", ");
    const consulta = await api.insertarConsulta(ev.Id_Mascota, sintomas, orientacion.Gravedad);
    evaluacion = null;
    return {
        Id_Consulta_Akinator: consulta.Id_Consulta_Akinator,
        Id_Mascota: ev.Id_Mascota,
        Sintomas_Cap: sintomas,
        Resultado_Prel: orientacion.Gravedad,
        Puntos_Akinator: ev.Arbol.obtenerPuntos(),
        Texto_Recomendacion: orientacion.Texto_Recomendacion,
        Fecha_Consulta: new Date().toISOString(),
    };
}
// =====================================
// RENDER
// =====================================
async function renderizar() {
    const usuario = sesion.obtener();
    if (!usuario) {
        accionesCabecera.innerHTML = vistas.encabezado(null, modoOscuro, false, false, []);
        app.innerHTML = vistas.login(roles, modoAcceso, rolSeleccionado);
        return;
    }
    try {
        const notificaciones = await api.obtenerNotificaciones(usuario.Id_Usuario);
        accionesCabecera.innerHTML = vistas.encabezado(usuario, modoOscuro, perfilAbierto, notificacionesAbiertas, notificaciones);
        const esVet = usuario.Nombre_Rol === "Veterinario";
        let contenido;
        if (!esVet && vistaActual === "mascotas") {
            const [mascotas, especies] = await Promise.all([
                api.listarMascotas(usuario.Id_Usuario, false),
                api.obtenerEspecies(),
            ]);
            contenido = vistas.vistaMascotas(mascotas, especies);
        }
        else if (!esVet && vistaActual === "akinator") {
            const [mascotas, citas] = await Promise.all([
                api.listarMascotas(usuario.Id_Usuario, false),
                api.listarCitas(usuario.Id_Usuario, false),
            ]);
            for (const mensaje of mensajesChat) {
                if (mensaje.Tipo !== "resultado")
                    continue;
                const cita = citas.find((item) => item.Id_Consulta_Akinator === mensaje.Consulta.Id_Consulta_Akinator);
                mensaje.CitaId = cita?.Id_Cita ?? null;
                mensaje.Estado_Cita = cita?.Estado_Cita ?? "";
                mensaje.Fecha_Cita = cita?.Fecha_Propuesta ?? "";
            }
            contenido = vistas.vistaAkinator(mascotas, idMascotaChat, mensajesChat, progresoChat, escribiendo);
        }
        else if (!esVet && vistaActual === "agendar") {
            const mascotas = await api.listarMascotas(usuario.Id_Usuario, false);
            contenido = vistas.vistaAgendarCita(mascotas, motorRec.tiposDisponibles());
        }
        else {
            const filas = await api.listarCitas(usuario.Id_Usuario, esVet);
            const citas = filas.map((c) => ({
                ...c,
                Texto_Recomendacion: motorRec.recomendar(c.Tipo_Cita),
                Acciones_Disponibles: estadoCita(c.Estado_Cita).accionesDisponibles(),
            }));
            contenido = vistas.vistaCitas(citas, esVet);
        }
        app.innerHTML = `
      ${vistas.menu(usuario.Nombre_Rol, vistaActual)}
      <div class="contenido-vista">${contenido}</div>`;
        const chat = document.querySelector("#mensajes-chat");
        if (chat)
            chat.scrollTop = chat.scrollHeight;
    }
    catch (error) {
        manejarError(error);
    }
}
// --- Actualización en sitio del chat (sin reconstruir #app) ---
function esRelevante(nodo) {
    return (nodo.nodeType === Node.ELEMENT_NODE ||
        (nodo.nodeType === Node.TEXT_NODE && (nodo.nodeValue ?? "").trim() !== ""));
}
function sincronizarAtributos(actual, nuevo) {
    Array.from(actual.attributes).forEach((atributo) => {
        if (!nuevo.hasAttribute(atributo.name))
            actual.removeAttribute(atributo.name);
    });
    Array.from(nuevo.attributes).forEach((atributo) => {
        if (actual.getAttribute(atributo.name) !== atributo.value) {
            actual.setAttribute(atributo.name, atributo.value);
        }
    });
}
function sincronizarHijos(actual, nuevo) {
    const viejos = Array.from(actual.childNodes).filter(esRelevante);
    const nuevos = Array.from(nuevo.childNodes).filter(esRelevante);
    nuevos.forEach((hijoNuevo, indice) => {
        const hijoViejo = viejos[indice];
        if (!hijoViejo) {
            actual.appendChild(hijoNuevo);
        }
        else if (hijoViejo.nodeType === hijoNuevo.nodeType &&
            hijoViejo.nodeName === hijoNuevo.nodeName) {
            if (hijoViejo.nodeType === Node.TEXT_NODE) {
                if (hijoViejo.nodeValue !== hijoNuevo.nodeValue) {
                    hijoViejo.nodeValue = hijoNuevo.nodeValue;
                }
            }
            else {
                sincronizarAtributos(hijoViejo, hijoNuevo);
                sincronizarHijos(hijoViejo, hijoNuevo);
            }
        }
        else {
            actual.replaceChild(hijoNuevo, hijoViejo);
        }
    });
    viejos.slice(nuevos.length).forEach((nodo) => nodo.remove());
}
// Devuelve false si el chat no está montado (entonces se usa renderizar()).
function actualizarChat() {
    const usuario = sesion.obtener();
    const contenedor = document.querySelector("#mensajes-chat");
    const tarjeta = contenedor?.closest(".chat-tarjeta");
    if (!contenedor || !tarjeta || usuario?.Nombre_Rol !== "Dueño" || vistaActual !== "akinator") {
        return false;
    }
    const plantilla = document.createElement("template");
    plantilla.innerHTML = vistas.contenidoMensajes(mensajesChat, escribiendo);
    sincronizarHijos(contenedor, plantilla.content);
    const valorProgreso = tarjeta.querySelector(".chat-progreso-cabecera strong");
    if (valorProgreso)
        valorProgreso.textContent = `${progresoChat}%`;
    const barra = tarjeta.querySelector(".progreso-chat span");
    if (barra)
        barra.style.width = `${progresoChat}%`;
    const reinicio = tarjeta.querySelector(".reiniciar-chat");
    if (reinicio)
        reinicio.hidden = !idMascotaChat;
    const selector = tarjeta.querySelector("[data-mascota-chat]");
    if (selector && selector.value !== String(idMascotaChat)) {
        selector.value = String(idMascotaChat);
    }
    contenedor.scrollTop = contenedor.scrollHeight;
    return true;
}
async function refrescarChat() {
    if (!actualizarChat())
        await renderizar();
}
async function esperarEscritura(textoRespuesta, inicio) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
        return;
    const duracion = Math.min(1800, Math.max(650, textoRespuesta.length * 19 + Math.random() * 320));
    const restante = duracion - (performance.now() - inicio);
    if (restante > 0) {
        await new Promise((resolve) => setTimeout(resolve, restante));
    }
}
async function iniciarArbol(idMascota) {
    idMascotaChat = idMascota;
    mensajesChat = [];
    progresoChat = 0;
    evaluacion = null;
    escribiendo = Boolean(idMascota);
    await refrescarChat();
    if (!idMascota)
        return;
    try {
        const inicioEscritura = performance.now();
        const pregunta = await empezarEvaluacion(Number(idMascota));
        await esperarEscritura(pregunta.Pregunta, inicioEscritura);
        mensajesChat.push({
            Tipo: "bot",
            Texto: pregunta.Pregunta,
            Opciones: pregunta.Opciones,
        });
        escribiendo = false;
        await refrescarChat();
    }
    catch (error) {
        escribiendo = false;
        manejarError(error);
        await refrescarChat();
    }
}
async function responderArbol(numeroOpcion) {
    const ultimaPregunta = mensajesChat[mensajesChat.length - 1];
    if (!ultimaPregunta || ultimaPregunta.Tipo !== "bot" || !ultimaPregunta.Opciones.length) {
        return;
    }
    const opcion = ultimaPregunta.Opciones.find((item) => item.Numero_Opcion === numeroOpcion);
    if (!opcion)
        return;
    ultimaPregunta.Opciones = [];
    mensajesChat.push({ Tipo: "usuario", Texto: opcion.Texto_Opcion });
    escribiendo = true;
    await refrescarChat();
    try {
        const inicioEscritura = performance.now();
        const respuesta = await avanzarEvaluacion(numeroOpcion);
        const textoRespuesta = "Tipo_Respuesta" in respuesta ? respuesta.Pregunta : respuesta.Texto_Recomendacion;
        await esperarEscritura(textoRespuesta, inicioEscritura);
        if ("Tipo_Respuesta" in respuesta) {
            progresoChat = ((respuesta.Numero_Pregunta - 1) / respuesta.Total_Preguntas) * 100;
            mensajesChat.push({
                Tipo: "bot",
                Texto: respuesta.Pregunta,
                Opciones: respuesta.Opciones,
            });
        }
        else {
            progresoChat = 100;
            mensajesChat.push({
                Tipo: "resultado",
                Consulta: respuesta,
                CitaId: null,
                Estado_Cita: "",
                Fecha_Cita: "",
            });
        }
        escribiendo = false;
        await refrescarChat();
    }
    catch (error) {
        escribiendo = false;
        manejarError(error);
        await refrescarChat();
    }
}
// =====================================
// ACCIONES (antes eran rutas del servidor)
// =====================================
async function accionIniciarSesion(datos) {
    const email = texto(datos.Email_Usuario, "El correo", 100).toLowerCase();
    const usuario = await api.login(email, datos.Contrasena ?? "", rolSeleccionado);
    sesion.iniciar(usuario);
    vistaActual = usuario.Nombre_Rol === "Veterinario" ? "citas" : "mascotas";
    mostrarAviso("Sesión iniciada.");
}
async function accionRegistrarUsuario(datos) {
    const nombre = texto(datos.Nombre_Usuario, "El nombre", 100);
    const email = texto(datos.Email_Usuario, "El correo", 100).toLowerCase();
    const clave = datos.Contrasena ?? "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error("Ingresa un correo válido.");
    }
    if (clave.length < 8 || clave.length > 128) {
        throw new Error("La contraseña debe tener entre 8 y 128 caracteres.");
    }
    const rol = roles.find((r) => r.Nombre_Rol === rolSeleccionado);
    if (!rol) {
        throw new Error("El rol seleccionado no existe.");
    }
    const creado = await api.insertarUsuario(rol.Id_Rol, nombre, email, clave);
    // Factory: crea la entidad Usuario
    const entidad = EntidadFactory.crearUsuario(rol.Id_Rol, nombre, email, clave, creado.Id_Usuario);
    sesion.iniciar({
        Id_Usuario: entidad.getIdUsuario(),
        Nombre_Usuario: entidad.getNombreUsuario(),
        Email_Usuario: entidad.getEmailUsuario(),
        Nombre_Rol: rol.Nombre_Rol,
    });
    vistaActual = rol.Nombre_Rol === "Veterinario" ? "citas" : "mascotas";
    mostrarAviso("Cuenta creada.");
}
async function accionRegistrarMascota(datos) {
    const u = usuarioActual();
    const nombre = texto(datos.Nombre_Mascota, "El nombre de la mascota", 50);
    const especie = texto(datos.Nombre_Especie, "La especie", 50);
    const edad = Number(datos.Edad_Mascota);
    const peso = Number(datos.Peso_Mascota);
    if (!Number.isInteger(edad) || edad < 0 || edad > 100) {
        throw new Error("La edad de la mascota no es válida.");
    }
    if (!Number.isFinite(peso) || peso <= 0 || peso > 999.99) {
        throw new Error("El peso de la mascota no es válido.");
    }
    const especies = await api.obtenerEspecies();
    const esp = especies.find((e) => e.Nombre_Especie === especie);
    if (!esp) {
        throw new Error("La especie seleccionada no existe.");
    }
    // Command: registrar y poder deshacer
    const cmd = new RegistrarMascotaComando(esp.Id_Especie, especie, u.Id_Usuario, nombre, edad, peso);
    await comandos.ejecutar(TOKEN, cmd);
    mostrarAviso("Mascota guardada.");
}
async function accionAgendarCita(datos) {
    const u = usuarioActual();
    const idMascota = entero(datos.Id_Mascota, "La mascota");
    const idConsulta = datos.Id_Consulta_Akinator
        ? entero(datos.Id_Consulta_Akinator, "La evaluación")
        : null;
    const tipoCita = texto(datos.Tipo_Cita, "El tipo de cita", 50);
    const fecha = new Date(datos.Fecha_Propuesta ?? "");
    if (Number.isNaN(fecha.getTime())) {
        throw new Error("Selecciona una fecha y hora válidas.");
    }
    if (fecha <= new Date()) {
        throw new Error("Selecciona una fecha y hora futuras.");
    }
    if (fecha.getUTCMinutes() % 30 !== 0 || fecha.getUTCSeconds() !== 0 || fecha.getUTCMilliseconds() !== 0) {
        throw new Error("Selecciona un horario en intervalos de 30 minutos.");
    }
    if (!motorRec.tiposDisponibles().includes(tipoCita)) {
        throw new Error("El tipo de cita seleccionado no es válido.");
    }
    const mascota = await api.buscarMascotaDueno(idMascota, u.Id_Usuario);
    if (idConsulta !== null) {
        const q = await api.buscarConsulta(idConsulta, idMascota, u.Id_Usuario);
        if (q.Resultado_Prel !== "Grave") {
            throw new Error("El resultado no habilita una solicitud de cita desde el árbol.");
        }
    }
    const vet = await api.buscarVeterinario();
    // Command: agendar y poder deshacer
    const cmd = new AgendarCitaComando(u.Id_Usuario, vet.Id_Usuario, idMascota, idConsulta, tipoCita, fecha);
    await comandos.ejecutar(TOKEN, cmd);
    notificar(u.Id_Usuario, vet.Id_Usuario, mascota.Nombre_Mascota);
    return {
        cita: {
            Id_Cita: cmd.idElemento,
            Id_Consulta_Akinator: idConsulta,
            Estado_Cita: "Pendiente",
            Fecha_Propuesta: fecha.toISOString(),
        },
        recomendacion: motorRec.recomendar(tipoCita),
    };
}
async function accionCambiarEstado(idCitaTexto, nuevo) {
    const u = usuarioActual();
    const idCita = entero(idCitaTexto, "La cita");
    const cita = await api.buscarCitaVeterinario(idCita, u.Id_Usuario);
    // State: valida si la transición está permitida
    const siguiente = estadoCita(cita.Estado_Cita).transicionar(nuevo);
    if (siguiente.nombre === "Aceptada" && new Date(cita.Fecha_Propuesta).getTime() <= Date.now()) {
        throw new Error("No se puede aceptar una fecha que ya pasó.");
    }
    const cmd = new CambiarEstadoCitaComando(idCita, u.Id_Usuario, cita.Estado_Cita, siguiente.nombre);
    await comandos.ejecutar(TOKEN, cmd);
    notificar(cita.Id_Dueno, u.Id_Usuario, cita.Nombre_Mascota, siguiente.nombre);
    mostrarAviso(`Cita actualizada: ${siguiente.nombre.toLowerCase()}.`);
}
// =====================================
// EVENTOS
// =====================================
document.addEventListener("click", async (evento) => {
    const elemento = evento.target instanceof Element ? evento.target : null;
    if (!elemento)
        return;
    const opcionArbol = elemento.closest("[data-opcion]");
    if (opcionArbol) {
        await responderArbol(Number(opcionArbol.dataset.opcion));
        return;
    }
    const botonRol = elemento.closest("[data-rol]");
    if (botonRol) {
        rolSeleccionado = botonRol.dataset.rol ?? "";
        await renderizar();
        return;
    }
    const enlace = elemento.closest("[data-vista]");
    if (enlace) {
        vistaActual = enlace.dataset.vista ?? "mascotas";
        perfilAbierto = false;
        notificacionesAbiertas = false;
        await renderizar();
        return;
    }
    const botonEstado = elemento.closest("[data-estado][data-cita]");
    if (botonEstado) {
        try {
            await accionCambiarEstado(botonEstado.dataset.cita ?? "", botonEstado.dataset.estado ?? "");
            await renderizar();
        }
        catch (error) {
            manejarError(error);
        }
        return;
    }
    const boton = elemento.closest("[data-accion]");
    if (!boton)
        return;
    try {
        switch (boton.dataset.accion) {
            case "modo-login":
                modoAcceso = "login";
                await renderizar();
                break;
            case "modo-registro":
                modoAcceso = "registro";
                await renderizar();
                break;
            case "tema":
                modoOscuro = !modoOscuro;
                temaManual = modoOscuro ? "oscuro" : "claro";
                document.documentElement.dataset.tema = temaManual;
                try {
                    localStorage.setItem("verito-tema", temaManual);
                }
                catch (error) {
                    console.warn("No se pudo guardar la preferencia del tema.", error);
                }
                await renderizar();
                break;
            case "reiniciar-chat":
                await iniciarArbol(idMascotaChat);
                break;
            case "perfil":
                perfilAbierto = !perfilAbierto;
                notificacionesAbiertas = false;
                await renderizar();
                break;
            case "notificaciones":
                notificacionesAbiertas = !notificacionesAbiertas;
                perfilAbierto = false;
                await renderizar();
                break;
            case "cerrar-sesion":
                sesion.cerrar();
                comandos.limpiar(TOKEN);
                evaluacion = null;
                idMascotaChat = "";
                mensajesChat = [];
                vistaActual = "mascotas";
                rolSeleccionado = roles[0]?.Nombre_Rol ?? "";
                modoAcceso = "login";
                perfilAbierto = false;
                notificacionesAbiertas = false;
                await renderizar();
                break;
            case "deshacer": {
                const deshecho = await comandos.deshacerUltimo(TOKEN);
                mostrarAviso(deshecho ? "Se deshizo la última acción." : "No hay acciones para deshacer.", !deshecho);
                await renderizar();
                break;
            }
        }
    }
    catch (error) {
        manejarError(error);
    }
});
document.addEventListener("change", async (evento) => {
    const elemento = evento.target;
    if (elemento instanceof HTMLSelectElement && elemento.matches("[data-mascota-chat]")) {
        await iniciarArbol(elemento.value);
    }
});
document.addEventListener("submit", async (evento) => {
    const formulario = evento.target;
    if (!(formulario instanceof HTMLFormElement))
        return;
    evento.preventDefault();
    const datos = leerFormulario(formulario);
    try {
        const tipo = formulario.dataset.formulario;
        if (tipo === "login") {
            await accionIniciarSesion(datos);
        }
        else if (tipo === "registro") {
            await accionRegistrarUsuario(datos);
        }
        else if (tipo === "mascota") {
            await accionRegistrarMascota(datos);
            formulario.reset();
        }
        else if (tipo === "agendar-cita") {
            const { cita, recomendacion } = await accionAgendarCita(datos);
            formulario.reset();
            if (datos.Id_Consulta_Akinator) {
                for (const mensaje of mensajesChat) {
                    if (mensaje.Tipo === "resultado" &&
                        mensaje.Consulta.Id_Consulta_Akinator === cita.Id_Consulta_Akinator) {
                        mensaje.CitaId = cita.Id_Cita;
                        mensaje.Estado_Cita = cita.Estado_Cita;
                        mensaje.Fecha_Cita = cita.Fecha_Propuesta;
                    }
                }
                mostrarAviso("Solicitud enviada; está pendiente de aprobación.");
            }
            else {
                mostrarAviso(`Solicitud enviada. ${recomendacion}`);
            }
        }
        perfilAbierto = false;
        notificacionesAbiertas = false;
        await renderizar();
    }
    catch (error) {
        manejarError(error);
    }
});
preferenciaSistema.addEventListener("change", async (evento) => {
    if (temaManual)
        return;
    modoOscuro = evento.matches;
    document.documentElement.dataset.tema = modoOscuro ? "oscuro" : "claro";
    await renderizar();
});
// =====================================
// CARGA INICIAL
// =====================================
async function iniciarAplicacion() {
    try {
        roles = await api.obtenerRoles();
        rolSeleccionado = roles[0]?.Nombre_Rol ?? "";
        await renderizar();
    }
    catch (error) {
        manejarError(error);
    }
}
iniciarAplicacion();
