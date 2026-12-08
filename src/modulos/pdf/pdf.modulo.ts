import { Module } from "@nestjs/common";
import { PdfPuppeteerServicio } from "./pdf-puppeteer.servicio";

/** Módulo transversal de generación de PDF con Puppeteer. */
@Module({
  providers: [PdfPuppeteerServicio],
  exports: [PdfPuppeteerServicio],
})
export class PdfModulo {}
