import { RecomendacionConsultaGeneral } from "./RecomendacionConsultaGeneral.js";
import { RecomendacionSeguimiento } from "./RecomendacionSeguimiento.js";
import { RecomendacionVacunacion } from "./RecomendacionVacunacion.js";
export class MotorRecomendaciones {
    constructor() {
        this.estrategias = [
            new RecomendacionConsultaGeneral(),
            new RecomendacionVacunacion(),
            new RecomendacionSeguimiento(),
        ];
    }
    tiposDisponibles() {
        return this.estrategias.map((estrategia) => estrategia.tipo);
    }
    recomendar(tipo) {
        const estrategia = this.estrategias.find((item) => item.tipo === tipo);
        if (!estrategia) {
            throw new Error("El tipo de cita seleccionado no es válido.");
        }
        return estrategia.recomendar();
    }
}
