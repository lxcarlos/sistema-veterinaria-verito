import "dotenv/config";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import path from "node:path";
import cors from "cors";
import express, { type Request, type Response } from "express";
import { AgendarCitaComando } from "./Patrones/command/AgendarCitaComando";
import { CambiarEstadoCitaComando } from "./Patrones/command/CambiarEstadoCitaComando";
import { GestorComandos } from "./Patrones/command/GestorComandos";
import { RegistrarMascotaComando } from "./Patrones/command/RegistrarMascotaComando";
import { EntidadFactory } from "./Patrones/factory/EntidadFactory";
import { NotificacionDueno } from "./Patrones/observer/NotificacionDueno";
import { NotificacionVeterinario } from "./Patrones/observer/NotificacionVeterinario";
import { Notificador } from "./Patrones/observer/Notificador";
import { ConexionBaseDatos } from "./Patrones/singleton/ConexionBaseDatos";
import { EstadoAceptada } from "./Patrones/state/EstadoAceptada";
import { EstadoCompletada } from "./Patrones/state/EstadoCompletada";
import { EstadoPendiente } from "./Patrones/state/EstadoPendiente";
import { EstadoRechazada } from "./Patrones/state/EstadoRechazada";
import type { EstadoCita } from "./Patrones/state/EstadoCita";
import { ArbolSintomas } from "./Patrones/state/ArbolSintomas";
import { MotorRecomendaciones } from "./Patrones/strategy/MotorRecomendaciones";
import { MotorOrientacionSintomas } from "./Patrones/strategy/MotorOrientacionSintomas";

/*codigo normal*/
type Rol = "Dueño" | "Veterinario";

interface UsuarioPublico {
  Id_Usuario: number;
  Nombre_Usuario: string;
  Email_Usuario: string;
  Nombre_Rol: Rol;
}

class ErrorHttp extends Error {
  public estado: number;

  constructor(estado: number, mensaje: string) {
    super(mensaje);
    this.estado = estado;
  }
}

const app = express();
const db = ConexionBaseDatos.getInstancia();
const comandos = new GestorComandos();
const motorRec = new MotorRecomendaciones();
const motorSintomas = new MotorOrientacionSintomas();
const COOKIE = "verito_session";
const sesiones = new Map<string, UsuarioPublico>();
const evaluaciones = new Map<string, { Id_Mascota: number; Arbol: ArbolSintomas }>();
const notificaciones = new Map<number, { Id_Notificacion: number; Mensaje_Notificacion: string; Fecha_Notificacion: string }[]>();
let seqNotif = 1;

app.use(cors({ origin: process.env.APP_ORIGIN ?? "http://localhost:5500", credentials: true }));
app.use(express.json({ limit: "100kb" }));

function texto(v: unknown, campo: string, max: number): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) {
    throw new ErrorHttp(400, `${campo} es obligatorio y no debe exceder ${max} caracteres.`);
  }
  return v.trim();
}

function entero(v: unknown, campo: string): number {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 1) {
    throw new ErrorHttp(400, `${campo} debe ser un entero positivo.`);
  }
  return n;
}

function leerSesion(req: Request) {
  const par = req.headers.cookie?.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  const token = par?.slice(COOKIE.length + 1);
  const usuario = token ? sesiones.get(token) : undefined;
  return token && usuario ? { token, usuario } : null;
}

function exigir(req: Request, rol?: Rol) {
  const s = leerSesion(req);
  if (!s) {
    throw new ErrorHttp(401, "Inicia sesión para continuar.");
  }
  if (rol && s.usuario.Nombre_Rol !== rol) {
    throw new ErrorHttp(403, "No tienes permiso para realizar esta acción.");
  }
  return s;
}

function derivar(pass: string, sal: string): Promise<Buffer> {
  return new Promise((ok, err) => {
    scrypt(pass, sal, 64, (e, k) => {
      if (e) {
        err(e);
      } else {
        ok(k);
      }
    });
  });
}

async function verificarClave(pass: string, hash: string): Promise<boolean> {
  if (hash.startsWith("scrypt$")) {
    const partes = hash.split("$");
    const sal = partes[1];
    const guardada = partes[2];
    if (!sal || !guardada) {
      return false;
    }
    const a = Buffer.from(guardada, "hex");
    const b = await derivar(pass, sal);
    return a.length === b.length && timingSafeEqual(a, b);
  }
  const a = Buffer.from(hash);
  const b = Buffer.from(pass);
  return a.length === b.length && timingSafeEqual(a, b);
}

