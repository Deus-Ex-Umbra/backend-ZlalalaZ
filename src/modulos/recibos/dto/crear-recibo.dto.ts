import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

export class ItemReciboDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  descripcion: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  tallaODetalle?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  cantidad: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  precioUnitario: number;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  subtotal?: number;
}

export class CrearReciboDto {
  @IsDateString()
  @IsOptional()
  fechaEmision?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  nombreReceptor: string;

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
  @MaxLength(200)
  nombreEntrega: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ItemReciboDto)
  items: ItemReciboDto[];

  @IsString()
  @IsOptional()
  @MaxLength(1000)
  observaciones?: string;
}
