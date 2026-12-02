import pyodbc

def conectar():
    conexion = pyodbc.connect(
        "DRIVER={ODBC Driver 18 for SQL Server};"
        "SERVER=localhost\\SQLEXPRESS;"      
        "DATABASE=VeterinariaVerito;"        
        "Trusted_Connection=yes;"
        "TrustServerCertificate=yes;"
    )
    return conexion