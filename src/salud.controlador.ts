import { Controller, Get } from "@nestjs/common";

/**
 * Controlador público de verificación de salud para despliegues en Vercel y clientes Tauri/Android.
 * Expone `GET /api/v1/salud` bajo el prefijo global `api/v1`.
 */
@Controller("salud")
export class SaludControlador {
  @Get()
  obtenerSalud() {
    return {
      exito: true,
      estado: "ok",
      servicio: "lalala-backend",
      marcaTiempo: new Date().toISOString(),
    };
  }
}
