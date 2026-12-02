# app.py
# Servidor Flask: SOLO guarda y consulta en SQL Server.
# Las reglas (árbol de síntomas, estados, recomendaciones, comandos,
# observer) viven en TypeScript (src/Patrones).

from datetime import datetime, timezone
from decimal import Decimal
import pyodbc
from flask import Flask, request, jsonify, send_from_directory
from werkzeug.exceptions import HTTPException

from conexion import conectar

app = Flask(__name__)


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


def entero(valor, campo):
    try:
        n = float(valor)
    except (TypeError, ValueError):
        n = 0
    if isinstance(valor, bool) or n < 1 or not float(n).is_integer():
        raise ErrorHttp(400, f"{campo} debe ser un entero positivo.")
    return int(n)


def iso(valor):
    if valor.tzinfo is not None:
        valor = valor.astimezone(timezone.utc).replace(tzinfo=None)
    return valor.strftime("%Y-%m-%dT%H:%M:%S.") + f"{valor.microsecond // 1000:03d}Z"


def fecha_sql(valor):
    """Texto ISO (UTC) -> datetime sin zona horaria para SQL Server."""
    try:
        f = datetime.fromisoformat(str(valor).replace("Z", "+00:00"))
    except ValueError:
        raise ErrorHttp(400, "La fecha no es válida.")
    if f.tzinfo is not None:
        f = f.astimezone(timezone.utc).replace(tzinfo=None)
    return f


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


# =====================================
# USUARIOS
# =====================================

@app.route("/api/usuarios", methods=["POST"])
def insertar_usuario():
    d = request.get_json(silent=True) or {}
    id_rol = entero(d.get("Id_Rol"), "El rol")
    nombre = texto(d.get("Nombre_Usuario"), "El nombre", 100)
    email = texto(d.get("Email_Usuario"), "El correo", 100).lower()
    clave = texto(d.get("Password_Hash"), "La contraseña", 128)

    try:
        filas = consultar(
            "INSERT INTO Usuarios (FK_ID_Rol, Nombre_Usuario, Email_Usuario, Password_Hash) "
            "OUTPUT INSERTED.PK_ID_Usuario AS Id_Usuario VALUES (?, ?, ?, ?)",
            (id_rol, nombre, email, clave))
    except pyodbc.IntegrityError:
        raise ErrorHttp(409, "Ese correo ya está registrado, o el rol no existe.")

    return jsonify({"Id_Usuario": filas[0]["Id_Usuario"]}), 201


@app.route("/api/login", methods=["POST"])
def login():
    d = request.get_json(silent=True) or {}
    email = texto(d.get("Email_Usuario"), "El correo", 100).lower()
    clave = d.get("Password_Hash") if isinstance(d.get("Password_Hash"), str) else ""
    rol = texto(d.get("Nombre_Rol"), "El rol", 50)

    filas = consultar(
        "SELECT u.PK_ID_Usuario AS Id_Usuario, u.Nombre_Usuario, u.Email_Usuario, r.Nombre_Rol "
        "FROM Usuarios u INNER JOIN Roles r ON r.PK_ID_Rol = u.FK_ID_Rol "
        "WHERE LOWER(u.Email_Usuario) = ? AND u.Password_Hash = ? AND r.Nombre_Rol = ?",
        (email, clave, rol))
    if not filas:
        raise ErrorHttp(401, "Revisa el correo, la contraseña y el rol.")
    return jsonify(filas[0])


@app.route("/api/veterinario", methods=["GET"])
def buscar_veterinario():
    filas = consultar(
        "SELECT TOP (1) u.PK_ID_Usuario AS Id_Usuario FROM Usuarios u "
        "INNER JOIN Roles r ON r.PK_ID_Rol = u.FK_ID_Rol "
        "WHERE r.Nombre_Rol = 'Veterinario' ORDER BY u.PK_ID_Usuario")
    if not filas:
        raise ErrorHttp(409, "Todavía no hay un veterinario registrado para recibir solicitudes.")
    return jsonify(filas[0])


# =====================================
# MASCOTAS
# =====================================

@app.route("/api/mascotas", methods=["GET"])
def listar_mascotas():
    usuario = entero(request.args.get("usuario"), "El usuario")
    es_vet = 1 if request.args.get("vet") == "1" else 0
    return jsonify(consultar(
        "SELECT m.PK_ID_Mascota AS Id_Mascota, m.Nombre_Mascota, e.Nombre_Especie, "
        "m.Edad_Mascota, m.Peso_Mascota "
        "FROM Mascotas m INNER JOIN Especies e ON e.PK_ID_Especie = m.FK_ID_Especie "
        "WHERE (? = 1 OR m.FK_ID_Usuario = ?) ORDER BY m.Nombre_Mascota",
        (es_vet, usuario)))


