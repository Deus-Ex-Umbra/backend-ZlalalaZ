import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Brackets, DataSource, Repository } from "typeorm";
import {
  EstadoRecibo,
  ItemRecibo,
  ReciboDigital,
} from "./entidades/recibo-digital.entidad";
import { CrearReciboDto, ItemReciboDto } from "./dto/crear-recibo.dto";
import { ActualizarReciboDto } from "./dto/actualizar-recibo.dto";
import { FiltrosRecibosDto } from "./dto/filtros-recibos.dto";
import { PdfPuppeteerServicio } from "../pdf/pdf-puppeteer.servicio";
import { UsuarioAutenticado } from "../autenticacion/decoradores/usuario-actual.decorador";

const redondear = (valor: number): number => Math.round(valor * 100) / 100;

const escaparHtml = (valor: string | number | null | undefined): string =>
  String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const formatearBs = (valor: number): string =>
  `Bs ${Number(valor).toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatearFecha = (fecha: string): string => {
  const [anio, mes, dia] = String(fecha).slice(0, 10).split("-");
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : String(fecha);
};

@Injectable()
export class RecibosServicio implements OnModuleInit {
  private readonly registro = new Logger(RecibosServicio.name);

  constructor(
    @InjectRepository(ReciboDigital)
    private readonly reciboRepositorio: Repository<ReciboDigital>,
    private readonly dataSource: DataSource,
    private readonly pdfServicio: PdfPuppeteerServicio,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.dataSource.query(
        "CREATE SEQUENCE IF NOT EXISTS secuencia_recibo_digital START 1",
      );
      await this.dataSource.query(
        `CREATE TABLE IF NOT EXISTS recibos_digitales (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          numero_recibo varchar(20) UNIQUE NOT NULL,
          fecha_emision date NOT NULL,
          nombre_receptor varchar(200) NOT NULL,
          documento_receptor varchar(50),
          telefono_receptor varchar(50),
          nombre_entrega varchar(200) NOT NULL,
          items jsonb NOT NULL DEFAULT '[]'::jsonb,
          total_bs decimal(10,2) NOT NULL DEFAULT 0,
          observaciones text,
          estado varchar(20) NOT NULL DEFAULT 'EMITIDO',
          creado_por_usuario_id uuid,
          creado_por_nombre varchar(200),
          creado_en timestamp DEFAULT CURRENT_TIMESTAMP,
          actualizado_en timestamp DEFAULT CURRENT_TIMESTAMP
        )`,
      );
      await this.dataSource.query(
        "CREATE INDEX IF NOT EXISTS idx_recibos_fecha_emision ON recibos_digitales (fecha_emision)",
      );
      await this.dataSource.query(
        "CREATE INDEX IF NOT EXISTS idx_recibos_estado ON recibos_digitales (estado)",
      );
    } catch (errDb) {
      this.registro.warn(`Aviso en DDL de recibos_digitales: ${errDb}`);
    }

    try {
      const [{ maximo }] = await this.dataSource.query(
        `SELECT COALESCE(MAX(NULLIF(regexp_replace(numero_recibo, '\\D', '', 'g'), '')::int), 0) AS maximo
         FROM recibos_digitales`,
      );
      const [estado] = await this.dataSource.query(
        'SELECT last_value::int AS "ultimo", is_called AS "yaUsada" FROM secuencia_recibo_digital',
      );
      const maximoNum = Number(maximo);
      const actual = estado?.yaUsada ? Number(estado.ultimo) : 0;
      if (maximoNum > actual) {
        await this.dataSource.query(
          "SELECT setval('secuencia_recibo_digital', $1, true)",
          [maximoNum],
        );
        this.registro.log(`Secuencia de recibos sincronizada en ${maximoNum}`);
      }
    } catch (errSeq) {
      this.registro.warn(
        `Aviso al sincronizar secuencia_recibo_digital: ${errSeq}`,
      );
    }
  }

  private normalizarItems(items: ItemReciboDto[] | undefined): {
    items: ItemRecibo[];
    total: number;
  } {
    if (!Array.isArray(items) || items.length === 0) {
      throw new BadRequestException({
        codigo: "ERR-REC-002",
        mensaje: "El recibo debe contener al menos un ítem",
      });
    }
    const normalizados = items.map((item) => {
      const cantidad = Number(item.cantidad);
      const precioUnitario = Number(item.precioUnitario);
      const descripcion = String(item.descripcion ?? "").trim();
      if (
        !descripcion ||
        !Number.isFinite(cantidad) ||
        cantidad <= 0 ||
        !Number.isFinite(precioUnitario) ||
        precioUnitario < 0
      ) {
        throw new BadRequestException({
          codigo: "ERR-REC-002",
          mensaje: "Ítems del recibo inválidos (descripción, cantidad o precio)",
        });
      }
      return {
        descripcion,
        tallaODetalle: String(item.tallaODetalle ?? "").trim(),
        cantidad,
        precioUnitario: redondear(precioUnitario),
        subtotal: redondear(cantidad * precioUnitario),
      };
    });
    const total = redondear(
      normalizados.reduce((suma, i) => suma + Number(i.subtotal), 0),
    );
    return { items: normalizados, total };
  }

  private hoy(): string {
    return new Date().toISOString().slice(0, 10);
  }

  async listar(filtros: FiltrosRecibosDto): Promise<ReciboDigital[]> {
    const qb = this.reciboRepositorio.createQueryBuilder("r");
    if (filtros.busqueda?.trim()) {
      const termino = `%${filtros.busqueda.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where("r.numeroRecibo ILIKE :termino", { termino })
            .orWhere("r.nombreReceptor ILIKE :termino", { termino })
            .orWhere("r.documentoReceptor ILIKE :termino", { termino })
            .orWhere("r.nombreEntrega ILIKE :termino", { termino });
        }),
      );
    }
    if (filtros.fechaInicio) {
      qb.andWhere("r.fechaEmision >= :fi", { fi: filtros.fechaInicio });
    }
    if (filtros.fechaFin) {
      qb.andWhere("r.fechaEmision <= :ff", { ff: filtros.fechaFin });
    }
    if (filtros.estado) {
      qb.andWhere("r.estado = :estado", { estado: filtros.estado });
    }
    return qb
      .orderBy("r.fechaEmision", "DESC")
      .addOrderBy("r.creadoEn", "DESC")
      .getMany();
  }

  async obtenerPorId(id: string): Promise<ReciboDigital> {
    const recibo = await this.reciboRepositorio.findOne({ where: { id } });
    if (!recibo) {
      throw new NotFoundException({
        codigo: "ERR-REC-001",
        mensaje: `Recibo con ID ${id} no encontrado`,
      });
    }
    return recibo;
  }

  async crear(
    dto: CrearReciboDto,
    usuario?: UsuarioAutenticado | null,
  ): Promise<ReciboDigital> {
    const { items, total } = this.normalizarItems(dto.items);
    const [{ siguiente }] = await this.dataSource.query(
      "SELECT nextval('secuencia_recibo_digital')::int AS siguiente",
    );
    const numeroRecibo = `REC-${String(siguiente).padStart(4, "0")}`;
    const recibo = this.reciboRepositorio.create({
      numeroRecibo,
      fechaEmision: dto.fechaEmision?.slice(0, 10) || this.hoy(),
      nombreReceptor: dto.nombreReceptor.trim(),
      documentoReceptor: dto.documentoReceptor?.trim() || null,
      telefonoReceptor: dto.telefonoReceptor?.trim() || null,
      nombreEntrega: dto.nombreEntrega.trim(),
      items,
      totalBs: total,
      observaciones: dto.observaciones?.trim() || null,
      estado: EstadoRecibo.EMITIDO,
      creadoPorUsuarioId: usuario?.id ?? null,
      creadoPorNombre: usuario?.nombre ?? null,
    });
    return this.reciboRepositorio.save(recibo);
  }

  async actualizar(
    id: string,
    dto: ActualizarReciboDto,
  ): Promise<ReciboDigital> {
    const recibo = await this.obtenerPorId(id);
    if (recibo.estado === EstadoRecibo.ANULADO) {
      throw new BadRequestException({
        codigo: "ERR-REC-003",
        mensaje: "Un recibo anulado no puede editarse",
      });
    }
    if (dto.items !== undefined) {
      const { items, total } = this.normalizarItems(dto.items);
      recibo.items = items;
      recibo.totalBs = total;
    }
    if (dto.fechaEmision) recibo.fechaEmision = dto.fechaEmision.slice(0, 10);
    if (dto.nombreReceptor !== undefined)
      recibo.nombreReceptor = dto.nombreReceptor.trim();
    if (dto.documentoReceptor !== undefined)
      recibo.documentoReceptor = dto.documentoReceptor.trim() || null;
    if (dto.telefonoReceptor !== undefined)
      recibo.telefonoReceptor = dto.telefonoReceptor.trim() || null;
    if (dto.nombreEntrega !== undefined)
      recibo.nombreEntrega = dto.nombreEntrega.trim();
    if (dto.observaciones !== undefined)
      recibo.observaciones = dto.observaciones.trim() || null;
    return this.reciboRepositorio.save(recibo);
  }

  async anular(id: string): Promise<ReciboDigital> {
    const recibo = await this.obtenerPorId(id);
    if (recibo.estado === EstadoRecibo.ANULADO) {
      return recibo;
    }
    recibo.estado = EstadoRecibo.ANULADO;
    return this.reciboRepositorio.save(recibo);
  }

  async generarPdf(id: string): Promise<{ buffer: Buffer; nombre: string }> {
    const recibo = await this.obtenerPorId(id);
    try {
      const buffer = await this.pdfServicio.generarPdfDesdeHtml(
        this.construirHtml(recibo),
        {
          formato: "A5",
          margenes: { top: "10mm", right: "10mm", bottom: "10mm", left: "10mm" },
        },
      );
      return { buffer, nombre: `${recibo.numeroRecibo}.pdf` };
    } catch (error) {
      this.registro.error(`Fallo al generar PDF de recibo: ${error}`);
      throw new InternalServerErrorException({
        codigo: "ERR-REC-004",
        mensaje: "No se pudo generar el PDF del recibo",
      });
    }
  }

  private construirHtml(recibo: ReciboDigital): string {
    const logo = this.pdfServicio.obtenerLogoOficialDataUrl();
    const logoHtml = logo
      ? `<img class="logo" src="${logo}" alt="Tienda LA, LA, LA" />`
      : "";
    const filas = recibo.items
      .map(
        (i) => `<tr>
          <td>${escaparHtml(i.descripcion)}</td>
          <td class="c">${escaparHtml(i.tallaODetalle || "—")}</td>
          <td class="c">${escaparHtml(i.cantidad)}</td>
          <td class="r">${formatearBs(Number(i.precioUnitario))}</td>
          <td class="r">${formatearBs(Number(i.subtotal))}</td>
        </tr>`,
      )
      .join("");
    const anulado =
      recibo.estado === EstadoRecibo.ANULADO
        ? `<div class="anulado">ANULADO</div>`
        : "";
    const dato = (etiqueta: string, valor: string | null): string =>
      valor
        ? `<div><span class="et">${etiqueta}:</span> ${escaparHtml(valor)}</div>`
        : "";
    return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1a1a1a; font-size: 11px; margin: 0; position: relative; }
  .cab { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #1a1a1a; padding-bottom: 8px; }
  .marca { display: flex; align-items: center; gap: 10px; }
  .logo { height: 54px; width: auto; }
  .marca h1 { font-size: 15px; margin: 0; }
  .marca p { margin: 2px 0 0; color: #555; font-size: 10px; }
  .ins { text-align: right; }
  .insignia { display: inline-block; background: #1a1a1a; color: #fff; padding: 4px 10px; border-radius: 4px; font-weight: bold; letter-spacing: 1px; font-size: 11px; }
  .num { margin-top: 4px; font-size: 13px; font-weight: bold; }
  .datos { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; margin: 10px 0; }
  .et { font-weight: bold; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th { background: #f0f0f0; text-align: left; padding: 5px; border: 1px solid #ccc; font-size: 10px; }
  td { padding: 5px; border: 1px solid #ddd; }
  .c { text-align: center; } .r { text-align: right; }
  .total { text-align: right; font-size: 14px; font-weight: bold; margin-top: 8px; }
  .obs { margin-top: 8px; font-style: italic; color: #444; }
  .firmas { display: flex; justify-content: space-between; gap: 40px; margin-top: 48px; }
  .firma { flex: 1; text-align: center; }
  .linea { border-top: 1px solid #1a1a1a; padding-top: 4px; font-weight: bold; }
  .sub { color: #555; font-size: 10px; margin-top: 2px; }
  .nota { margin-top: 22px; text-align: center; color: #666; font-size: 9px; border-top: 1px dashed #aaa; padding-top: 6px; }
  .anulado { position: absolute; top: 40%; left: 15%; font-size: 70px; color: rgba(200,0,0,0.25); transform: rotate(-25deg); font-weight: bold; }
</style></head><body>
  ${anulado}
  <div class="cab">
    <div class="marca">${logoHtml}<div><h1>Tienda LA, LA, LA</h1><p>Calzados Brasileños</p></div></div>
    <div class="ins"><span class="insignia">RECIBO DIGITAL</span><div class="num">${escaparHtml(recibo.numeroRecibo)}</div><div>Fecha: ${escaparHtml(formatearFecha(recibo.fechaEmision))}</div></div>
  </div>
  <div class="datos">
    <div><span class="et">Receptor:</span> ${escaparHtml(recibo.nombreReceptor)}</div>
    ${dato("Documento", recibo.documentoReceptor)}
    ${dato("Teléfono", recibo.telefonoReceptor)}
    <div><span class="et">Entrega:</span> ${escaparHtml(recibo.nombreEntrega)}</div>
  </div>
  <table>
    <thead><tr><th>Producto</th><th class="c">Talla / Detalle</th><th class="c">Cant.</th><th class="r">P. Unit.</th><th class="r">Subtotal</th></tr></thead>
    <tbody>${filas}</tbody>
  </table>
  <div class="total">TOTAL: ${formatearBs(Number(recibo.totalBs))}</div>
  ${recibo.observaciones ? `<div class="obs">Observaciones: ${escaparHtml(recibo.observaciones)}</div>` : ""}
  <div class="firmas">
    <div class="firma"><div class="linea">Recibí conforme</div><div class="sub">${escaparHtml(recibo.nombreReceptor)}</div></div>
    <div class="firma"><div class="linea">Entregué conforme</div><div class="sub">${escaparHtml(recibo.nombreEntrega)}</div></div>
  </div>
  <div class="nota">Comprobante interno de entrega / venta — Sin valor fiscal</div>
</body></html>`;
  }
}