function estadoCita(nombre: string): EstadoCita {
  if (nombre === "Pendiente") return new EstadoPendiente();
  if (nombre === "Aceptada") return new EstadoAceptada();
  if (nombre === "Rechazada") return new EstadoRechazada();
  if (nombre === "Completada") return new EstadoCompletada();
  throw new Error(`Estado de cita desconocido: ${nombre}`);
}

function notificar(idDueno: number, idVet: number, mascota: string, estado?: string): void {
  const push = (id: number, msg: string) => {
    const actual = notificaciones.get(id) ?? [];
    const nueva = {
      Id_Notificacion: seqNotif++,
      Mensaje_Notificacion: msg,
      Fecha_Notificacion: new Date().toISOString(),
    };
    notificaciones.set(id, [nueva, ...actual].slice(0, 20));
  };
  const n = new Notificador();
  n.agregarObservador(new NotificacionDueno((m) => push(idDueno, m)));
  n.agregarObservador(new NotificacionVeterinario((m) => push(idVet, m)));
  const mensaje = estado ? `La cita de ${mascota} cambió a ${estado}.` : `Hay una nueva solicitud de cita para ${mascota}.`;
  n.notificar(mensaje);
}

function serializarPregunta(arbol: ArbolSintomas) {
  const p = arbol.obtenerPregunta();
  if (!p) {
    throw new ErrorHttp(400, "El árbol de síntomas ya terminó.");
  }
  return {
    Tipo_Respuesta: "Pregunta",
    Numero_Pregunta: p.numero,
    Total_Preguntas: ArbolSintomas.totalPreguntas,
    Pregunta: p.texto,
    Opciones: p.opciones.map((o, i) => ({ Numero_Opcion: i + 1, Texto_Opcion: o.texto })),
  };
}

app.get("/api/roles", async (_req, res) => {
  res.json(await sqlObtenerRoles());
});

app.get("/api/especies", async (_req, res) => {
  res.json(await sqlObtenerEspecies());
});

app.get("/api/tipos-cita", (_req, res) => {
  res.json(motorRec.tiposDisponibles());
});

app.get("/api/usuarios/actual", (req, res) => {
  res.json(leerSesion(req)?.usuario ?? null);
});

app.post("/api/usuarios", async (req, res) => {
  const nombre = texto(req.body?.nombre, "El nombre", 100);
  const email = texto(req.body?.email, "El correo", 100).toLowerCase();
  const pass = typeof req.body?.password === "string" ? req.body.password : "";
  const rolNombre = texto(req.body?.nombreRol, "El rol", 50);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ErrorHttp(400, "Ingresa un correo válido.");
  }
  if (pass.length < 8 || pass.length > 128) {
    throw new ErrorHttp(400, "La contraseña debe tener entre 8 y 128 caracteres.");
  }

  const rol = await sqlBuscarRol(rolNombre);
  if (!rol) {
    throw new ErrorHttp(400, "El rol seleccionado no existe.");
  }

  let creados: { Id_Usuario: number }[];
  try {
    creados = await sqlInsertarUsuario(rol.Id_Rol, nombre, email, pass);
  } catch (e: any) {
    if (e?.number === 2627 || e?.number === 2601) {
      throw new ErrorHttp(409, "Ese correo ya está registrado.");
    }
    throw e;
  }

  const ent = EntidadFactory.crearUsuario(rol.Id_Rol, nombre, email, pass, creados[0].Id_Usuario);
  const usuario: UsuarioPublico = {
    Id_Usuario: ent.getIdUsuario(),
    Nombre_Usuario: ent.getNombreUsuario(),
    Email_Usuario: ent.getEmailUsuario(),
    Nombre_Rol: rol.Nombre_Rol,
  };
  const token = randomBytes(32).toString("hex");
  sesiones.set(token, usuario);
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
  res.status(201).json(usuario);
});

