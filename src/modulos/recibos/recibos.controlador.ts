import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from "@nestjs/common";
import type { Response } from "express";
import { RecibosServicio } from "./recibos.servicio";
import { CrearReciboDto } from "./dto/crear-recibo.dto";
import { ActualizarReciboDto } from "./dto/actualizar-recibo.dto";
import { FiltrosRecibosDto } from "./dto/filtros-recibos.dto";
import { RespuestaApi } from "../../comun/interfaces/respuesta-api.interfaz";
import { GuardiaJwt } from "../autenticacion/guardias/guardia-jwt";
import { GuardiaRoles } from "../autenticacion/guardias/guardia-roles";
import { RolesRequeridos } from "../autenticacion/decoradores/roles-requeridos.decorador";
import {
  UsuarioActual,
  UsuarioAutenticado,
} from "../autenticacion/decoradores/usuario-actual.decorador";
import { RolUsuario } from "../usuarios/enums/rol-usuario.enum";

@Controller("recibos")
@UseGuards(GuardiaJwt, GuardiaRoles)
@RolesRequeridos(RolUsuario.ADMINISTRADOR, RolUsuario.VENDEDOR)
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class RecibosControlador {
  constructor(private readonly recibosServicio: RecibosServicio) {}

  @Get()
  async listar(@Query() filtros: FiltrosRecibosDto): Promise<RespuestaApi> {
    return {
      exito: true,
      datos: await this.recibosServicio.listar(filtros),
      marcaTiempo: new Date().toISOString(),
    };
  }

  @Get(":id/pdf")
  async descargarPdf(
    @Param("id", ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { buffer, nombre } = await this.recibosServicio.generarPdf(id);
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${nombre}"`,
      "Content-Length": String(buffer.length),
      "Cache-Control": "no-store",
    });
    res.end(buffer);
  }

  @Get(":id")
  async obtener(
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<RespuestaApi> {
    return {
      exito: true,
      datos: await this.recibosServicio.obtenerPorId(id),
      marcaTiempo: new Date().toISOString(),
    };
  }

  @Post()
  async crear(
    @Body() dto: CrearReciboDto,
    @UsuarioActual() usuario?: UsuarioAutenticado,
  ): Promise<RespuestaApi> {
    return {
      exito: true,
      datos: await this.recibosServicio.crear(dto, usuario),
      mensaje: "Recibo digital emitido correctamente",
      marcaTiempo: new Date().toISOString(),
    };
  }

  @Put(":id")
  async actualizar(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ActualizarReciboDto,
  ): Promise<RespuestaApi> {
    return {
      exito: true,
      datos: await this.recibosServicio.actualizar(id, dto),
      mensaje: "Recibo digital actualizado correctamente",
      marcaTiempo: new Date().toISOString(),
    };
  }

  @Patch(":id/anular")
  async anular(@Param("id", ParseUUIDPipe) id: string): Promise<RespuestaApi> {
    return {
      exito: true,
      datos: await this.recibosServicio.anular(id),
      mensaje: "Recibo digital anulado correctamente",
      marcaTiempo: new Date().toISOString(),
    };
  }
}
