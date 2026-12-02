# app.py

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import hashlib
import hmac
import re
import secrets

from flask import Flask, request, jsonify, send_from_directory, session
from werkzeug.exceptions import HTTPException
import pyodbc

from conexion import conectar

app = Flask(__name__)
app.secret_key = "cambia-esta-clave-por-algo-tuyo"
app.permanent_session_lifetime = timedelta(hours=8)


# =====================================
# ERRORES
# =====================================

class ErrorHttp(Exception):
    def __init__(self, estado, mensaje):
        super().__init__(mensaje)
        self.estado = estado
        self.mensaje = mensaje


@app.errorhandler(ErrorHttp)
def manejar_error_http(error):
    return jsonify({"error": error.mensaje}), error.estado


@app.errorhandler(Exception)
def manejar_error_general(error):
    if isinstance(error, HTTPException):
        return jsonify({"error": error.description}), error.code
    print("ERROR EN EL SERVIDOR:", repr(error))
    return jsonify({"error": "Error interno del servidor; revisa la consola."}), 500


# =====================================
# UTILIDADES
# =====================================

def texto(valor, campo, maximo):
    if not isinstance(valor, str) or not valor.strip() or len(valor) > maximo:
        raise ErrorHttp(400, f"{campo} es obligatorio y no debe exceder {maximo} caracteres.")
    return valor.strip()


def numero(valor):
    if isinstance(valor, bool) or valor is None:
        return None
    try:
        return float(valor)
    except (TypeError, ValueError):
        return None


def entero(valor, campo):
    n = numero(valor)
    if n is None or not n.is_integer() or n < 1:
        raise ErrorHttp(400, f"{campo} debe ser un entero positivo.")
    return int(n)


def iso(valor):
    if valor.tzinfo is not None:
        valor = valor.astimezone(timezone.utc).replace(tzinfo=None)
    return valor.strftime("%Y-%m-%dT%H:%M:%S.") + f"{valor.microsecond // 1000:03d}Z"


def ahora_iso():
    return iso(datetime.now(timezone.utc))


def limpiar(valor):
    if isinstance(valor, Decimal):
        return float(valor)
    if isinstance(valor, datetime):
        return iso(valor)
    return valor


def consultar(sql, parametros=()):
    """Abre conexión, ejecuta, confirma y devuelve las filas como diccionarios."""
    conexion = None
    try:
        conexion = conectar()
        cursor = conexion.cursor()
        cursor.execute(sql, parametros)

        filas = []
        if cursor.description:
            columnas = [c[0] for c in cursor.description]
            for fila in cursor.fetchall():
                filas.append({col: limpiar(val) for col, val in zip(columnas, fila)})

        conexion.commit()
        return filas

    except Exception:
        if conexion:
            conexion.rollback()
        raise

    finally:
        if conexion:
            conexion.close()


# =====================================
# SESIÓN
# =====================================

def abrir_sesion(usuario):
    session.clear()
    session.permanent = True
    session["usuario"] = usuario
    session["token"] = secrets.token_hex(32)


def leer_sesion():
    usuario = session.get("usuario")
    token = session.get("token")
    if usuario and token:
        return {"token": token, "usuario": usuario}
    return None


def exigir(rol=None):
    s = leer_sesion()
    if not s:
        raise ErrorHttp(401, "Inicia sesión para continuar.")
    if rol and s["usuario"]["Nombre_Rol"] != rol:
        raise ErrorHttp(403, "No tienes permiso para realizar esta acción.")
    return s


def verificar_clave(clave, guardada):
    # Formato nuevo: scrypt$sal$hash_hex
    if guardada.startswith("scrypt$"):
        partes = guardada.split("$")
        if len(partes) < 3 or not partes[1] or not partes[2]:
            return False
        try:
            calculada = hashlib.scrypt(
                clave.encode(), salt=partes[1].encode(),
                n=16384, r=8, p=1, dklen=64
            )
            return hmac.compare_digest(bytes.fromhex(partes[2]), calculada)
        except ValueError:
            return False
    # Texto plano (como se guarda actualmente)
    return hmac.compare_digest(guardada.encode(), clave.encode())


