import { IsOptional, IsString, Matches } from "class-validator";

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Filtros opcionales de la Planilla para Banco.
 * Por defecto (sin filtros) se devuelve todo el histórico de ventas válidas.
 */
export class FiltrosPlanillaBancoDto {
  @IsOptional()
  @IsString()
  @Matches(PATRON_FECHA, {
    message: "fechaInicio debe tener el formato YYYY-MM-DD",
  })
  fechaInicio?: string;

  @IsOptional()
  @IsString()
  @Matches(PATRON_FECHA, {
    message: "fechaFin debe tener el formato YYYY-MM-DD",
  })
  fechaFin?: string;
}
