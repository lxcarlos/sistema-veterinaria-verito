// src/vistas.ts
import type {
  CitaFila,
  Especie,
  MascotaFila,
  Notificacion,
  Rol,
  UsuarioPublico,
} from "./api.js";
import type { AccionCita } from "./Patrones/state/EstadoCita.js";

// =====================================
// TIPOS
// =====================================

export interface CitaVista extends CitaFila {
  Texto_Recomendacion: string;
  Acciones_Disponibles: AccionCita[];
}

export interface OpcionChat {
  Numero_Opcion: number;
  Texto_Opcion: string;
}

export interface ResultadoConsulta {
  Id_Consulta_Akinator: number;
  Id_Mascota: number;
  Sintomas_Cap: string;
  Resultado_Prel: string;
  Puntos_Akinator: number;
  Texto_Recomendacion: string;
  Fecha_Consulta: string;
}

export type MensajeChat =
  | { Tipo: "usuario"; Texto: string }
  | { Tipo: "bot"; Texto: string; Opciones: OpcionChat[] }
  | {
      Tipo: "resultado";
      Consulta: ResultadoConsulta;
      CitaId: number | null;
      Estado_Cita: string;
      Fecha_Cita: string;
    };

// =====================================
// UTILIDADES
// =====================================

function escapar(valor: unknown): string {
  const caracteres: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return String(valor ?? "").replace(/[&<>"']/g, (caracter) => caracteres[caracter]);
}

function iniciales(nombre: string): string {
  return nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0].toUpperCase())
    .join("");
}