@app.route("/api/mascotas", methods=["POST"])
def insertar_mascota():
    d = request.get_json(silent=True) or {}
    id_especie = entero(d.get("Id_Especie"), "La especie")
    id_usuario = entero(d.get("Id_Usuario"), "El dueño")
    nombre = texto(d.get("Nombre_Mascota"), "El nombre de la mascota", 50)
    try:
        edad = int(d.get("Edad_Mascota"))
        peso = Decimal(str(d.get("Peso_Mascota")))
    except Exception:
        raise ErrorHttp(400, "La edad o el peso no tienen un formato válido.")
    if edad < 0 or edad > 100:
        raise ErrorHttp(400, "La edad de la mascota no es válida.")
    if peso <= 0 or peso > Decimal("999.99"):
        raise ErrorHttp(400, "El peso de la mascota no es válido.")

    filas = consultar(
        "INSERT INTO Mascotas (FK_ID_Especie, FK_ID_Usuario, Nombre_Mascota, Edad_Mascota, Peso_Mascota) "
        "OUTPUT INSERTED.PK_ID_Mascota AS Id_Mascota VALUES (?, ?, ?, ?, ?)",
        (id_especie, id_usuario, nombre, edad, peso))
    return jsonify({"Id_Mascota": filas[0]["Id_Mascota"]}), 201


@app.route("/api/mascotas/<id_mascota>", methods=["GET"])
def buscar_mascota_dueno(id_mascota):
    id_mascota = entero(id_mascota, "La mascota")
    usuario = entero(request.args.get("usuario"), "El usuario")
    filas = consultar(
        "SELECT PK_ID_Mascota AS Id_Mascota, Nombre_Mascota FROM Mascotas "
        "WHERE PK_ID_Mascota = ? AND FK_ID_Usuario = ?", (id_mascota, usuario))
    if not filas:
        raise ErrorHttp(404, "No se encontró una mascota tuya con ese ID.")
    return jsonify(filas[0])


@app.route("/api/mascotas/<id_mascota>", methods=["DELETE"])
def eliminar_mascota(id_mascota):
    id_mascota = entero(id_mascota, "La mascota")
    usuario = entero(request.args.get("usuario"), "El usuario")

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
        (id_mascota, usuario, id_mascota))
    if not borradas:
        raise ErrorHttp(409, "No se puede deshacer una mascota que ya tiene citas.")
    return jsonify({"Eliminada": True})


# =====================================
# CONSULTAS DEL ÁRBOL DE SÍNTOMAS
# =====================================

@app.route("/api/consultas", methods=["POST"])
def insertar_consulta():
    d = request.get_json(silent=True) or {}
    id_mascota = entero(d.get("Id_Mascota"), "La mascota")
    sintomas = texto(d.get("Sintomas_Cap"), "Los síntomas", 500)
    resultado = texto(d.get("Resultado_Prel"), "El resultado", 50)

    filas = consultar(
        "INSERT INTO Consultas_Akinator (FK_ID_Mascota, Sintomas_Cap, Resultado_Prel) "
        "OUTPUT INSERTED.PK_ID_Consulta AS Id_Consulta_Akinator VALUES (?, ?, ?)",
        (id_mascota, sintomas, resultado))
    return jsonify({"Id_Consulta_Akinator": filas[0]["Id_Consulta_Akinator"]}), 201


@app.route("/api/consultas/<id_consulta>", methods=["GET"])
def buscar_consulta(id_consulta):
    id_consulta = entero(id_consulta, "La evaluación")
    id_mascota = entero(request.args.get("mascota"), "La mascota")
    usuario = entero(request.args.get("usuario"), "El usuario")

    filas = consultar(
        "SELECT q.Resultado_Prel FROM Consultas_Akinator q "
        "INNER JOIN Mascotas m ON m.PK_ID_Mascota = q.FK_ID_Mascota "
        "WHERE q.PK_ID_Consulta = ? AND q.FK_ID_Mascota = ? AND m.FK_ID_Usuario = ?",
        (id_consulta, id_mascota, usuario))
    if not filas:
        raise ErrorHttp(404, "No se encontró una evaluación de esa mascota.")
    return jsonify(filas[0])


# =====================================
# CITAS
# =====================================

@app.route("/api/citas", methods=["GET"])
def listar_citas():
    usuario = entero(request.args.get("usuario"), "El usuario")
    es_vet = 1 if request.args.get("vet") == "1" else 0
    return jsonify(consultar(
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
        (es_vet, usuario, es_vet, usuario)))


