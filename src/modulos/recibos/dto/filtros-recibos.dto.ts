import { IsEnum, IsOptional, IsString, Matches } from "class-validator";
import { EstadoRecibo } from "../entidades/recibo-digital.entidad";

export class FiltrosRecibosDto {
  @IsOptional()
  @IsString()
  busqueda?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fechaInicio?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  fechaFin?: string;

  @IsOptional()
  @IsEnum(EstadoRecibo)
  estado?: EstadoRecibo;
}
