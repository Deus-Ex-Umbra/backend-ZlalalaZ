import { IsString, IsNotEmpty, IsOptional, IsEmail } from "class-validator";
import { Transform } from "class-transformer";
import {
  recortarTexto,
  vacioAUndefined,
} from "../../../comun/utilidades/normalizacion-catalogo";

export class CrearClienteDto {
  @Transform(recortarTexto)
  @IsString({ message: "El nombre del cliente es obligatorio" })
  @IsNotEmpty({ message: "El nombre del cliente no puede estar vacío" })
  nombreCompleto: string;

  @Transform(vacioAUndefined)
  @IsString()
  @IsOptional()
  telefono?: string;

  @Transform(vacioAUndefined)
  @IsEmail({}, { message: "El correo electrónico no es válido" })
  @IsOptional()
  email?: string;

  @Transform(vacioAUndefined)
  @IsString()
  @IsOptional()
  metodoPagoPreferido?: string;

  @Transform(vacioAUndefined)
  @IsString()
  @IsOptional()
  notas?: string;
}
