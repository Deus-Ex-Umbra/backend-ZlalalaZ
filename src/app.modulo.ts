import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Calzado } from "./modulos/calzados/entidades/calzado.entidad";
import { Venta } from "./modulos/ventas/entidades/venta.entidad";
import { DetalleVenta } from "./modulos/ventas/entidades/detalle-venta.entidad";
import { Banco } from "./modulos/ventas/entidades/banco.entidad";
import { IngresoMercancia } from "./modulos/ingresos/entidades/ingreso-mercancia.entidad";
import { Proveedor } from "./modulos/ingresos/entidades/proveedor.entidad";
import { GastoCajaChica } from "./modulos/gastos/entidades/gasto-caja-chica.entidad";
import { Usuario } from "./modulos/usuarios/entidades/usuario.entidad";
import { Cliente } from "./modulos/clientes/entidades/cliente.entidad";
import { ArchivoAlmacenamiento } from "./modulos/almacenamiento/entidades/archivo-almacenamiento.entidad";
import { LogAuditoria } from "./modulos/auditoria/entidades/log-auditoria.entidad";
import { ReciboDigital } from "./modulos/recibos/entidades/recibo-digital.entidad";
import { CalzadosModulo } from "./modulos/calzados/calzados.modulo";
import { IngresosModulo } from "./modulos/ingresos/ingresos.modulo";
import { VentasModulo } from "./modulos/ventas/ventas.modulo";
import { GastosModulo } from "./modulos/gastos/gastos.modulo";
import { PanelCentralModulo } from "./modulos/panel-central/panel-central.modulo";
import { AlmacenamientoModulo } from "./modulos/almacenamiento/almacenamiento.modulo";
import { SupabaseModulo } from "./modulos/supabase/supabase.modulo";
import { UsuariosModulo } from "./modulos/usuarios/usuarios.modulo";
import { AutenticacionModulo } from "./modulos/autenticacion/autenticacion.modulo";
import { ClientesModulo } from "./modulos/clientes/clientes.modulo";
import { AuditoriaModulo } from "./modulos/auditoria/auditoria.modulo";
import { PdfModulo } from "./modulos/pdf/pdf.modulo";
import { RecibosModulo } from "./modulos/recibos/recibos.modulo";
import { AuditoriaInterceptor } from "./modulos/auditoria/auditoria.interceptor";
import { validarEntorno } from "./comun/configuracion/seguridad.configuracion";
import { WebhookSyncInterceptor } from "./comun/interceptores/webhook-sync.interceptor";
import { SaludControlador } from "./salud.controlador";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validarEntorno,
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const urlDb = configService.get<string>("DATABASE_URL");
        const esProduccion =
          configService.get<string>("NODE_ENV") === "production";

        if (urlDb) {
          return {
            type: "postgres",
            url: urlDb,
            entities: [
              Calzado,
              Venta,
              DetalleVenta,
              Banco,
              IngresoMercancia,
              Proveedor,
              GastoCajaChica,
              Usuario,
              Cliente,
              ArchivoAlmacenamiento,
              LogAuditoria,
              ReciboDigital,
            ],
            synchronize: false, // Desactivado: synchronize causa timeout con el pooler de Supabase en Vercel
            ssl: { rejectUnauthorized: false },
            extra: {
              max: 2,
              connectionTimeoutMillis: 5000,
              ssl: { rejectUnauthorized: false },
            },
          };
        }

        return {
          type: "postgres",
          host: configService.get<string>("DB_HOST", "127.0.0.1"),
          port: parseInt(configService.get<string>("DB_PORT", "5432"), 10),
          username: configService.get<string>("DB_USERNAME", "postgres"),
          password: configService.get<string>("DB_PASSWORD", "postgres"),
          database: configService.get<string>(
            "DB_DATABASE",
            "lalala_calzado_db",
          ),
          entities: [
            Calzado,
            Venta,
            DetalleVenta,
            Banco,
            IngresoMercancia,
            Proveedor,
            GastoCajaChica,
            Usuario,
            Cliente,
            ArchivoAlmacenamiento,
            LogAuditoria,
            ReciboDigital,
          ],
          synchronize: false,
        };
      },
    }),
    SupabaseModulo,
    AlmacenamientoModulo,
    CalzadosModulo,
    IngresosModulo,
    VentasModulo,
    GastosModulo,
    PanelCentralModulo,
    UsuariosModulo,
    AutenticacionModulo,
    ClientesModulo,
    AuditoriaModulo,
    PdfModulo,
    RecibosModulo,
  ],
  controllers: [SaludControlador],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditoriaInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: WebhookSyncInterceptor,
    },
  ],
})
export class AppModulo {}
