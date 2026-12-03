import { IsString, IsOptional, IsEmail, IsBoolean } from "class-validator";
import { Transform } from "class-transformer";
import {
  recortarTexto,
  vacioAUndefined,
} from "../../../comun/utilidades/normalizacion-catalogo";

export class ActualizarClienteDto {
  @Transform(recortarTexto)
  @IsString()
  @IsOptional()
  nombreCompleto?: string;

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

  @IsBoolean()
  @IsOptional()
  activo?: boolean;
}
