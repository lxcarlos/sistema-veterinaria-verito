export interface Comando {
  tipoAccion: string;
  idElemento: number | null;
  ejecutar(): Promise<void>;
  deshacer(): Promise<void>;
}