# =====================================
# DATOS EN MEMORIA
# =====================================

evaluaciones = {}      # token -> {"Id_Mascota": int, "Arbol": ArbolSintomas}
historiales = {}       # token -> [comandos]
notificaciones = {}    # id_usuario -> [notificaciones]
secuencia_notif = [1]


# =====================================
# ÁRBOL DE SÍNTOMAS (state)
# =====================================

PREGUNTAS = [
    {"texto": "¿Cuál es el síntoma principal?", "opciones": [
        ("Ninguno claro", 0), ("Vómito o diarrea", 2),
        ("Cojera o dolor", 2), ("Dificultad para respirar", 7)]},
    {"texto": "¿Desde cuándo presenta el síntoma?", "opciones": [
        ("Desde hoy", 0), ("2 a 3 días", 1), ("Más de una semana", 2)]},
    {"texto": "¿Cómo está su apetito?", "opciones": [
        ("Normal", 0), ("Come poco", 1), ("No quiere comer", 2)]},
    {"texto": "¿Cómo está su energía?", "opciones": [
        ("Normal", 0), ("Decaído", 1), ("No se levanta", 3)]},
]


class ArbolSintomas:
    def __init__(self):
        self.indice = 0
        self.puntos = 0
        self.respuestas = []

    def obtener_pregunta(self):
        if self.indice >= len(PREGUNTAS):
            return None
        p = PREGUNTAS[self.indice]
        return {
            "numero": self.indice + 1,
            "texto": p["texto"],
            "opciones": [{"texto": t, "puntos": pts} for t, pts in p["opciones"]],
        }

    def responder(self, numero_opcion):
        if self.indice >= len(PREGUNTAS):
            raise Exception("El árbol de síntomas ya terminó.")
        opciones = PREGUNTAS[self.indice]["opciones"]
        if numero_opcion < 1 or numero_opcion > len(opciones):
            raise ValueError("Selecciona una opción de respuesta válida.")
        texto_op, pts = opciones[numero_opcion - 1]
        self.puntos += pts
        self.respuestas.append(texto_op)
        self.indice += 1


def serializar_pregunta(arbol):
    p = arbol.obtener_pregunta()
    if not p:
        raise ErrorHttp(400, "El árbol de síntomas ya terminó.")
    return {
        "Tipo_Respuesta": "Pregunta",
        "Numero_Pregunta": p["numero"],
        "Total_Preguntas": len(PREGUNTAS),
        "Pregunta": p["texto"],
        "Opciones": [
            {"Numero_Opcion": i + 1, "Texto_Opcion": o["texto"]}
            for i, o in enumerate(p["opciones"])
        ],
    }


# =====================================
# ORIENTACIÓN Y RECOMENDACIONES (strategy)
# =====================================

def evaluar_orientacion(puntos):
    if puntos <= 3:
        return "Leve", "Las respuestas quedaron en el nivel orientativo leve de este prototipo. Consulta a un veterinario si te preocupa su estado o notas cambios."
    if puntos <= 6:
        return "Moderada", "Las respuestas sugieren solicitar orientación veterinaria. Este resultado no es un diagnóstico."
    return "Grave", "Las respuestas quedaron en el nivel orientativo alto de este prototipo. Contacta pronto a un veterinario; no esperes una cita en línea si parece una emergencia."


# PENDIENTE: copia aquí los nombres (tipo) y textos exactos de
# RecomendacionConsultaGeneral.ts, RecomendacionVacunacion.ts y
# RecomendacionSeguimiento.ts. Los de abajo son de relleno.
RECOMENDACIONES = {
    "Consulta general": "Lleva cualquier duda o cambio reciente que quieras comentar.",
    "Vacunación": "Si tienes su cartilla de vacunación, llévala a la cita.",
    "Seguimiento": "Lleva la información de la atención o indicaciones anteriores.",
}


