class OrientacionLeve {
    constructor() {
        this.nivel = "Leve";
        this.maximoPuntos = 3;
    }
    recomendar() {
        return "Las respuestas quedaron en el nivel orientativo leve de este prototipo. Consulta a un veterinario si te preocupa su estado o notas cambios.";
    }
}
class OrientacionModerada {
    constructor() {
        this.nivel = "Moderada";
        this.maximoPuntos = 6;
    }
    recomendar() {
        return "Las respuestas sugieren solicitar orientación veterinaria. Este resultado no es un diagnóstico.";
    }
}
class OrientacionGrave {
    constructor() {
        this.nivel = "Grave";
        this.maximoPuntos = Number.POSITIVE_INFINITY;
    }
    recomendar() {
        return "Las respuestas quedaron en el nivel orientativo alto de este prototipo. Contacta pronto a un veterinario; no esperes una cita en línea si parece una emergencia.";
    }
}
export class MotorOrientacionSintomas {
    constructor() {
        this.estrategias = [
            new OrientacionLeve(),
            new OrientacionModerada(),
            new OrientacionGrave(),
        ];
    }
    evaluar(puntos) {
        if (!Number.isSafeInteger(puntos) || puntos < 0) {
            throw new RangeError("El puntaje de orientación no es válido.");
        }
        const estrategia = this.estrategias.find((item) => puntos <= item.maximoPuntos);
        if (!estrategia)
            throw new Error("No hay estrategia de orientación disponible.");
        return {
            Gravedad: estrategia.nivel,
            Texto_Recomendacion: estrategia.recomendar(),
        };
    }
}