app.post("/api/sesion", async (req, res) => {
  const email = texto(req.body?.email, "El correo", 100).toLowerCase();
  const pass = typeof req.body?.password === "string" ? req.body.password : "";
  const rol = texto(req.body?.nombreRol, "El rol", 50);

  const u = await sqlBuscarUsuarioLogin(email);
  if (!u || u.Nombre_Rol !== rol || !(await verificarClave(pass, u.Password_Hash))) {
    throw new ErrorHttp(401, "Revisa el correo, la contraseña y el rol.");
  }

  const usuario: UsuarioPublico = {
    Id_Usuario: u.Id_Usuario,
    Nombre_Usuario: u.Nombre_Usuario,
    Email_Usuario: u.Email_Usuario,
    Nombre_Rol: u.Nombre_Rol,
  };
  const token = randomBytes(32).toString("hex");
  sesiones.set(token, usuario);
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
  res.json(usuario);
});

app.delete("/api/sesion", (req, res) => {
  const s = leerSesion(req);
  if (s) {
    sesiones.delete(s.token);
    evaluaciones.delete(s.token);
    comandos.limpiar(s.token);
  }
  res.setHeader("Set-Cookie", `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`).json({ Cerrada: true });
});

app.post("/api/akinator/iniciar", async (req, res) => {
  const s = exigir(req, "Dueño");
  const idMascota = entero(req.body?.Id_Mascota, "La mascota");
  const m = await sqlBuscarMascotaDueno(idMascota, s.usuario.Id_Usuario);
  if (!m) {
    throw new ErrorHttp(404, "No se encontró una mascota tuya con ese ID.");
  }
  const arbol = new ArbolSintomas();
  evaluaciones.set(s.token, { Id_Mascota: idMascota, Arbol: arbol });
  res.json(serializarPregunta(arbol));
});

app.post("/api/akinator/responder", async (req, res) => {
  const s = exigir(req, "Dueño");
  const ev = evaluaciones.get(s.token);
  if (!ev) {
    throw new ErrorHttp(400, "Inicia primero el árbol de síntomas.");
  }
  const opcion = Number(req.body?.Numero_Opcion);
  if (!Number.isInteger(opcion)) {
    throw new ErrorHttp(400, "Selecciona una opción de respuesta válida.");
  }
  try {
    ev.Arbol.responder(opcion);
  } catch (e) {
    if (e instanceof RangeError) {
      throw new ErrorHttp(400, e.message);
    }
    throw e;
  }
  if (ev.Arbol.obtenerPregunta()) {
    return res.json(serializarPregunta(ev.Arbol));
  }

  const orientacion = motorSintomas.evaluar(ev.Arbol.obtenerPuntos());
  const sintomas = ev.Arbol.obtenerRespuestas().join(", ");
  const consulta = await sqlGuardarConsultaAkinator(ev.Id_Mascota, sintomas, orientacion.Gravedad);
  if (!consulta) {
    throw new Error("No se pudo guardar el resultado del árbol.");
  }
  evaluaciones.delete(s.token);
  res.json({
    Tipo_Respuesta: "Resultado",
    Id_Consulta_Akinator: consulta.Id_Consulta_Akinator,
    Id_Mascota: ev.Id_Mascota,
    Sintomas_Cap: sintomas,
    Resultado_Prel: orientacion.Gravedad,
    Puntos_Akinator: ev.Arbol.obtenerPuntos(),
    Texto_Recomendacion: orientacion.Texto_Recomendacion,
    Fecha_Consulta: new Date().toISOString(),
  });
});

app.get("/api/mascotas", async (req, res) => {
  const s = exigir(req);
  res.json(await sqlListarMascotas(s.usuario.Nombre_Rol === "Veterinario", s.usuario.Id_Usuario));
});

app.post("/api/mascotas", async (req, res) => {
  const s = exigir(req, "Dueño");
  const nombre = texto(req.body?.Nombre_Mascota, "El nombre de la mascota", 50);
  const especie = texto(req.body?.Nombre_Especie, "La especie", 50);
  const edad = Number(req.body?.Edad_Mascota);
  const peso = Number(req.body?.Peso_Mascota);

  if (!Number.isInteger(edad) || edad < 0 || edad > 100) {
    throw new ErrorHttp(400, "La edad de la mascota no es válida.");
  }
  if (!Number.isFinite(peso) || peso <= 0 || peso > 999.99) {
    throw new ErrorHttp(400, "El peso de la mascota no es válido.");
  }

  const esp = await sqlBuscarEspecie(especie);
  if (!esp) {
    throw new ErrorHttp(400, "La especie seleccionada no existe.");
  }

  const cmd = new RegistrarMascotaComando(
    esp.Id_Especie,
    especie,
    s.usuario.Id_Usuario,
    nombre,
    edad,
    peso
  );
  await comandos.ejecutar(s.token, cmd);
  res.status(201).json(cmd.mascotaCreada);
});

