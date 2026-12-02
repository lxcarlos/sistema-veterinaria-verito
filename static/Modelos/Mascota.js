export class Mascota {
    constructor(idEspecie, idDueno, nombreMascota, edadMascota, pesoMascota, idMascota) {
        this.idMascota = idMascota;
        this.idEspecie = idEspecie;
        this.idDueno = idDueno;
        this.nombreMascota = nombreMascota;
        this.edadMascota = edadMascota;
        this.pesoMascota = pesoMascota;
    }
    // Getters
    getIdMascota() {
        return this.idMascota;
    }
    getNombreMascota() {
        return this.nombreMascota;
    }
    getPesoMascota() {
        return this.pesoMascota;
    }
    // Setter protegido para el peso (ideal para cuando el veterinario lo actualice en consulta)
    actualizarPeso(nuevoPeso) {
        if (nuevoPeso <= 0) {
            throw new Error("El peso debe ser mayor a cero.");
        }
        this.pesoMascota = nuevoPeso;
    }
}