def recomendar(tipo):
    if tipo not in RECOMENDACIONES:
        raise ErrorHttp(400, "El tipo de cita seleccionado no es válido.")
    return RECOMENDACIONES[tipo]


# =====================================
# ESTADOS DE LA CITA (state)
# =====================================

TRANSICIONES = {
    "Pendiente": [
        {"Estado_Cita": "Aceptada", "Texto_Accion": "Aceptar", "Estilo_Accion": "principal"},
        {"Estado_Cita": "Rechazada", "Texto_Accion": "Rechazar", "Estilo_Accion": "secundario"},
    ],
    "Aceptada": [
        {"Estado_Cita": "Completada", "Texto_Accion": "Completar", "Estilo_Accion": "principal"},
    ],
    "Rechazada": [],
    "Completada": [],
}


def acciones_disponibles(estado):
    if estado not in TRANSICIONES:
        raise Exception(f"Estado de cita desconocido: {estado}")
    return TRANSICIONES[estado]


def transicionar(estado_actual, nuevo):
    permitidos = [a["Estado_Cita"] for a in acciones_disponibles(estado_actual)]
    if nuevo not in permitidos:
        raise ErrorHttp(409, "La transición de estado solicitada no está permitida.")
    return nuevo


# =====================================
# NOTIFICACIONES (observer)
# =====================================

def notificar(id_dueno, id_vet, mascota, estado=None):
    if estado:
        mensaje = f"La cita de {mascota} cambió a {estado}."
    else:
        mensaje = f"Hay una nueva solicitud de cita para {mascota}."

    for destino in (id_dueno, id_vet):
        nueva = {
            "Id_Notificacion": secuencia_notif[0],
            "Mensaje_Notificacion": mensaje,
            "Fecha_Notificacion": ahora_iso(),
        }
        secuencia_notif[0] += 1
        notificaciones[destino] = ([nueva] + notificaciones.get(destino, []))[:20]


# =====================================
# COMANDOS (command): guardar y deshacer
# =====================================

def registrar_comando(token, comando):
    historiales.setdefault(token, []).append(comando)


def deshacer_mascota(id_mascota, id_usuario):
    def accion():
        hay = consultar(
            "SELECT CASE WHEN OBJECT_ID('dbo.Consultas_Akinator','U') IS NOT NULL "
            "AND EXISTS (SELECT 1 FROM dbo.Consultas_Akinator WHERE FK_ID_Mascota = ?) "
            "THEN 1 ELSE 0 END AS Tiene", (id_mascota,))
        if hay and hay[0]["Tiene"] == 1:
            raise ErrorHttp(409, "No se puede deshacer una mascota con registros anteriores.")

        borradas = consultar(
            "DELETE FROM Mascotas OUTPUT DELETED.PK_ID_Mascota "
            "WHERE PK_ID_Mascota = ? AND FK_ID_Usuario = ? "
            "AND NOT EXISTS (SELECT 1 FROM Citas WHERE FK_ID_Mascota = ?)",
            (id_mascota, id_usuario, id_mascota))
        if not borradas:
            raise ErrorHttp(409, "No se puede deshacer una mascota que ya tiene citas.")
    return accion


def deshacer_cita(id_cita, id_dueno):
    def accion():
        borradas = consultar(
            "DELETE FROM Citas OUTPUT DELETED.PK_ID_Cita "
            "WHERE PK_ID_Cita = ? AND Estado_Cita = 'Pendiente' "
            "AND EXISTS (SELECT 1 FROM Mascotas WHERE PK_ID_Mascota = Citas.FK_ID_Mascota "
            "AND FK_ID_Usuario = ?)",
            (id_cita, id_dueno))
        if not borradas:
            raise ErrorHttp(409, "Solo se puede deshacer una solicitud que sigue pendiente.")
    return accion