app.get("/api/citas", async (req, res) => {
  const s = exigir(req);
  const filas = await sqlListarCitas(s.usuario.Nombre_Rol === "Veterinario", s.usuario.Id_Usuario);
  res.json(
    filas.map((c: any) => ({
      ...c,
      Texto_Recomendacion: motorRec.recomendar(c.Tipo_Cita),
      Acciones_Disponibles: estadoCita(c.Estado_Cita).accionesDisponibles(),
    }))
  );
});

app.post("/api/citas", async (req, res) => {
  const s = exigir(req, "Dueño");
  const idMascota = entero(req.body?.Id_Mascota, "La mascota");
  const rawCons = req.body?.Id_Consulta_Akinator;
  const idConsulta = rawCons === undefined || rawCons === null || rawCons === "" ? null : entero(rawCons, "La evaluación");
  const tipoCita = texto(req.body?.Tipo_Cita, "El tipo de cita", 50);
  const fecha = new Date(typeof req.body?.Fecha_Propuesta === "string" ? req.body.Fecha_Propuesta : NaN);

  if (Number.isNaN(fecha.getTime()) || fecha <= new Date()) {
    throw new ErrorHttp(400, "Selecciona una fecha y hora futuras.");
  }
  if (fecha.getUTCMinutes() % 30 !== 0 || fecha.getUTCSeconds() !== 0 || fecha.getUTCMilliseconds() !== 0) {
    throw new ErrorHttp(400, "Selecciona un horario en intervalos de 30 minutos.");
  }
  if (!motorRec.tiposDisponibles().includes(tipoCita as never)) {
    throw new ErrorHttp(400, "El tipo de cita seleccionado no es válido.");
  }

  const mascota = await sqlBuscarNombreMascotaDueno(idMascota, s.usuario.Id_Usuario);
  if (!mascota) {
    throw new ErrorHttp(404, "No se encontró una mascota tuya con ese ID.");
  }

  if (idConsulta !== null) {
    const q = await sqlBuscarConsultaAkinator(idConsulta, idMascota, s.usuario.Id_Usuario);
    if (!q) {
      throw new ErrorHttp(404, "No se encontró una evaluación de esa mascota.");
    }
    if (q.Resultado_Prel !== "Grave") {
      throw new ErrorHttp(409, "El resultado no habilita una solicitud de cita desde el árbol.");
    }
  }

  const vet = await sqlBuscarVeterinario();
  if (!vet) {
    throw new ErrorHttp(409, "Todavía no hay un veterinario registrado para recibir solicitudes.");
  }

  const cmd = new AgendarCitaComando(
    s.usuario.Id_Usuario,
    vet.Id_Usuario,
    idMascota,
    idConsulta,
    tipoCita,
    fecha
  );
  await comandos.ejecutar(s.token, cmd);

  notificar(s.usuario.Id_Usuario, vet.Id_Usuario, mascota.Nombre_Mascota);
  res.status(201).json({
    Id_Cita: cmd.idElemento,
    Id_Consulta_Akinator: idConsulta,
    Id_Mascota: idMascota,
    Nombre_Mascota: mascota.Nombre_Mascota,
    Tipo_Cita: tipoCita,
    Fecha_Propuesta: fecha.toISOString(),
    Estado_Cita: "Pendiente",
    Texto_Recomendacion: motorRec.recomendar(tipoCita),
  });
});

app.patch("/api/citas/:idCita/estado", async (req, res) => {
  const s = exigir(req, "Veterinario");
  const idCita = entero(req.params.idCita, "La cita");
  const nuevo = texto(req.body?.Estado_Cita, "El estado", 30);

  const cita = await sqlBuscarCitaVeterinario(idCita, s.usuario.Id_Usuario);
  if (!cita) {
    throw new ErrorHttp(404, "No se encontró una solicitud asignada a ti.");
  }

  let sig: EstadoCita;
  try {
    sig = estadoCita(cita.Estado_Cita).transicionar(nuevo);
  } catch (e: any) {
    if (e?.message?.includes("no está permitida")) {
      throw new ErrorHttp(409, e.message);
    }
    throw e;
  }

  if (sig.nombre === "Aceptada" && new Date(cita.Fecha_Propuesta).getTime() <= Date.now()) {
    throw new ErrorHttp(409, "No se puede aceptar una fecha que ya pasó.");
  }

  const cmd = new CambiarEstadoCitaComando(
    idCita,
    s.usuario.Id_Usuario,
    cita.Estado_Cita,
    sig.nombre
  );
  await comandos.ejecutar(s.token, cmd);

  notificar(cita.Id_Dueno, s.usuario.Id_Usuario, cita.Nombre_Mascota, sig.nombre);
  res.json({ Id_Cita: idCita, Estado_Cita: sig.nombre });
});

