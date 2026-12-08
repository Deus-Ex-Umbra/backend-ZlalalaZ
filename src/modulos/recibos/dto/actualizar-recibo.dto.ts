import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from "class-validator";
import { ItemReciboDto } from "./crear-recibo.dto";

export class ActualizarReciboDto {
  @IsDateString()
  @IsOptional()
  fechaEmision?: string;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  @MaxLength(200)
  nombreReceptor?: string;

  @IsString()
  @IsOptional()
  @MaxLength(50)
  documentoReceptor?: string;

  @IsString()
  @IsOptional()
  @MaxLength(50)
  telefonoReceptor?: string;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  @MaxLength(200)
  nombreEntrega?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ItemReciboDto)
  @IsOptional()
  items?: ItemReciboDto[];

  @IsString()
  @IsOptional()
  @MaxLength(1000)
  observaciones?: string;
}