def actualizar_estado(id_cita, id_vet, destino, esperado):
    filas = consultar(
        "UPDATE Citas SET Estado_Cita = ? OUTPUT INSERTED.Estado_Cita "
        "WHERE PK_ID_Cita = ? AND FK_ID_Usuario = ? AND Estado_Cita = ?",
        (destino, id_cita, id_vet, esperado))
    if not filas:
        raise ErrorHttp(409, "La solicitud cambió; actualiza la agenda e inténtalo otra vez.")


# =====================================
# PÁGINA PRINCIPAL
# =====================================

@app.route("/")
def inicio():
    return send_from_directory(".", "index.html")


# =====================================
# CATÁLOGOS
# =====================================

@app.route("/api/roles", methods=["GET"])
def obtener_roles():
    return jsonify(consultar(
        "SELECT PK_ID_Rol AS Id_Rol, Nombre_Rol FROM Roles ORDER BY PK_ID_Rol"))


@app.route("/api/especies", methods=["GET"])
def obtener_especies():
    return jsonify(consultar(
        "SELECT PK_ID_Especie AS Id_Especie, Nombre_Especie "
        "FROM Especies ORDER BY Nombre_Especie"))


@app.route("/api/tipos-cita", methods=["GET"])
def obtener_tipos_cita():
    return jsonify(list(RECOMENDACIONES.keys()))


# =====================================
# USUARIOS Y SESIÓN
# =====================================

@app.route("/api/usuarios/actual", methods=["GET"])
def usuario_actual():
    s = leer_sesion()
    return jsonify(s["usuario"] if s else None)


@app.route("/api/usuarios", methods=["POST"])
def registrar_usuario():
    datos = request.get_json(silent=True) or {}

    nombre = texto(datos.get("nombre"), "El nombre", 100)
    email = texto(datos.get("email"), "El correo", 100).lower()
    clave = datos.get("password") if isinstance(datos.get("password"), str) else ""
    rol_nombre = texto(datos.get("nombreRol"), "El rol", 50)

    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        raise ErrorHttp(400, "Ingresa un correo válido.")
    if len(clave) < 8 or len(clave) > 128:
        raise ErrorHttp(400, "La contraseña debe tener entre 8 y 128 caracteres.")

    roles = consultar(
        "SELECT PK_ID_Rol AS Id_Rol, Nombre_Rol FROM Roles WHERE Nombre_Rol = ?",
        (rol_nombre,))
    if not roles:
        raise ErrorHttp(400, "El rol seleccionado no existe.")
    rol = roles[0]

    try:
        creados = consultar(
            "INSERT INTO Usuarios (FK_ID_Rol, Nombre_Usuario, Email_Usuario, Password_Hash) "
            "OUTPUT INSERTED.PK_ID_Usuario AS Id_Usuario VALUES (?, ?, ?, ?)",
            (rol["Id_Rol"], nombre, email, clave))
    except pyodbc.IntegrityError:
        raise ErrorHttp(409, "Ese correo ya está registrado.")

    usuario = {
        "Id_Usuario": creados[0]["Id_Usuario"],
        "Nombre_Usuario": nombre,
        "Email_Usuario": email,
        "Nombre_Rol": rol["Nombre_Rol"],
    }
    abrir_sesion(usuario)
    return jsonify(usuario), 201


@app.route("/api/sesion", methods=["POST"])
def iniciar_sesion():
    datos = request.get_json(silent=True) or {}

    email = texto(datos.get("email"), "El correo", 100).lower()
    clave = datos.get("password") if isinstance(datos.get("password"), str) else ""
    rol = texto(datos.get("nombreRol"), "El rol", 50)

    filas = consultar(
        "SELECT u.PK_ID_Usuario AS Id_Usuario, u.Nombre_Usuario, u.Email_Usuario, "
        "r.Nombre_Rol, u.Password_Hash "
        "FROM Usuarios u INNER JOIN Roles r ON r.PK_ID_Rol = u.FK_ID_Rol "
        "WHERE LOWER(u.Email_Usuario) = ?", (email,))

    if not filas or filas[0]["Nombre_Rol"] != rol \
            or not verificar_clave(clave, filas[0]["Password_Hash"]):
        raise ErrorHttp(401, "Revisa el correo, la contraseña y el rol.")

    u = filas[0]
    usuario = {
        "Id_Usuario": u["Id_Usuario"],
        "Nombre_Usuario": u["Nombre_Usuario"],
        "Email_Usuario": u["Email_Usuario"],
        "Nombre_Rol": u["Nombre_Rol"],
    }
    abrir_sesion(usuario)
    return jsonify(usuario)