app.post("/api/acciones/deshacer", async (req, res) => {
  const cmd = await comandos.deshacerUltimo(exigir(req).token);
  res.json(cmd ? { Deshecha: true, Tipo_Accion: cmd.tipoAccion, Id_Elemento: cmd.idElemento } : { Deshecha: false });
});

app.get("/api/notificaciones", (req, res) => {
  res.json(notificaciones.get(exigir(req).usuario.Id_Usuario) ?? []);
});

app.use(express.static(path.resolve(process.cwd(), "web")));

app.use((err: unknown, _req: Request, res: Response, _next: any) => {
  if (err instanceof ErrorHttp) {
    return res.status(err.estado).json({ error: err.message });
  }
  const anyErr = err as any;
  if (typeof anyErr?.estado === "number") {
    return res.status(anyErr.estado).json({ error: anyErr.message });
  }
  console.error("Error en el servidor:", err);
  res.status(500).json({ error: "Error interno del servidor; revisa la consola." });
});

db.conectar()
  .then(() =>
    app.listen(Number(process.env.PORT ?? 3001), () =>
      console.log(`Sistema disponible en http://localhost:${process.env.PORT ?? 3001}`)
    )
  )
  .catch((e) => {
    console.error("No se pudo iniciar el servidor:", e);
    process.exitCode = 1;
  });

/*codigo sql*/
async function sqlObtenerRoles() {
  return db.consultar("SELECT PK_ID_Rol AS Id_Rol, Nombre_Rol FROM Roles ORDER BY PK_ID_Rol");
}

async function sqlObtenerEspecies() {
  return db.consultar("SELECT PK_ID_Especie AS Id_Especie, Nombre_Especie FROM Especies ORDER BY Nombre_Especie");
}

async function sqlBuscarRol(rolNombre: string) {
  const filas = await db.consultar<{ Id_Rol: number; Nombre_Rol: Rol }>(
    "SELECT PK_ID_Rol AS Id_Rol, Nombre_Rol FROM Roles WHERE Nombre_Rol = @r",
    { r: rolNombre }
  );
  return filas[0];
}

async function sqlInsertarUsuario(idRol: number, nombre: string, email: string, pass: string) {
  return db.consultar<{ Id_Usuario: number }>(
    "INSERT INTO Usuarios (FK_ID_Rol, Nombre_Usuario, Email_Usuario, Password_Hash) OUTPUT INSERTED.PK_ID_Usuario AS Id_Usuario VALUES (@r, @n, @e, @p)",
    { r: idRol, n: nombre, e: email, p: pass }
  );
}

async function sqlBuscarUsuarioLogin(email: string) {
  const filas = await db.consultar<UsuarioPublico & { Password_Hash: string }>(
    "SELECT u.PK_ID_Usuario AS Id_Usuario, u.Nombre_Usuario, u.Email_Usuario, r.Nombre_Rol, u.Password_Hash FROM Usuarios u INNER JOIN Roles r ON r.PK_ID_Rol = u.FK_ID_Rol WHERE LOWER(u.Email_Usuario) = @e",
    { e: email }
  );
  return filas[0];
}

async function sqlBuscarMascotaDueno(idMascota: number, idUsuario: number) {
  const filas = await db.consultar(
    "SELECT PK_ID_Mascota FROM Mascotas WHERE PK_ID_Mascota = @m AND FK_ID_Usuario = @u",
    { m: idMascota, u: idUsuario }
  );
  return filas[0];
}

async function sqlGuardarConsultaAkinator(idMascota: number, sintomas: string, gravedad: string) {
  const filas = await db.consultar<{ Id_Consulta_Akinator: number }>(
    "INSERT INTO Consultas_Akinator (FK_ID_Mascota, Sintomas_Cap, Resultado_Prel) OUTPUT INSERTED.PK_ID_Consulta AS Id_Consulta_Akinator VALUES (@m, @s, @r)",
    { m: idMascota, s: sintomas, r: gravedad }
  );
  return filas[0];
}

