import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import { existsSync } from "fs";
import { dirname, join } from "path";
import * as puppeteer from "puppeteer-core";
import { LOGO_LALALA_BASE64, LOGO_LALALA_MIME } from "./logo-lalala";

export interface OpcionesPdf {
  formato?: "A4" | "Letter" | "A5";
  horizontal?: boolean;
  margenes?: {
    top?: string;
    right?: string;
    bottom?: string;
    left?: string;
  };
  displayHeaderFooter?: boolean;
  headerTemplate?: string;
  footerTemplate?: string;
}

/** Forma mínima del módulo `@sparticuz/chromium` (ESM) que utilizamos. */
interface ChromiumServerless {
  args: string[];
  executablePath: (input?: string) => Promise<string>;
  setGraphicsMode?: boolean;
}

const MARGENES_POR_DEFECTO = {
  top: "16mm",
  right: "12mm",
  bottom: "18mm",
  left: "12mm",
};

const TIEMPO_MAXIMO_CONTENIDO_MS = 30000;

const ARGUMENTOS_LOCALES = [
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-dev-shm-usage",
  "--disable-gpu",
  "--font-render-hinting=none",
];

/**
 * Servicio transversal que convierte HTML en PDF con Puppeteer.
 * - Vercel / AWS Lambda: usa `@sparticuz/chromium` (binario comprimido).
 * - Desarrollo local: usa Chrome / Edge / Chromium instalado en el equipo
 *   (`PUPPETEER_EXECUTABLE_PATH` o rutas estándar por sistema operativo).
 */
@Injectable()
export class PdfPuppeteerServicio {
  private readonly registro = new Logger(PdfPuppeteerServicio.name);

  /** Logotipo oficial como Data URL (embebido, sin archivos externos). */
  obtenerLogoOficialDataUrl(): string | null {
    if (!LOGO_LALALA_BASE64) {
      return null;
    }
    return `data:${LOGO_LALALA_MIME};base64,${LOGO_LALALA_BASE64}`;
  }

  async generarPdfDesdeHtml(
    html: string,
    opciones: OpcionesPdf = {},
  ): Promise<Buffer> {
    let navegador: puppeteer.Browser | null = null;
    let pagina: puppeteer.Page | null = null;

    try {
      navegador = await this.iniciarNavegador();
      pagina = await navegador.newPage();
      await pagina.setContent(html, {
        waitUntil: "load",
        timeout: TIEMPO_MAXIMO_CONTENIDO_MS,
      });
      await pagina.emulateMediaType("print");

      const mostrarEncabezadoPie = opciones.displayHeaderFooter === true;
      const pdf = await pagina.pdf({
        format: opciones.formato ?? "A4",
        landscape: opciones.horizontal === true,
        printBackground: true,
        margin: { ...MARGENES_POR_DEFECTO, ...(opciones.margenes ?? {}) },
        displayHeaderFooter: mostrarEncabezadoPie,
        headerTemplate: mostrarEncabezadoPie
          ? (opciones.headerTemplate ?? "<span></span>")
          : undefined,
        footerTemplate: mostrarEncabezadoPie
          ? (opciones.footerTemplate ?? "<span></span>")
          : undefined,
        timeout: TIEMPO_MAXIMO_CONTENIDO_MS,
      });
      return Buffer.from(pdf);
    } catch (error: unknown) {
      if (
        error instanceof InternalServerErrorException &&
        typeof error.getResponse() === "object"
      ) {
        throw error;
      }
      const detalle = error instanceof Error ? error.message : String(error);
      this.registro.error(`ERR-PDF-001: ${detalle}`);
      throw new InternalServerErrorException({
        codigo: "ERR-PDF-001",
        mensaje: "No se pudo generar el PDF. Intente nuevamente en unos instantes.",
      });
    } finally {
      if (pagina) {
        await pagina.close().catch(() => undefined);
      }
      if (navegador) {
        await navegador.close().catch(() => undefined);
      }
    }
  }

  private esEntornoServerless(): boolean {
    return Boolean(
      process.env.VERCEL ||
        process.env.AWS_LAMBDA_FUNCTION_NAME ||
        process.env.AWS_EXECUTION_ENV,
    );
  }

  private async iniciarNavegador(): Promise<puppeteer.Browser> {
    if (this.esEntornoServerless()) {
      const chromium = this.cargarChromiumServerless();
      try {
        chromium.setGraphicsMode = false;
      } catch {
        // Versiones sin este ajuste: se ignora.
      }
      let entradaChromium = process.env.CHROMIUM_REMOTO_URL?.trim() || undefined;
      if (!entradaChromium) {
        try {
          const rutaBin = join(
            dirname(require.resolve("@sparticuz/chromium")),
            "..",
            "bin",
          );
          if (existsSync(rutaBin)) {
            entradaChromium = rutaBin;
          }
        } catch {
          // Usa la ruta por defecto interna de @sparticuz/chromium.
        }
      }

      return puppeteer.launch({
        args: chromium.args,
        executablePath: await chromium.executablePath(entradaChromium),
        headless: "shell",
      });
    }

    const rutaEjecutable = this.buscarNavegadorLocal();
    if (!rutaEjecutable) {
      throw new InternalServerErrorException({
        codigo: "ERR-PDF-001",
        mensaje:
          "No se encontró Chrome, Edge o Chromium instalado. Defina PUPPETEER_EXECUTABLE_PATH con la ruta del navegador.",
      });
    }
    return puppeteer.launch({
      executablePath: rutaEjecutable,
      args: ARGUMENTOS_LOCALES,
      headless: true,
    });
  }

  /**
   * `@sparticuz/chromium` es un paquete ESM. En Node >= 22.12 (requerido por el
   * paquete) `require` puede cargarlo (require(esm)); además `require` literal
   * permite que el empaquetado de Vercel incluya el módulo y sus binarios.
   */
  private cargarChromiumServerless(): ChromiumServerless {
     
    const modulo = require("@sparticuz/chromium") as {
      default?: ChromiumServerless;
    } & ChromiumServerless;
    return modulo.default ?? modulo;
  }

  private buscarNavegadorLocal(): string | null {
    const candidatos: string[] = [];
    const variable = process.env.PUPPETEER_EXECUTABLE_PATH?.trim();
    if (variable) {
      candidatos.push(variable);
    }
    const chromeBin = process.env.CHROME_BIN?.trim();
    if (chromeBin) {
      candidatos.push(chromeBin);
    }

    if (process.platform === "win32") {
      const raices = [
        process.env["ProgramFiles"],
        process.env["ProgramFiles(x86)"],
        process.env["LOCALAPPDATA"],
      ].filter((r): r is string => Boolean(r));
      for (const raiz of raices) {
        candidatos.push(
          join(raiz, "Google", "Chrome", "Application", "chrome.exe"),
          join(raiz, "Microsoft", "Edge", "Application", "msedge.exe"),
          join(raiz, "Chromium", "Application", "chrome.exe"),
          join(raiz, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
        );
      }
    } else if (process.platform === "darwin") {
      candidatos.push(
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
      );
    } else {
      candidatos.push(
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/snap/bin/chromium",
        "/usr/bin/microsoft-edge",
      );
    }

    return candidatos.find((ruta) => existsSync(ruta)) ?? null;
  }
}