@app.route("/api/sesion", methods=["DELETE"])
def cerrar_sesion():
    s = leer_sesion()
    if s:
        evaluaciones.pop(s["token"], None)
        historiales.pop(s["token"], None)
    session.clear()
    return jsonify({"Cerrada": True})


# =====================================
# AKINATOR (árbol de síntomas)
# =====================================

@app.route("/api/akinator/iniciar", methods=["POST"])
def akinator_iniciar():
    s = exigir("Dueño")
    datos = request.get_json(silent=True) or {}
    id_mascota = entero(datos.get("Id_Mascota"), "La mascota")

    mascota = consultar(
        "SELECT PK_ID_Mascota FROM Mascotas WHERE PK_ID_Mascota = ? AND FK_ID_Usuario = ?",
        (id_mascota, s["usuario"]["Id_Usuario"]))
    if not mascota:
        raise ErrorHttp(404, "No se encontró una mascota tuya con ese ID.")

    arbol = ArbolSintomas()
    evaluaciones[s["token"]] = {"Id_Mascota": id_mascota, "Arbol": arbol}
    return jsonify(serializar_pregunta(arbol))


@app.route("/api/akinator/responder", methods=["POST"])
def akinator_responder():
    s = exigir("Dueño")
    ev = evaluaciones.get(s["token"])
    if not ev:
        raise ErrorHttp(400, "Inicia primero el árbol de síntomas.")

    datos = request.get_json(silent=True) or {}
    n = numero(datos.get("Numero_Opcion"))
    if n is None or not n.is_integer():
        raise ErrorHttp(400, "Selecciona una opción de respuesta válida.")

    arbol = ev["Arbol"]
    try:
        arbol.responder(int(n))
    except ValueError as e:
        raise ErrorHttp(400, str(e))

    if arbol.obtener_pregunta():
        return jsonify(serializar_pregunta(arbol))

    gravedad, recomendacion = evaluar_orientacion(arbol.puntos)
    sintomas = ", ".join(arbol.respuestas)

    consulta = consultar(
        "INSERT INTO Consultas_Akinator (FK_ID_Mascota, Sintomas_Cap, Resultado_Prel) "
        "OUTPUT INSERTED.PK_ID_Consulta AS Id_Consulta_Akinator VALUES (?, ?, ?)",
        (ev["Id_Mascota"], sintomas, gravedad))
    if not consulta:
        raise Exception("No se pudo guardar el resultado del árbol.")

    evaluaciones.pop(s["token"], None)
    return jsonify({
        "Tipo_Respuesta": "Resultado",
        "Id_Consulta_Akinator": consulta[0]["Id_Consulta_Akinator"],
        "Id_Mascota": ev["Id_Mascota"],
        "Sintomas_Cap": sintomas,
        "Resultado_Prel": gravedad,
        "Puntos_Akinator": arbol.puntos,
        "Texto_Recomendacion": recomendacion,
        "Fecha_Consulta": ahora_iso(),
    })


# =====================================
# MASCOTAS
# =====================================

@app.route("/api/mascotas", methods=["GET"])
def listar_mascotas():
    s = exigir()
    es_vet = 1 if s["usuario"]["Nombre_Rol"] == "Veterinario" else 0
    return jsonify(consultar(
        "SELECT m.PK_ID_Mascota AS Id_Mascota, m.Nombre_Mascota, e.Nombre_Especie, "
        "m.Edad_Mascota, m.Peso_Mascota "
        "FROM Mascotas m INNER JOIN Especies e ON e.PK_ID_Especie = m.FK_ID_Especie "
        "WHERE (? = 1 OR m.FK_ID_Usuario = ?) ORDER BY m.Nombre_Mascota",
        (es_vet, s["usuario"]["Id_Usuario"])))


