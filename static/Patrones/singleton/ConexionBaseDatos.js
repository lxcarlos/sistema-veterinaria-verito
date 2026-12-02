import { ConnectionPool } from "mssql";
export class ConexionBaseDatos {
    constructor() {
        this.pool = null;
    }
    static getInstancia() {
        if (ConexionBaseDatos.instancia == null) {
            ConexionBaseDatos.instancia = new ConexionBaseDatos();
        }
        return ConexionBaseDatos.instancia;
    }
    async conectar() {
        if (this.pool == null) {
            this.pool = await new ConnectionPool({
                server: "localhost",
                database: "VeterinariaVerito",
                user: "sa",
                password: "chris1234",
                options: {
                    encrypt: false,
                    trustServerCertificate: true,
                },
            }).connect();
            console.log("Conexion abierta");
        }
        return this.pool;
    }
    async consultar(sql, parametros = {}) {
        const pool = await this.conectar();
        const request = pool.request();
        for (const [nombre, valor] of Object.entries(parametros)) {
            request.input(nombre, valor);
        }
        const resultado = await request.query(sql);
        return resultado.recordset;
    }
    async cerrar() {
        if (this.pool != null) {
            await this.pool.close();
            this.pool = null;
            console.log("Conexion cerrada");
        }
    }
}
