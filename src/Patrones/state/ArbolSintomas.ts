/*codigo normal*/
export interface OpcionSintomas {
  texto: string;
  puntos: number;
}

export interface PreguntaSintomas {
  numero: number;
  texto: string;
  opciones: OpcionSintomas[];
}

interface PreguntaBase {
  texto: string;
  opciones: OpcionSintomas[];
}

const preguntas: PreguntaBase[] = [
  {
    texto: "¿Cuál es el síntoma principal?",
    opciones: [
      { texto: "Ninguno claro", puntos: 0 },
      { texto: "Vómito o diarrea", puntos: 2 },
      { texto: "Cojera o dolor", puntos: 2 },
      { texto: "Dificultad para respirar", puntos: 7 },
    ],
  },
  {
    texto: "¿Desde cuándo presenta el síntoma?",
    opciones: [
      { texto: "Desde hoy", puntos: 0 },
      { texto: "2 a 3 días", puntos: 1 },
      { texto: "Más de una semana", puntos: 2 },
    ],
  },
  {
    texto: "¿Cómo está su apetito?",
    opciones: [
      { texto: "Normal", puntos: 0 },
      { texto: "Come poco", puntos: 1 },
      { texto: "No quiere comer", puntos: 2 },
    ],
  },
  {
    texto: "¿Cómo está su energía?",
    opciones: [
      { texto: "Normal", puntos: 0 },
      { texto: "Decaído", puntos: 1 },
      { texto: "No se levanta", puntos: 3 },
    ],
  },
];

export class ArbolSintomas {
  public static totalPreguntas: number = preguntas.length;
  private indice: number = 0;
  private puntos: number = 0;
  private respuestas: string[] = [];

  public obtenerPregunta(): PreguntaSintomas | null {
    if (this.indice >= preguntas.length) {
      return null;
    }

    const preguntaActual = preguntas[this.indice];
    if (!preguntaActual) {
      throw new Error("No hay una pregunta de síntomas disponible.");
    }

    const opcionesCopia: OpcionSintomas[] = [];
    for (let i = 0; i < preguntaActual.opciones.length; i++) {
      const op = preguntaActual.opciones[i];
      opcionesCopia.push({ texto: op.texto, puntos: op.puntos });
    }

    return {
      numero: this.indice + 1,
      texto: preguntaActual.texto,
      opciones: opcionesCopia,
    };
  }

  public responder(numeroOpcion: number): void {
    if (this.indice >= preguntas.length) {
      throw new Error("El árbol de síntomas ya terminó.");
    }

    const preguntaActual = preguntas[this.indice];
    if (!preguntaActual) {
      throw new Error("No hay una pregunta de síntomas disponible.");
    }

    const opcionElegida = preguntaActual.opciones[numeroOpcion - 1];
    if (!Number.isInteger(numeroOpcion) || !opcionElegida) {
      throw new RangeError("Selecciona una opción de respuesta válida.");
    }

    this.puntos = this.puntos + opcionElegida.puntos;
    this.respuestas.push(opcionElegida.texto);
    this.indice = this.indice + 1;
  }

  public obtenerPuntos(): number {
    return this.puntos;
  }

  public obtenerRespuestas(): string[] {
    const copia: string[] = [];
    for (let i = 0; i < this.respuestas.length; i++) {
      copia.push(this.respuestas[i]);
    }
    return copia;
  }
}