@app.route("/api/mascotas", methods=["POST"])
def registrar_mascota():
    s = exigir("Dueño")
    datos = request.get_json(silent=True) or {}

    nombre = texto(datos.get("Nombre_Mascota"), "El nombre de la mascota", 50)
    especie = texto(datos.get("Nombre_Especie"), "La especie", 50)
    edad = numero(datos.get("Edad_Mascota"))
    peso = numero(datos.get("Peso_Mascota"))

    if edad is None or not edad.is_integer() or edad < 0 or edad > 100:
        raise ErrorHttp(400, "La edad de la mascota no es válida.")
    if peso is None or peso <= 0 or peso > 999.99:
        raise ErrorHttp(400, "El peso de la mascota no es válido.")
    edad = int(edad)

    esp = consultar(
        "SELECT PK_ID_Especie AS Id_Especie FROM Especies WHERE Nombre_Especie = ?",
        (especie,))
    if not esp:
        raise ErrorHttp(400, "La especie seleccionada no existe.")

    id_usuario = s["usuario"]["Id_Usuario"]
    nueva = consultar(
        "INSERT INTO Mascotas (FK_ID_Especie, FK_ID_Usuario, Nombre_Mascota, Edad_Mascota, Peso_Mascota) "
        "OUTPUT INSERTED.PK_ID_Mascota AS Id_Mascota VALUES (?, ?, ?, ?, ?)",
        (esp[0]["Id_Especie"], id_usuario, nombre, edad, Decimal(str(peso))))
    id_mascota = nueva[0]["Id_Mascota"]

    registrar_comando(s["token"], {
        "tipoAccion": "Mascota",
        "idElemento": id_mascota,
        "deshacer": deshacer_mascota(id_mascota, id_usuario),
    })

    return jsonify({
        "Id_Mascota": id_mascota,
        "Nombre_Mascota": nombre,
        "Nombre_Especie": especie,
        "Edad_Mascota": edad,
        "Peso_Mascota": peso,
    }), 201


# =====================================
# CITAS
# =====================================

@app.route("/api/citas", methods=["GET"])
def listar_citas():
    s = exigir()
    es_vet = 1 if s["usuario"]["Nombre_Rol"] == "Veterinario" else 0
    u = s["usuario"]["Id_Usuario"]

    filas = consultar(
        "SELECT c.PK_ID_Cita AS Id_Cita, c.FK_ID_Consulta AS Id_Consulta_Akinator, "
        "m.PK_ID_Mascota AS Id_Mascota, m.Nombre_Mascota, e.Nombre_Especie, "
        "dueno.Nombre_Usuario, dueno.Email_Usuario, c.Tipo_Cita, c.Fecha_Propuesta, "
        "c.Estado_Cita, q.Resultado_Prel, q.Sintomas_Cap "
        "FROM Citas c "
        "INNER JOIN Mascotas m ON m.PK_ID_Mascota = c.FK_ID_Mascota "
        "INNER JOIN Especies e ON e.PK_ID_Especie = m.FK_ID_Especie "
        "INNER JOIN Usuarios dueno ON dueno.PK_ID_Usuario = m.FK_ID_Usuario "
        "LEFT JOIN Consultas_Akinator q ON q.PK_ID_Consulta = c.FK_ID_Consulta "
        "WHERE (? = 1 AND c.FK_ID_Usuario = ?) OR (? = 0 AND m.FK_ID_Usuario = ?) "
        "ORDER BY c.Fecha_Propuesta DESC",
        (es_vet, u, es_vet, u))

    for c in filas:
        c["Texto_Recomendacion"] = recomendar(c["Tipo_Cita"])
        c["Acciones_Disponibles"] = acciones_disponibles(c["Estado_Cita"])

    return jsonify(filas)