@app.route("/api/citas", methods=["POST"])
def insertar_cita():
    d = request.get_json(silent=True) or {}
    id_mascota = entero(d.get("Id_Mascota"), "La mascota")
    id_vet = entero(d.get("Id_Veterinario"), "El veterinario")
    crudo = d.get("Id_Consulta_Akinator")
    id_consulta = None if crudo in (None, "") else entero(crudo, "La evaluación")
    tipo = texto(d.get("Tipo_Cita"), "El tipo de cita", 50)
    fecha = fecha_sql(d.get("Fecha_Propuesta"))

    conexion = None
    try:
        conexion = conectar()
        cursor = conexion.cursor()

        cursor.execute(
            "SELECT 1 FROM Citas WITH (UPDLOCK, HOLDLOCK) "
            "WHERE FK_ID_Usuario = ? AND Fecha_Propuesta = ? "
            "AND Estado_Cita IN ('Pendiente', 'Aceptada')", (id_vet, fecha))
        if cursor.fetchone():
            conexion.rollback()
            raise ErrorHttp(409, "Ese horario ya está solicitado. Elige otro.")

        cursor.execute(
            "INSERT INTO Citas (FK_ID_Mascota, FK_ID_Usuario, FK_ID_Consulta, Tipo_Cita, "
            "Fecha_Propuesta, Estado_Cita) OUTPUT INSERTED.PK_ID_Cita "
            "VALUES (?, ?, ?, ?, ?, 'Pendiente')",
            (id_mascota, id_vet, id_consulta, tipo, fecha))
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

    return jsonify({"Id_Cita": id_cita}), 201


@app.route("/api/citas/<id_cita>", methods=["GET"])
def buscar_cita_veterinario(id_cita):
    id_cita = entero(id_cita, "La cita")
    vet = entero(request.args.get("veterinario"), "El veterinario")
    filas = consultar(
        "SELECT c.Estado_Cita, c.Fecha_Propuesta, m.FK_ID_Usuario AS Id_Dueno, m.Nombre_Mascota "
        "FROM Citas c INNER JOIN Mascotas m ON m.PK_ID_Mascota = c.FK_ID_Mascota "
        "WHERE c.PK_ID_Cita = ? AND c.FK_ID_Usuario = ?", (id_cita, vet))
    if not filas:
        raise ErrorHttp(404, "No se encontró una solicitud asignada a ti.")
    return jsonify(filas[0])


@app.route("/api/citas/<id_cita>", methods=["DELETE"])
def eliminar_cita_pendiente(id_cita):
    id_cita = entero(id_cita, "La cita")
    usuario = entero(request.args.get("usuario"), "El usuario")
    borradas = consultar(
        "DELETE FROM Citas OUTPUT DELETED.PK_ID_Cita "
        "WHERE PK_ID_Cita = ? AND Estado_Cita = 'Pendiente' "
        "AND EXISTS (SELECT 1 FROM Mascotas WHERE PK_ID_Mascota = Citas.FK_ID_Mascota "
        "AND FK_ID_Usuario = ?)", (id_cita, usuario))
    if not borradas:
        raise ErrorHttp(409, "Solo se puede deshacer una solicitud que sigue pendiente.")
    return jsonify({"Eliminada": True})


@app.route("/api/citas/<id_cita>/estado", methods=["PATCH"])
def actualizar_estado_cita(id_cita):
    id_cita = entero(id_cita, "La cita")
    d = request.get_json(silent=True) or {}
    vet = entero(d.get("Id_Veterinario"), "El veterinario")
    anterior = texto(d.get("Estado_Anterior"), "El estado anterior", 30)
    nuevo = texto(d.get("Estado_Nuevo"), "El estado nuevo", 30)

    filas = consultar(
        "UPDATE Citas SET Estado_Cita = ? OUTPUT INSERTED.Estado_Cita "
        "WHERE PK_ID_Cita = ? AND FK_ID_Usuario = ? AND Estado_Cita = ?",
        (nuevo, id_cita, vet, anterior))
    if not filas:
        raise ErrorHttp(409, "La solicitud cambió; actualiza la agenda e inténtalo otra vez.")
    return jsonify({"Id_Cita": id_cita, "Estado_Cita": nuevo})


# =====================================
# NOTIFICACIONES (en memoria, para que el veterinario vea las del dueño)
# =====================================

notificaciones = {}   # id_usuario -> lista
secuencia = [1]


@app.route("/api/notificaciones", methods=["GET"])
def obtener_notificaciones():
    usuario = entero(request.args.get("usuario"), "El usuario")
    return jsonify(notificaciones.get(usuario, []))


@app.route("/api/notificaciones", methods=["POST"])
def guardar_notificacion():
    d = request.get_json(silent=True) or {}
    usuario = entero(d.get("Id_Usuario"), "El usuario")
    mensaje = texto(d.get("Mensaje_Notificacion"), "El mensaje", 300)

    nueva = {
        "Id_Notificacion": secuencia[0],
        "Mensaje_Notificacion": mensaje,
        "Fecha_Notificacion": iso(datetime.now(timezone.utc)),
    }
    secuencia[0] += 1
    notificaciones[usuario] = ([nueva] + notificaciones.get(usuario, []))[:20]
    return jsonify(nueva), 201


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