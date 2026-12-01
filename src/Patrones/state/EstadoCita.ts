/*codigo normal*/
export interface AccionCita {
  Estado_Cita: string;
  Texto_Accion: string;
  Estilo_Accion: string;
}

export interface EstadoCita {
  nombre: string;
  accionesDisponibles(): AccionCita[];
  transicionar(nuevoEstado: string): EstadoCita;
}