async function sqlListarMascotas(esVet: boolean, idUsuario: number) {
  return db.consultar(
    "SELECT m.PK_ID_Mascota AS Id_Mascota, m.Nombre_Mascota, e.Nombre_Especie, m.Edad_Mascota, m.Peso_Mascota FROM Mascotas m INNER JOIN Especies e ON e.PK_ID_Especie = m.FK_ID_Especie WHERE (@vet = 1 OR m.FK_ID_Usuario = @u) ORDER BY m.Nombre_Mascota",
    { vet: esVet ? 1 : 0, u: idUsuario }
  );
}

async function sqlBuscarEspecie(especie: string) {
  const filas = await db.consultar<{ Id_Especie: number }>(
    "SELECT PK_ID_Especie AS Id_Especie FROM Especies WHERE Nombre_Especie = @n",
    { n: especie }
  );
  return filas[0];
}

async function sqlListarCitas(esVet: boolean, idUsuario: number) {
  return db.consultar<any>(
    `SELECT c.PK_ID_Cita AS Id_Cita, c.FK_ID_Consulta AS Id_Consulta_Akinator, m.PK_ID_Mascota AS Id_Mascota, m.Nombre_Mascota, e.Nombre_Especie,
     dueno.Nombre_Usuario, dueno.Email_Usuario, c.Tipo_Cita, c.Fecha_Propuesta, c.Estado_Cita, q.Resultado_Prel, q.Sintomas_Cap
     FROM Citas c INNER JOIN Mascotas m ON m.PK_ID_Mascota = c.FK_ID_Mascota INNER JOIN Especies e ON e.PK_ID_Especie = m.FK_ID_Especie
     INNER JOIN Usuarios dueno ON dueno.PK_ID_Usuario = m.FK_ID_Usuario LEFT JOIN Consultas_Akinator q ON q.PK_ID_Consulta = c.FK_ID_Consulta
     WHERE (@vet = 1 AND c.FK_ID_Usuario = @u) OR (@vet = 0 AND m.FK_ID_Usuario = @u) ORDER BY c.Fecha_Propuesta DESC`,
    { vet: esVet ? 1 : 0, u: idUsuario }
  );
}

async function sqlBuscarNombreMascotaDueno(idMascota: number, idUsuario: number) {
  const filas = await db.consultar<{ Nombre_Mascota: string }>(
    "SELECT Nombre_Mascota FROM Mascotas WHERE PK_ID_Mascota = @m AND FK_ID_Usuario = @u",
    { m: idMascota, u: idUsuario }
  );
  return filas[0];
}

async function sqlBuscarConsultaAkinator(idConsulta: number, idMascota: number, idUsuario: number) {
  const filas = await db.consultar<{ Resultado_Prel: string }>(
    "SELECT q.Resultado_Prel FROM Consultas_Akinator q INNER JOIN Mascotas m ON m.PK_ID_Mascota = q.FK_ID_Mascota WHERE q.PK_ID_Consulta = @q AND q.FK_ID_Mascota = @m AND m.FK_ID_Usuario = @u",
    { q: idConsulta, m: idMascota, u: idUsuario }
  );
  return filas[0];
}

async function sqlBuscarVeterinario() {
  const filas = await db.consultar<{ Id_Usuario: number }>(
    "SELECT TOP (1) u.PK_ID_Usuario AS Id_Usuario FROM Usuarios u INNER JOIN Roles r ON r.PK_ID_Rol = u.FK_ID_Rol WHERE r.Nombre_Rol = 'Veterinario' ORDER BY u.PK_ID_Usuario"
  );
  return filas[0];
}

async function sqlBuscarCitaVeterinario(idCita: number, idVet: number) {
  const filas = await db.consultar<{ Estado_Cita: string; Fecha_Propuesta: Date; Id_Dueno: number; Nombre_Mascota: string }>(
    "SELECT c.Estado_Cita, c.Fecha_Propuesta, m.FK_ID_Usuario AS Id_Dueno, m.Nombre_Mascota FROM Citas c INNER JOIN Mascotas m ON m.PK_ID_Mascota = c.FK_ID_Mascota WHERE c.PK_ID_Cita = @id AND c.FK_ID_Usuario = @v",
    { id: idCita, v: idVet }
  );
  return filas[0];
}