import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ReciboDigital } from "./entidades/recibo-digital.entidad";
import { RecibosServicio } from "./recibos.servicio";
import { RecibosControlador } from "./recibos.controlador";
import { PdfModulo } from "../pdf/pdf.modulo";

@Module({
  imports: [TypeOrmModule.forFeature([ReciboDigital]), PdfModulo],
  controllers: [RecibosControlador],
  providers: [RecibosServicio],
  exports: [RecibosServicio],
})
export class RecibosModulo {}