@app.route("/api/citas", methods=["POST"])
def agendar_cita():
    s = exigir("Dueño")
    datos = request.get_json(silent=True) or {}
    id_dueno = s["usuario"]["Id_Usuario"]

    id_mascota = entero(datos.get("Id_Mascota"), "La mascota")
    crudo = datos.get("Id_Consulta_Akinator")
    id_consulta = None if crudo in (None, "") else entero(crudo, "La evaluación")
    tipo_cita = texto(datos.get("Tipo_Cita"), "El tipo de cita", 50)

    # Fecha en formato ISO (UTC)
    try:
        fecha = datetime.fromisoformat(str(datos.get("Fecha_Propuesta")).replace("Z", "+00:00"))
        if fecha.tzinfo is None:
            fecha = fecha.replace(tzinfo=timezone.utc)
        fecha = fecha.astimezone(timezone.utc)
    except ValueError:
        raise ErrorHttp(400, "Selecciona una fecha y hora futuras.")

    if fecha <= datetime.now(timezone.utc):
        raise ErrorHttp(400, "Selecciona una fecha y hora futuras.")
    if fecha.minute % 30 != 0 or fecha.second != 0 or fecha.microsecond != 0:
        raise ErrorHttp(400, "Selecciona un horario en intervalos de 30 minutos.")
    if tipo_cita not in RECOMENDACIONES:
        raise ErrorHttp(400, "El tipo de cita seleccionado no es válido.")

    mascota = consultar(
        "SELECT Nombre_Mascota FROM Mascotas WHERE PK_ID_Mascota = ? AND FK_ID_Usuario = ?",
        (id_mascota, id_dueno))
    if not mascota:
        raise ErrorHttp(404, "No se encontró una mascota tuya con ese ID.")

    if id_consulta is not None:
        q = consultar(
            "SELECT q.Resultado_Prel FROM Consultas_Akinator q "
            "INNER JOIN Mascotas m ON m.PK_ID_Mascota = q.FK_ID_Mascota "
            "WHERE q.PK_ID_Consulta = ? AND q.FK_ID_Mascota = ? AND m.FK_ID_Usuario = ?",
            (id_consulta, id_mascota, id_dueno))
        if not q:
            raise ErrorHttp(404, "No se encontró una evaluación de esa mascota.")
        if q[0]["Resultado_Prel"] != "Grave":
            raise ErrorHttp(409, "El resultado no habilita una solicitud de cita desde el árbol.")

    vet = consultar(
        "SELECT TOP (1) u.PK_ID_Usuario AS Id_Usuario FROM Usuarios u "
        "INNER JOIN Roles r ON r.PK_ID_Rol = u.FK_ID_Rol "
        "WHERE r.Nombre_Rol = 'Veterinario' ORDER BY u.PK_ID_Usuario")
    if not vet:
        raise ErrorHttp(409, "Todavía no hay un veterinario registrado para recibir solicitudes.")
    id_vet = vet[0]["Id_Usuario"]

    # INSERT con comprobación de horario ocupado (misma transacción)
    fecha_sql = fecha.replace(tzinfo=None)
    conexion = None
    try:
        conexion = conectar()
        cursor = conexion.cursor()

        cursor.execute(
            "SELECT 1 FROM Citas WITH (UPDLOCK, HOLDLOCK) "
            "WHERE FK_ID_Usuario = ? AND Fecha_Propuesta = ? "
            "AND Estado_Cita IN ('Pendiente', 'Aceptada')",
            (id_vet, fecha_sql))
        if cursor.fetchone():
            conexion.rollback()
            raise ErrorHttp(409, "Ese horario ya está solicitado. Elige otro.")

        cursor.execute(
            "INSERT INTO Citas (FK_ID_Mascota, FK_ID_Usuario, FK_ID_Consulta, Tipo_Cita, "
            "Fecha_Propuesta, Estado_Cita) OUTPUT INSERTED.PK_ID_Cita "
            "VALUES (?, ?, ?, ?, ?, 'Pendiente')",
            (id_mascota, id_vet, id_consulta, tipo_cita, fecha_sql))
        id_cita = cursor.fetchone()[0]
        conexion.commit()

    except ErrorHttp:
        raise

    except Exception:
        if conexion:
            conexion.rollback()
        raise

    finally:
        if conexion:
            conexion.close()

    registrar_comando(s["token"], {
        "tipoAccion": "Cita",
        "idElemento": id_cita,
        "deshacer": deshacer_cita(id_cita, id_dueno),
    })

    nombre_mascota = mascota[0]["Nombre_Mascota"]
    notificar(id_dueno, id_vet, nombre_mascota)

    return jsonify({
        "Id_Cita": id_cita,
        "Id_Consulta_Akinator": id_consulta,
        "Id_Mascota": id_mascota,
        "Nombre_Mascota": nombre_mascota,
        "Tipo_Cita": tipo_cita,
        "Fecha_Propuesta": iso(fecha),
        "Estado_Cita": "Pendiente",
        "Texto_Recomendacion": recomendar(tipo_cita),
    }), 201