function formatoFecha(fecha: string): string {
  return new Date(fecha).toLocaleString("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function fechaMinimaLocal(): string {
  const intervalo = 30 * 60 * 1000;
  const fecha = new Date(Math.ceil(Date.now() / intervalo) * intervalo);
  fecha.setMinutes(fecha.getMinutes() - fecha.getTimezoneOffset());
  return fecha.toISOString().slice(0, 16);
}

function claseEstado(estado: string): string {
  return estado.toLowerCase().replace(/ /g, "-");
}

// =====================================
// ENCABEZADO
// =====================================

export function encabezado(
  usuario: UsuarioPublico | null,
  modoOscuro: boolean,
  perfilAbierto: boolean,
  notificacionesAbiertas: boolean,
  notificaciones: Notificacion[],
): string {
  const controlTema = `
    <div class="control-tema">
      <span class="etiqueta-tema">Modo oscuro</span>
      <button class="interruptor" type="button" role="switch"
        aria-checked="${modoOscuro}" aria-label="Cambiar modo oscuro"
        data-accion="tema">
        <span></span>
      </button>
    </div>`;
  if (!usuario) return controlTema;

  const listaNotificaciones = notificacionesAbiertas
    ? `<div class="menu-desplegable menu-notificaciones">
        <h3>Notificaciones</h3>
        ${
          notificaciones.length
            ? notificaciones
                .map(
                  (item) => `
                    <p class="notificacion-item">
                      ${escapar(item.Mensaje_Notificacion)}
                      <small>${formatoFecha(item.Fecha_Notificacion)}</small>
                    </p>`,
                )
                .join("")
            : '<p class="texto-secundario">No tienes notificaciones.</p>'
        }
      </div>`
    : "";
  const menuPerfil = perfilAbierto
    ? `<div class="menu-desplegable menu-perfil">
        <strong>${escapar(usuario.Nombre_Usuario)}</strong>
        <span>${escapar(usuario.Nombre_Rol)}</span>
        <button class="boton-texto" type="button" data-accion="cerrar-sesion">
          Cerrar sesión
        </button>
      </div>`
    : "";

  return `
    ${controlTema}
    <button class="boton-icono" type="button" aria-label="Deshacer última acción"
      title="Deshacer última acción" data-accion="deshacer">↶</button>
    <div class="contenedor-desplegable">
      <button class="boton-icono campana" type="button"
        aria-label="Notificaciones" aria-expanded="${notificacionesAbiertas}"
        data-accion="notificaciones">
        <svg class="icono-campana" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </svg>
        ${notificaciones.length ? '<span class="punto-notificacion"></span>' : ""}
      </button>
      ${listaNotificaciones}
    </div>
    <div class="contenedor-desplegable">
      <button class="perfil-resumen" type="button" data-accion="perfil"
        aria-expanded="${perfilAbierto}">
        <span class="avatar">${escapar(iniciales(usuario.Nombre_Usuario))}</span>
        <span class="perfil-resumen-texto">
          <strong>${escapar(usuario.Nombre_Usuario)}</strong>
          <small>${escapar(usuario.Nombre_Rol)}</small>
        </span>
      </button>
      ${menuPerfil}
    </div>`;
}

// =====================================
// LOGIN Y REGISTRO
// =====================================

export function login(roles: Rol[], modo: string, rolSeleccionado: string): string {
  const registro = modo === "registro";
  return `
    <section class="acceso-layout">
      <aside class="acceso-hero">
        <div class="hero-identidad">
          <span>VeterinariaVerito <small>ATENCIÓN VETERINARIA</small></span>
        </div>
        <div class="hero-mensaje">
          <p class="hero-sobrelinea"><span></span> Cuidado que empieza escuchando</p>
          <h2>Ellos no pueden decirlo.<br /><em>Nosotros te ayudamos</em><br />a entenderlo.</h2>
          <p class="hero-descripcion">
            Una forma más clara de acompañar la salud de tu mascota, desde la primera señal hasta su cita.
          </p>
          <div class="hero-beneficios">
            <span><b>01</b> Orientación por síntomas</span>
            <span><b>02</b> Seguimiento de citas</span>
          </div>
        </div>
        <div class="hero-ilustracion" aria-hidden="true">
          <div class="hero-anillo hero-anillo-uno"></div>
          <div class="hero-anillo hero-anillo-dos"></div>
          <div class="hero-punto hero-punto-uno"></div>
          <div class="hero-punto hero-punto-dos"></div>
          <div class="hero-mascota">
            <svg viewBox="0 0 220 220" fill="none">
              <path d="M66 79 48 36c-2-5 4-9 8-5l37 28m61 20 18-43c2-5-4-9-8-5l-37 28"
                stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M51 112c0-36 26-61 59-61s59 25 59 61v20c0 34-26 57-59 57s-59-23-59-57v-20Z"
                fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="8"/>
              <path d="M82 112h1m54 0h1" stroke="currentColor" stroke-width="12" stroke-linecap="round"/>
              <path d="m101 135 9 7 9-7m-9 7v11m-17-1c5 8 11 12 17 12s12-4 17-12"
                stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M31 143c-10-9-10-22 0-31 10 9 10 22 0 31Zm158 0c-10-9-10-22 0-31 10 9 10 22 0 31Z"
                fill="currentColor" fill-opacity=".78"/>
            </svg>
          </div>
          <div class="hero-nota hero-nota-superior">
            <span class="hero-nota-icono">✦</span>
            <span><strong>4 preguntas</strong><small>Un paso a la vez</small></span>
          </div>
          <div class="hero-nota hero-nota-inferior">
            <span class="hero-nota-pulso"></span>
            <span><strong>Siempre cerca</strong><small>Para quienes más quieres</small></span>
          </div>
          <span class="hero-destello hero-destello-uno">✳</span>
          <span class="hero-destello hero-destello-dos">✳</span>
        </div>
        <div class="hero-pie">
          <span>HECHO PARA CUIDAR MEJOR</span>
          <span>01 — 03</span>
        </div>
      </aside>

      <section class="tarjeta acceso">
        <div class="acceso-cabecera">
          <span class="acceso-icono">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"
                stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M8.5 12h2l1.2-2.5 1.6 5 1.1-2.5h1.1"
                stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </span>
          <p class="sobrelinea">Tu espacio Verito</p>
          <h1>${registro ? "Comencemos." : "Qué gusto verte."}</h1>
          <p class="texto-secundario">
            ${registro ? "Crea tu cuenta y cuidemos de tu mascota." : "Inicia sesión para continuar cuidando de quien más quieres."}
          </p>
        </div>
        <div class="pestanas" role="tablist" aria-label="Acceso">
          <button type="button" role="tab" aria-selected="${!registro}"
            class="${!registro ? "seleccionado" : ""}" data-accion="modo-login">
            Iniciar sesión
          </button>
          <button type="button" role="tab" aria-selected="${registro}"
            class="${registro ? "seleccionado" : ""}" data-accion="modo-registro">
            Crear cuenta
          </button>
        </div>
        <div class="segmentado" role="group" aria-label="Selecciona tu rol">
          ${roles
            .map(
              (rol) => `
                <button type="button"
                  class="${rol.Nombre_Rol === rolSeleccionado ? "seleccionado" : ""}"
                  aria-pressed="${rol.Nombre_Rol === rolSeleccionado}"
                  data-rol="${escapar(rol.Nombre_Rol)}">
                  ${rol.Nombre_Rol === "Dueño" ? "Dueño de mascota" : "Veterinario"}
                </button>`,
            )
            .join("")}
        </div>
        <form class="formulario" data-formulario="${registro ? "registro" : "login"}">
          ${
            registro
              ? `<label>Nombre completo
                  <input name="Nombre_Usuario" autocomplete="name" placeholder="Tu nombre" required />
                </label>`
              : ""
          }
          <label>Correo electrónico
            <input name="Email_Usuario" type="email" autocomplete="email"
              placeholder="nombre@correo.com" required />
          </label>
          <label>Contraseña
            <input name="Contrasena" type="password"
              autocomplete="${registro ? "new-password" : "current-password"}"
              placeholder="••••••••" minlength="${registro ? "8" : "1"}" required />
          </label>
          <button class="boton-principal" type="submit">
            <span>${registro ? "Crear mi cuenta" : "Entrar a mi espacio"}</span>
            <span aria-hidden="true">→</span>
          </button>
        </form>
        <p class="acceso-seguro"><span>♧</span> Tus datos y los de tu mascota se mantienen protegidos.</p>
      </section>
    </section>`;
}

// =====================================
// MENÚ
// =====================================

export function menu(rol: string, vistaActual: string): string {
  const enlaces =
    rol === "Veterinario"
      ? [{ vista: "citas", texto: "Citas" }]
      : [
          { vista: "mascotas", texto: "Mis mascotas" },
          { vista: "akinator", texto: "Chat" },
          { vista: "agendar", texto: "Solicitar cita" },
          { vista: "citas", texto: "Mis citas" },
        ];
  return `
    <nav class="menu-principal" aria-label="Navegación principal">
      ${enlaces
        .map(
          (enlace) => `
            <button type="button"
              class="${enlace.vista === vistaActual ? "activo" : ""}"
              data-vista="${enlace.vista}">
              ${enlace.texto}
            </button>`,
        )
        .join("")}
    </nav>`;
}

// =====================================
// MASCOTAS
// =====================================

export function vistaMascotas(mascotas: MascotaFila[], especies: Especie[]): string {
  return `
    <section class="encabezado-vista">
      <p class="sobrelinea">Tu familia</p>
      <h1>Mis mascotas</h1>
      <p class="texto-secundario">Registra tus mascotas y solicita sus citas.</p>
    </section>
    <section class="rejilla-mascotas">
      ${
        mascotas.length
          ? mascotas
              .map(
                (mascota) => `
                  <article class="tarjeta tarjeta-mascota"
                    data-especie="${escapar(mascota.Nombre_Especie)}">
                    <span class="icono-mascota" aria-hidden="true">✦</span>
                    <h2>${escapar(mascota.Nombre_Mascota)}</h2>
                    <p>${escapar(mascota.Nombre_Especie)}</p>
                    <div class="detalles-mascota">
                      <span>${escapar(mascota.Edad_Mascota)} años</span>
                      <span>${escapar(mascota.Peso_Mascota)} kg</span>
                    </div>
                  </article>`,
              )
              .join("")
          : '<p class="vacio">Aún no has agregado mascotas.</p>'
      }
    </section>
    <section class="tarjeta formulario-mascota">
      <h2>Agregar mascota</h2>
      <form class="formulario formulario-en-linea" data-formulario="mascota">
        <label>Nombre
          <input name="Nombre_Mascota" required maxlength="50" />
        </label>
        <label>Especie
          <select name="Nombre_Especie" required>
            <option value="">Selecciona una especie</option>
            ${especies
              .map(
                (especie) =>
                  `<option value="${escapar(especie.Nombre_Especie)}">${escapar(especie.Nombre_Especie)}</option>`,
              )
              .join("")}
          </select>
        </label>
        <label>Edad
          <input name="Edad_Mascota" type="number" min="0" max="100" required />
        </label>
        <label>Peso (kg)
          <input name="Peso_Mascota" type="number" min="0.1" step="0.1" required />
        </label>
        <button class="boton-principal" type="submit">Guardar mascota</button>
      </form>
    </section>`;
}

// =====================================
// AGENDAR CITA
// =====================================

export function vistaAgendarCita(mascotas: MascotaFila[], tiposCita: string[]): string {
  return `
    <section class="encabezado-vista">
      <p class="sobrelinea">Agenda</p>
      <h1>Solicitar cita</h1>
      <p class="texto-secundario">Elige una mascota, el tipo de cita y un horario.</p>
    </section>
    <section class="tarjeta tarjeta-formulario-cita">
      ${
        mascotas.length
          ? `<form class="formulario" data-formulario="agendar-cita">
              <label>Mascota
                <select name="Id_Mascota" required>
                  <option value="">Selecciona una mascota</option>
                  ${mascotas
                    .map(
                      (mascota) =>
                        `<option value="${mascota.Id_Mascota}">${escapar(mascota.Nombre_Mascota)} · ${escapar(mascota.Nombre_Especie)}</option>`,
                    )
                    .join("")}
                </select>
              </label>
              <label>Tipo de cita
                <select name="Tipo_Cita" required>
                  <option value="">Selecciona el tipo de cita</option>
                  ${tiposCita
                    .map(
                      (tipo) =>
                        `<option value="${escapar(tipo)}">${escapar(tipo)}</option>`,
                    )
                    .join("")}
                </select>
              </label>
              <label>Fecha y hora
                <input name="Fecha_Propuesta" type="datetime-local"
                  min="${fechaMinimaLocal()}" step="1800" required />
              </label>
              <button class="boton-principal" type="submit">Solicitar cita</button>
              <p class="texto-secundario">
                La cita queda pendiente hasta que un veterinario responda.
              </p>
            </form>`
          : `<p class="texto-secundario">Primero agrega una mascota para solicitar una cita.</p>
             <button class="boton-secundario" type="button" data-vista="mascotas">
               Ir a mis mascotas
             </button>`
      }
    </section>`;
}

// =====================================
// CHAT (ÁRBOL DE SÍNTOMAS)
// =====================================

function burbuja(mensaje: MensajeChat): string {
  if (mensaje.Tipo === "usuario") {
    return `<div class="fila-chat usuario"><div class="burbuja">${escapar(mensaje.Texto)}</div></div>`;
  }

  if (mensaje.Tipo === "resultado") {
    const gravedad = mensaje.Consulta.Resultado_Prel;
    const estadosActivos = ["Pendiente", "Aceptada", "Completada"];
    const citaActiva = estadosActivos.includes(mensaje.Estado_Cita);
    const solicitudCita =
      gravedad !== "Grave"
        ? `<p class="texto-secundario">
            Este prototipo permite solicitar una cita desde el chat cuando el resultado es grave.
          </p>`
        : citaActiva
          ? `<p>
              Solicitud ${escapar(mensaje.Estado_Cita.toLowerCase())}
              ${mensaje.Fecha_Cita ? `· ${formatoFecha(mensaje.Fecha_Cita)}` : ""}.
              ${mensaje.Estado_Cita === "Pendiente" ? "Espera la respuesta del veterinario." : ""}
            </p>
            <button class="boton-secundario" type="button" data-vista="citas">
              Ver mis citas
            </button>`
          : `<form class="formulario formulario-solicitud-cita"
              data-formulario="agendar-cita">
              <input type="hidden" name="Id_Mascota"
                value="${mensaje.Consulta.Id_Mascota}" />
              <input type="hidden" name="Id_Consulta_Akinator"
                value="${mensaje.Consulta.Id_Consulta_Akinator}" />
              <input type="hidden" name="Tipo_Cita" value="Consulta general" />
              <label>Fecha y hora que deseas solicitar
                <input name="Fecha_Propuesta" type="datetime-local"
                  min="${fechaMinimaLocal()}" step="1800" required />
              </label>
              <button class="boton-principal" type="submit">Solicitar cita</button>
              <p class="texto-secundario">
                La cita quedará pendiente hasta que un veterinario responda.
              </p>
            </form>
            <p class="texto-secundario">
              Si parece una emergencia, contacta directamente a una clínica; no esperes la respuesta de esta solicitud.
            </p>`;
    return `
      <div class="fila-chat bot">
        <article class="tarjeta-resultado gravedad-${claseEstado(gravedad)}">
          <p class="sobrelinea">Orientación del chat</p>
          <h2>Prioridad ${escapar(gravedad.toLowerCase())}</h2>
          <p>${escapar(mensaje.Consulta.Texto_Recomendacion)}</p>
          <p class="texto-secundario">
            Este prototipo no diagnostica. Sus preguntas y puntajes requieren validación veterinaria.
          </p>
          ${solicitudCita}
        </article>
      </div>`;
  }

  return `
    <div class="fila-chat bot${mensaje.Opciones.length ? " con-opciones" : ""}">
      <div class="burbuja">
        ${escapar(mensaje.Texto)}
      </div>
      ${
        mensaje.Opciones.length
          ? `<div class="opciones-chat">
              ${mensaje.Opciones.map(
                (opcion) => `
                  <button class="chip-opcion" type="button"
                    data-opcion="${opcion.Numero_Opcion}">
                    ${escapar(opcion.Texto_Opcion)}
                  </button>`,
              ).join("")}
            </div>`
          : ""
      }
    </div>`;
}

export function contenidoMensajes(mensajes: MensajeChat[], escribiendo: boolean): string {
  return `${
    mensajes.length
      ? mensajes.map(burbuja).join("")
      : '<p class="texto-secundario mensaje-inicial">Elige una mascota para comenzar.</p>'
  }${
    escribiendo
      ? '<div class="fila-chat bot"><div class="burbuja indicador-escribiendo" role="status" aria-label="Verito está escribiendo"><span></span><span></span><span></span></div></div>'
      : ""
  }`;
}

export function vistaAkinator(
  mascotas: MascotaFila[],
  idMascota: string | number,
  mensajes: MensajeChat[],
  progreso: number,
  escribiendo: boolean,
): string {
  return `
    <div class="vista-chat">
      <section class="encabezado-vista encabezado-chat">
        <p class="sobrelinea">Chat · Orientación inicial</p>
        <h1>¿Qué le pasa a tu <span>mascota?</span></h1>
        <p class="texto-secundario">
          Responde unas preguntas y Verito te orienta.
        </p>
      </section>
      <section class="tarjeta chat-tarjeta">
        <div class="chat-cabecera">
          <div class="chat-identidad">
            <span class="chat-avatar" aria-hidden="true">🐾</span>
            <span class="chat-identidad-texto">
              <strong>Verito</strong>
              <small>
                <span class="chat-presencia" aria-hidden="true"></span>
                Pre-triage veterinario
              </small>
            </span>
          </div>
          <label class="selector-mascota">
            <span>¿Para cuál mascota es la consulta?</span>
            <select data-mascota-chat>
              <option value="">Selecciona una mascota</option>
              ${mascotas
                .map(
                  (mascota) => `
                    <option value="${mascota.Id_Mascota}"
                      ${Number(idMascota) === mascota.Id_Mascota ? "selected" : ""}>
                      ${escapar(mascota.Nombre_Mascota)} · ${escapar(mascota.Nombre_Especie)}
                    </option>`,
                )
                .join("")}
            </select>
          </label>
        </div>
        <div class="chat-progreso-cabecera">
          <span>Progreso de orientación</span>
          <strong>${progreso}%</strong>
        </div>
        <div class="progreso-chat" aria-label="Progreso del chat">
          <span style="width: ${progreso}%"></span>
        </div>
        <div class="mensajes-chat" id="mensajes-chat" aria-live="polite">
          ${contenidoMensajes(mensajes, escribiendo)}
        </div>
        <button class="boton-texto reiniciar-chat" type="button"
          data-accion="reiniciar-chat" ${idMascota ? "" : "hidden"}>Reiniciar chat</button>
      </section>
    </div>`;
}

// =====================================
// CITAS
// =====================================

export function vistaCitas(citas: CitaVista[], esVeterinario: boolean): string {
  return `
    <section class="encabezado-vista">
      <p class="sobrelinea">${esVeterinario ? "Agenda clínica" : "Seguimiento"}</p>
      <h1>${esVeterinario ? "Citas" : "Mis citas"}</h1>
      <p class="texto-secundario">
        ${esVeterinario ? "Revisa las solicitudes y actualiza su estado." : "Consulta tus solicitudes de cita."}
      </p>
    </section>
    <section class="lista-citas">
      ${
        citas.length
          ? citas
              .map(
                (cita) => `
                  <article class="tarjeta tarjeta-cita">
                    <div class="cita-cabecera">
                      <div>
                        <h2>${escapar(cita.Nombre_Mascota)}</h2>
                        <p>${escapar(cita.Nombre_Especie)} · ${formatoFecha(cita.Fecha_Propuesta)}</p>
                        <p>${escapar(cita.Tipo_Cita)}</p>
                        <p>${escapar(cita.Texto_Recomendacion)}</p>
                        ${
                          esVeterinario && cita.Resultado_Prel
                            ? `<p>Prioridad orientativa del chat: ${escapar(cita.Resultado_Prel)}</p>
                               <p>Respuestas: ${escapar(cita.Sintomas_Cap)}</p>`
                            : ""
                        }
                        ${esVeterinario ? `<p>Dueño: ${escapar(cita.Nombre_Usuario)}</p>` : ""}
                      </div>
                      <span class="estado estado-${claseEstado(cita.Estado_Cita)}">
                        ${escapar(cita.Estado_Cita)}
                      </span>
                    </div>
                    ${
                      esVeterinario
                        ? `<div class="acciones-cita">
                            ${cita.Acciones_Disponibles.map(
                              (accion) => `
                                <button class="${accion.Estilo_Accion === "secundario" ? "boton-secundario" : "boton-principal"}"
                                  type="button" data-estado="${escapar(accion.Estado_Cita)}"
                                  data-cita="${cita.Id_Cita}">
                                  ${escapar(accion.Texto_Accion)}
                                </button>`,
                            ).join("")}
                          </div>`
                        : ""
                    }
                  </article>`,
              )
              .join("")
          : '<p class="vacio">Todavía no hay citas para mostrar.</p>'
      }
    </section>`;
}