import pyodbc

def conectar():
    conexion = pyodbc.connect(
        "DRIVER={ODBC Driver 18 for SQL Server};"
        "SERVER=localhost\\SQLEXPRESS;"      # ← tu servidor
        "DATABASE=VeterinariaVerito;"        # ← el nombre de TU base de datos
        "Trusted_Connection=yes;"
        "TrustServerCertificate=yes;"
    )
    return conexion