@app.route("/api/citas/<id_cita>/estado", methods=["PATCH"])
def cambiar_estado_cita(id_cita):
    s = exigir("Veterinario")
    datos = request.get_json(silent=True) or {}
    id_vet = s["usuario"]["Id_Usuario"]

    id_cita = entero(id_cita, "La cita")
    nuevo = texto(datos.get("Estado_Cita"), "El estado", 30)

    filas = consultar(
        "SELECT c.Estado_Cita, c.Fecha_Propuesta, m.FK_ID_Usuario AS Id_Dueno, m.Nombre_Mascota "
        "FROM Citas c INNER JOIN Mascotas m ON m.PK_ID_Mascota = c.FK_ID_Mascota "
        "WHERE c.PK_ID_Cita = ? AND c.FK_ID_Usuario = ?",
        (id_cita, id_vet))
    if not filas:
        raise ErrorHttp(404, "No se encontró una solicitud asignada a ti.")
    cita = filas[0]

    siguiente = transicionar(cita["Estado_Cita"], nuevo)

    if siguiente == "Aceptada":
        fecha_cita = datetime.fromisoformat(cita["Fecha_Propuesta"].replace("Z", ""))
        if fecha_cita <= datetime.utcnow():
            raise ErrorHttp(409, "No se puede aceptar una fecha que ya pasó.")

    anterior = cita["Estado_Cita"]
    actualizar_estado(id_cita, id_vet, siguiente, anterior)

    def deshacer():
        actualizar_estado(id_cita, id_vet, anterior, siguiente)

    registrar_comando(s["token"], {
        "tipoAccion": "Estado_Cita",
        "idElemento": id_cita,
        "deshacer": deshacer,
    })

    notificar(cita["Id_Dueno"], id_vet, cita["Nombre_Mascota"], siguiente)
    return jsonify({"Id_Cita": id_cita, "Estado_Cita": siguiente})


# =====================================
# DESHACER Y NOTIFICACIONES
# =====================================

@app.route("/api/acciones/deshacer", methods=["POST"])
def deshacer_ultima_accion():
    s = exigir()
    historial = historiales.get(s["token"], [])
    if not historial:
        return jsonify({"Deshecha": False})

    comando = historial[-1]
    comando["deshacer"]()
    historial.pop()

    return jsonify({
        "Deshecha": True,
        "Tipo_Accion": comando["tipoAccion"],
        "Id_Elemento": comando["idElemento"],
    })


@app.route("/api/notificaciones", methods=["GET"])
def obtener_notificaciones():
    s = exigir()
    return jsonify(notificaciones.get(s["usuario"]["Id_Usuario"], []))


# =====================================
# INICIAR SERVIDOR
# =====================================

if __name__ == "__main__":

    print("Iniciando sistema de la veterinaria...")

    try:
        conexion = conectar()
        print("CONEXIÓN CON SQL SERVER CORRECTA")
        conexion.close()

    except Exception as error:
        print("ERROR DE CONEXIÓN:", repr(error))

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )