import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  Req,
  Res,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { IsString, IsNotEmpty } from "class-validator";
import { Request, Response } from "express";
import {
  AlmacenamientoServicio,
  ResultadoSubida,
  ResultadoVerificacionImagen,
  UsoAlmacenamiento,
} from "./almacenamiento.servicio";
import { RespuestaApi } from "../../comun/interfaces/respuesta-api.interfaz";

export class VerificarImagenAlmacenamientoDto {
  @IsString({ message: "La URL de la imagen debe ser texto" })
  @IsNotEmpty({ message: "La URL de la imagen es obligatoria" })
  url: string;
}

const MIMETYPES_PERMITIDOS = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);

const TAMANO_MAXIMO_BYTES = 10 * 1024 * 1024; // 10MB pre-compresión

@Controller("almacenamiento")
export class AlmacenamientoControlador {
  constructor(
    private readonly almacenamientoServicio: AlmacenamientoServicio,
  ) {}

  private extraerOrigenPublicoDePeticion(peticion: Request): string | undefined {
    const protoCabecera = peticion.headers["x-forwarded-proto"];
    const protoBruto = Array.isArray(protoCabecera)
      ? protoCabecera[0]
      : protoCabecera;
    const protocolo = (
      protoBruto
        ? protoBruto.split(",")[0].trim()
        : peticion.protocol || "https"
    )
      .replace(/:$/, "")
      .toLowerCase();

    const hostCabecera =
      peticion.headers["x-forwarded-host"] ||
      (typeof peticion.get === "function"
        ? peticion.get("host")
        : peticion.headers["host"]);
    const hostBruto = Array.isArray(hostCabecera)
      ? hostCabecera[0]
      : hostCabecera;
    const host = hostBruto ? hostBruto.split(",")[0].trim() : "";

    if (
      host &&
      !/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?$/i.test(host)
    ) {
      return `${protocolo === "http" ? "http" : "https"}://${host}`;
    }

    const origenEntorno =
      process.env.BACKEND_PUBLIC_URL || process.env.PUBLIC_URL;
    if (
      origenEntorno &&
      !/localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(origenEntorno)
    ) {
      return origenEntorno.trim().replace(/\/+$/, "");
    }

    return undefined;
  }

  @Get("uso")
  async obtenerUso(): Promise<RespuestaApi<UsoAlmacenamiento>> {
    const datos = await this.almacenamientoServicio.obtenerUsoEspacio();
    return {
      exito: true,
      mensaje: "Métricas de uso de almacenamiento obtenidas con éxito",
      datos,
      marcaTiempo: new Date().toISOString(),
    };
  }

  private parsearAnchoMiniatura(
    anchoBruto?: string | string[],
  ): number | undefined {
    const valor = Array.isArray(anchoBruto) ? anchoBruto[0] : anchoBruto;
    if (!valor) {
      return undefined;
    }
    const limpio = valor.trim();
    if (!limpio) {
      return undefined;
    }
    const numero = Number(limpio);
    if (!Number.isFinite(numero) || numero <= 0) {
      return undefined;
    }
    return this.almacenamientoServicio.normalizarAnchoMiniatura(numero);
  }

  private normalizarEtagParaComparacionDebil(etiqueta: string): string {
    const limpia = etiqueta.trim();
    return limpia.startsWith("W/") ? limpia.slice(2).trim() : limpia;
  }

  private coincideIfNoneMatch(
    cabeceraIfNoneMatch: string | string[] | undefined,
    etagActual: string,
  ): boolean {
    if (!cabeceraIfNoneMatch) {
      return false;
    }
    const texto = Array.isArray(cabeceraIfNoneMatch)
      ? cabeceraIfNoneMatch.join(",")
      : cabeceraIfNoneMatch;
    const etagNormalizado = this.normalizarEtagParaComparacionDebil(etagActual);

    return texto
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .some(
        (candidato) =>
          candidato === "*" ||
          this.normalizarEtagParaComparacionDebil(candidato) === etagNormalizado,
      );
  }

  private extraerPrimerParametro(
    bruto?: string | string[],
  ): string | undefined {
    const valor = Array.isArray(bruto) ? bruto[0] : bruto;
    if (!valor) {
      return undefined;
    }
    const limpio = valor.trim();
    return limpio.length > 0 ? limpio : undefined;
  }

  private esFlagDescargaActivo(
    descargarBruto?: string | string[],
    downloadBruto?: string | string[],
  ): boolean {
    const candidato =
      this.extraerPrimerParametro(descargarBruto) ??
      this.extraerPrimerParametro(downloadBruto);
    if (!candidato) {
      return false;
    }
    const lower = candidato.toLowerCase();
    return (
      lower === "1" || lower === "true" || lower === "si" || lower === "yes"
    );
  }

  private extensionDesdeMimetype(mimetype?: string): string {
    const mime = (mimetype || "").toLowerCase().trim();
    if (mime.includes("jpeg") || mime.includes("jpg")) return ".jpg";
    if (mime.includes("png")) return ".png";
    if (mime.includes("gif")) return ".gif";
    if (mime.includes("avif")) return ".avif";
    return ".webp";
  }

  private sanitizarNombreDescarga(
    nombreSolicitado: string | undefined,
    claveRespaldo: string,
    mimetype?: string,
  ): string {
    const baseClave = claveRespaldo.split(/[/\\]/).pop() || "imagen";
    const crudo = (nombreSolicitado || baseClave)
      .split(/[/\\]/)
      .pop() || "imagen";

    // Quitar caracteres de control, comillas y caracteres fuera de ASCII seguro
    let limpio = crudo
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^\.+/, "")
      .replace(/^-+|-+$/g, "");

    if (!limpio) {
      limpio = "imagen";
    }

    const extensionFallback = this.extensionDesdeMimetype(mimetype);
    const puntoIdx = limpio.lastIndexOf(".");
    const tieneExtensionValida =
      puntoIdx > 0 && puntoIdx < limpio.length - 1 && limpio.length - puntoIdx <= 6;

    if (!tieneExtensionValida) {
      limpio = `${limpio.slice(0, 120 - extensionFallback.length)}${extensionFallback}`;
    } else if (limpio.length > 120) {
      const ext = limpio.slice(puntoIdx);
      const raiz = limpio.slice(0, Math.max(1, 120 - ext.length));
      limpio = `${raiz}${ext}`;
    }

    return limpio;
  }

  @Get("archivo/:subcarpeta/:nombre")
  async obtenerArchivoPublico(
    @Param("subcarpeta") subcarpeta: string,
    @Param("nombre") nombre: string,
    @Query("w") anchoBruto: string | string[] | undefined,
    @Query("descargar") descargarBruto: string | string[] | undefined,
    @Query("download") downloadBruto: string | string[] | undefined,
    @Query("nombre") nombreDescargaBruto: string | string[] | undefined,
    @Req() peticion: Request,
    @Res() respuesta: Response,
  ): Promise<void> {
    const clave = `${subcarpeta}/${nombre}`;
    const esDescarga = this.esFlagDescargaActivo(descargarBruto, downloadBruto);
    // Al descargar siempre entregar la imagen en máxima resolución ignorando ?w=
    const anchoObjetivo = esDescarga
      ? undefined
      : this.parsearAnchoMiniatura(anchoBruto);
    const archivo = await this.almacenamientoServicio.obtenerImagenArchivo(
      clave,
      anchoObjetivo,
    );

    const claveSeguraEtag = archivo.clave.replace(/"/g, "");
    const etag = `W/"${claveSeguraEtag}-${archivo.etiquetaVariante}-${archivo.buffer.length}"`;

    respuesta.setHeader("ETag", etag);
    respuesta.setHeader(
      "Cache-Control",
      esDescarga
        ? "private, no-store"
        : "public, max-age=31536000, immutable",
    );
    respuesta.setHeader("Access-Control-Allow-Origin", "*");
    respuesta.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    respuesta.setHeader(
      "Access-Control-Expose-Headers",
      "Content-Disposition",
    );

    if (
      !esDescarga &&
      this.coincideIfNoneMatch(peticion.headers["if-none-match"], etag)
    ) {
      respuesta.status(304).end();
      return;
    }

    if (esDescarga) {
      const nombreDescarga = this.sanitizarNombreDescarga(
        this.extraerPrimerParametro(nombreDescargaBruto),
        archivo.clave,
        archivo.mimetype,
      );
      respuesta.setHeader(
        "Content-Disposition",
        `attachment; filename="${nombreDescarga}"`,
      );
    }

    respuesta.setHeader("Content-Type", archivo.mimetype || "image/webp");
    respuesta.setHeader("Content-Length", String(archivo.buffer.length));
    respuesta.status(200).send(archivo.buffer);
  }

  @Post("verificar")
  async verificarImagen(
    @Body() dto: VerificarImagenAlmacenamientoDto,
  ): Promise<RespuestaApi<ResultadoVerificacionImagen>> {
    const datos = await this.almacenamientoServicio.verificarExistenciaImagen(
      dto.url,
    );
    return {
      exito: true,
      mensaje: datos.accesible
        ? "Imagen verificada y accesible"
        : "La imagen no pudo ser verificada",
      datos,
      marcaTiempo: new Date().toISOString(),
    };
  }

  @Post("subir-imagen")
  @UseInterceptors(
    FileInterceptor("archivo", {
      limits: { fileSize: TAMANO_MAXIMO_BYTES },
    }),
  )
  async subirImagen(
    @UploadedFile() archivo: Express.Multer.File,
    @Req() peticion: Request,
  ): Promise<RespuestaApi<ResultadoSubida>> {
    if (!archivo || !archivo.buffer) {
      throw new BadRequestException({
        codigo: "ERR-ALM-002",
        mensaje: "No se ha proporcionado ningún archivo de imagen válido",
      });
    }

    const mime = (archivo.mimetype || "").toLowerCase().trim();
    if (!MIMETYPES_PERMITIDOS.has(mime)) {
      throw new BadRequestException({
        codigo: "ERR-ALM-003",
        mensaje: `Formato de imagen no soportado (${mime || "desconocido"}). Use JPEG, PNG, WebP, AVIF o GIF.`,
      });
    }

    if (archivo.size > TAMANO_MAXIMO_BYTES) {
      throw new BadRequestException({
        codigo: "ERR-ALM-004",
        mensaje: "La imagen supera el tamaño máximo permitido de 10 MB",
      });
    }

    const origenPublico = this.extraerOrigenPublicoDePeticion(peticion);
    const resultado = await this.almacenamientoServicio.subirImagenCalzado(
      archivo,
      "calzados",
      origenPublico,
    );
    return {
      exito: true,
      mensaje: "Imagen subida y comprimida en Nivel 3 exitosamente",
      datos: resultado,
      marcaTiempo: new Date().toISOString(),
    };
  }
}
