import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  OnModuleInit,
  Logger,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, Brackets, EntityManager } from "typeorm";
import { Calzado } from "./entidades/calzado.entidad";
import { CrearCalzadoDto } from "./dto/crear-calzado.dto";
import { ActualizarCalzadoDto } from "./dto/actualizar-calzado.dto";
import { ProgramarPromocionDto } from "./dto/programar-promocion.dto";
import {
  RegistrarColorCatalogoDto,
  ActualizarColorCatalogoDto,
  ColorRelacionadoCalzadoDto,
  CrearExtraCatalogoDto,
  ActualizarExtraCatalogoDto,
  CrearCategoriaCatalogoDto,
  ActualizarCategoriaCatalogoDto,
  CrearMarcaCatalogoDto,
  ActualizarMarcaCatalogoDto,
  CrearNombreProductoCatalogoDto,
  ActualizarNombreProductoCatalogoDto,
  TipoColorCatalogo,
  PatronColorCatalogo,
} from "./dto/catalogo-colores-extras.dto";
import {
  MARCA_SIN_DEFINIR,
  TALLA_UNICA,
  TipoProducto,
  calcularSegmentoTalla,
  describirTallasDisponibles,
  detectarTipoProducto,
  extraerMarca,
  limpiarEspacios,
  normalizarClaveTalla,
  normalizarCodigoProducto,
  normalizarMapaStockPorTalla as normalizarMapaCatalogo,
  normalizarNombreProducto,
  normalizarTalla,
  ordenarClavesTallas,
  resolverClaveTallaEnMapa,
  sumarStockPorTalla,
} from "../../comun/utilidades/normalizacion-catalogo";

export interface ColorCatalogoDetallado {
  id: string;
  nombre: string;
  tipo: TipoColorCatalogo;
  hexPrimario: string;
  coloresHex: string[];
  coloresNombres?: string[];
  patron: PatronColorCatalogo;
  descripcion?: string | null;
  activo: boolean;
  eliminadoEn?: string | null;
}

export interface ColorRelacionadoCalzado {
  id: string;
  nombre: string;
  tipo: TipoColorCatalogo;
  hexPrimario?: string;
  coloresHex?: string[];
  patron?: string;
  tallasAsociadas?: string[];
  orden?: number;
}

export interface ExtraCatalogoItem {
  id: string;
  nombre: string;
  descripcion?: string | null;
  activo: boolean;
  creadoEn?: string;
}

export interface CategoriaCatalogoItem {
  id: string;
  nombre: string;
  descripcion?: string | null;
  activo: boolean;
  totalCalzados?: number;
  creadoEn?: string;
}

export interface MarcaCatalogoItem {
  id: string;
  nombre: string;
  activo: boolean;
  totalCalzados?: number;
  creadoEn?: string;
}

export interface NombreProductoCatalogoItem {
  id: string;
  nombre: string;
  activo: boolean;
  totalCalzados?: number;
  creadoEn?: string;
}

export interface FiltrosCalzados {
  busqueda?: string;
  categoria?: string;
  marca?: string;
  talla?: string;
  segmentoTalla?: string;
  esExtra?: boolean;
  soloStockCritico?: boolean;
  estadoStock?: "critico" | "agotado" | "bajo" | "disponible" | string;
  pagina?: number;
  limite?: number;
}

const SEMILLA_COLORES_CATALOGO: Omit<ColorCatalogoDetallado, "id">[] = [
  {
    nombre: "Blanco",
    tipo: "NORMAL",
    hexPrimario: "#FFFFFF",
    coloresHex: ["#FFFFFF"],
    patron: "SOLIDO",
    descripcion: "Blanco puro clásico",
    activo: true,
  },
  {
    nombre: "Negro",
    tipo: "NORMAL",
    hexPrimario: "#111827",
    coloresHex: ["#111827"],
    patron: "SOLIDO",
    descripcion: "Negro intenso",
    activo: true,
  },
  {
    nombre: "Gris",
    tipo: "NORMAL",
    hexPrimario: "#6B7280",
    coloresHex: ["#6B7280"],
    patron: "SOLIDO",
    descripcion: "Gris neutro",
    activo: true,
  },
  {
    nombre: "Crema",
    tipo: "NORMAL",
    hexPrimario: "#F5F0E1",
    coloresHex: ["#F5F0E1"],
    patron: "SOLIDO",
    descripcion: "Tono crema suave",
    activo: true,
  },
  {
    nombre: "Beige",
    tipo: "NORMAL",
    hexPrimario: "#D8C8B8",
    coloresHex: ["#D8C8B8"],
    patron: "SOLIDO",
    descripcion: "Beige arena",
    activo: true,
  },
  {
    nombre: "Café",
    tipo: "NORMAL",
    hexPrimario: "#4E342E",
    coloresHex: ["#4E342E"],
    patron: "SOLIDO",
    descripcion: "Café oscuro tostado",
    activo: true,
  },
  {
    nombre: "Azul",
    tipo: "NORMAL",
    hexPrimario: "#2563EB",
    coloresHex: ["#2563EB"],
    patron: "SOLIDO",
    descripcion: "Azul clásico",
    activo: true,
  },
  {
    nombre: "Azul Marino",
    tipo: "NORMAL",
    hexPrimario: "#1E3A8A",
    coloresHex: ["#1E3A8A"],
    patron: "SOLIDO",
    descripcion: "Azul marino profundo",
    activo: true,
  },
  {
    nombre: "Celeste",
    tipo: "NORMAL",
    hexPrimario: "#38BDF8",
    coloresHex: ["#38BDF8"],
    patron: "SOLIDO",
    descripcion: "Celeste claro",
    activo: true,
  },
  {
    nombre: "Rojo",
    tipo: "NORMAL",
    hexPrimario: "#DC2626",
    coloresHex: ["#DC2626"],
    patron: "SOLIDO",
    descripcion: "Rojo vivo",
    activo: true,
  },
  {
    nombre: "Vino",
    tipo: "NORMAL",
    hexPrimario: "#7F1D1D",
    coloresHex: ["#7F1D1D"],
    patron: "SOLIDO",
    descripcion: "Vino tinto / guindo",
    activo: true,
  },
  {
    nombre: "Verde",
    tipo: "NORMAL",
    hexPrimario: "#16A34A",
    coloresHex: ["#16A34A"],
    patron: "SOLIDO",
    descripcion: "Verde clásico",
    activo: true,
  },
  {
    nombre: "Verde Militar",
    tipo: "NORMAL",
    hexPrimario: "#4D5D3B",
    coloresHex: ["#4D5D3B"],
    patron: "SOLIDO",
    descripcion: "Verde olivo militar",
    activo: true,
  },
  {
    nombre: "Amarillo",
    tipo: "NORMAL",
    hexPrimario: "#EAB308",
    coloresHex: ["#EAB308"],
    patron: "SOLIDO",
    descripcion: "Amarillo vibrante",
    activo: true,
  },
  {
    nombre: "Naranja",
    tipo: "NORMAL",
    hexPrimario: "#EA580C",
    coloresHex: ["#EA580C"],
    patron: "SOLIDO",
    descripcion: "Naranja cálido",
    activo: true,
  },
  {
    nombre: "Rosado",
    tipo: "NORMAL",
    hexPrimario: "#F472B6",
    coloresHex: ["#F472B6"],
    patron: "SOLIDO",
    descripcion: "Rosado suave",
    activo: true,
  },
  {
    nombre: "Lila",
    tipo: "NORMAL",
    hexPrimario: "#C084FC",
    coloresHex: ["#C084FC"],
    patron: "SOLIDO",
    descripcion: "Lila pastel",
    activo: true,
  },
  {
    nombre: "Morado",
    tipo: "NORMAL",
    hexPrimario: "#7C3AED",
    coloresHex: ["#7C3AED"],
    patron: "SOLIDO",
    descripcion: "Morado intenso",
    activo: true,
  },
  {
    nombre: "Dorado",
    tipo: "NORMAL",
    hexPrimario: "#D4AF37",
    coloresHex: ["#D4AF37"],
    patron: "SOLIDO",
    descripcion: "Acabado metálico dorado",
    activo: true,
  },
  {
    nombre: "Plateado",
    tipo: "NORMAL",
    hexPrimario: "#C0C0C0",
    coloresHex: ["#C0C0C0"],
    patron: "SOLIDO",
    descripcion: "Acabado metálico plateado",
    activo: true,
  },
  {
    nombre: "Arcoíris",
    tipo: "ESPECIAL",
    hexPrimario: "#EF4444",
    coloresHex: [
      "#EF4444",
      "#F59E0B",
      "#EAB308",
      "#22C55E",
      "#3B82F6",
      "#8B5CF6",
    ],
    patron: "GRADIENTE",
    descripcion: "Espectro multicolor completo tipo arcoíris",
    activo: true,
  },
  {
    nombre: "Payaso",
    tipo: "ESPECIAL",
    hexPrimario: "#EF4444",
    coloresHex: ["#EF4444", "#3B82F6", "#EAB308", "#22C55E"],
    patron: "TRICOLOR",
    descripcion: "Combinación festiva de colores primarios vivos",
    activo: true,
  },
  {
    nombre: "Payaso Oscuro",
    tipo: "ESPECIAL",
    hexPrimario: "#7F1D1D",
    coloresHex: ["#111827", "#7F1D1D", "#4C1D95", "#1E3A8A"],
    patron: "TRICOLOR",
    descripcion: "Combinación multicolor en tonos oscuros y profundos",
    activo: true,
  },
  {
    nombre: "Leopardo",
    tipo: "ESPECIAL",
    hexPrimario: "#D97706",
    coloresHex: ["#F59E0B", "#92400E", "#1F2937"],
    patron: "ANIMAL",
    descripcion: "Estampado animal print de manchas de leopardo",
    activo: true,
  },
  {
    nombre: "Tigre",
    tipo: "ESPECIAL",
    hexPrimario: "#EA580C",
    coloresHex: ["#F97316", "#111827", "#FEF3C7"],
    patron: "ANIMAL",
    descripcion: "Estampado animal print de rayas de tigre naranja y negro",
    activo: true,
  },
  {
    nombre: "León",
    tipo: "ESPECIAL",
    hexPrimario: "#D97706",
    coloresHex: ["#D97706", "#92400E", "#FEF08A"],
    patron: "GRADIENTE",
    descripcion: "Tonos dorados, ámbar y melena tierra estilo león",
    activo: true,
  },
  {
    nombre: "Tornasol",
    tipo: "ESPECIAL",
    hexPrimario: "#06B6D4",
    coloresHex: ["#06B6D4", "#EC4899", "#A855F7", "#38BDF8"],
    patron: "GRADIENTE",
    descripcion: "Acabado iridiscente con reflejos cambiantes",
    activo: true,
  },
  {
    nombre: "Camuflaje",
    tipo: "ESPECIAL",
    hexPrimario: "#4D5D3B",
    coloresHex: ["#365314", "#4D5D3B", "#78350F", "#1F2937"],
    patron: "ANIMAL",
    descripcion: "Patrón militar camuflado en tonos tierra y verde olivo",
    activo: true,
  },
  {
    nombre: "Neón",
    tipo: "ESPECIAL",
    hexPrimario: "#84CC16",
    coloresHex: ["#A3E635", "#EC4899", "#06B6D4"],
    patron: "GRADIENTE",
    descripcion: "Tonos fluorescentes de alta visibilidad",
    activo: true,
  },
  {
    nombre: "Trabajador",
    tipo: "ESPECIAL",
    hexPrimario: "#B45309",
    coloresHex: ["#D97706", "#78350F", "#111827"],
    patron: "BICOLOR",
    descripcion:
      "Combinación industrial cuero miel, café y suela negra de seguridad",
    activo: true,
  },
  {
    nombre: "Multicolor",
    tipo: "ESPECIAL",
    hexPrimario: "#8B5CF6",
    coloresHex: ["#EC4899", "#8B5CF6", "#3B82F6", "#10B981"],
    patron: "GRADIENTE",
    descripcion: "Múltiples colores combinados en el diseño",
    activo: true,
  },
  {
    nombre: "Verde+Rojo+Amarillo",
    tipo: "COMBINACION",
    hexPrimario: "#16A34A",
    coloresHex: ["#16A34A", "#DC2626", "#EAB308"],
    coloresNombres: ["Verde", "Rojo", "Amarillo"],
    patron: "TRICOLOR",
    descripcion: "Combinación tricolor Verde+Rojo+Amarillo",
    activo: true,
  },
  {
    nombre: "Negro+Blanco",
    tipo: "COMBINACION",
    hexPrimario: "#111827",
    coloresHex: ["#111827", "#FFFFFF"],
    coloresNombres: ["Negro", "Blanco"],
    patron: "BICOLOR",
    descripcion: "Combinación clásica Negro+Blanco",
    activo: true,
  },
  {
    nombre: "Azul+Amarillo+Verde",
    tipo: "COMBINACION",
    hexPrimario: "#2563EB",
    coloresHex: ["#2563EB", "#EAB308", "#16A34A"],
    coloresNombres: ["Azul", "Amarillo", "Verde"],
    patron: "TRICOLOR",
    descripcion: "Combinación tricolor Azul+Amarillo+Verde",
    activo: true,
  },
  {
    nombre: "Rojo+Negro+Blanco",
    tipo: "COMBINACION",
    hexPrimario: "#DC2626",
    coloresHex: ["#DC2626", "#111827", "#FFFFFF"],
    coloresNombres: ["Rojo", "Negro", "Blanco"],
    patron: "TRICOLOR",
    descripcion: "Combinación tricolor Rojo+Negro+Blanco",
    activo: true,
  },
];

const SEMILLA_EXTRAS_CATALOGO: Array<{ nombre: string; descripcion: string }> =
  [
    {
      nombre: "Soda",
      descripcion: "Bebida de cortesía incluida con la compra",
    },
    {
      nombre: "Medias",
      descripcion: "Par de medias de regalo incluido",
    },
    {
      nombre: "Cordones extra",
      descripcion: "Juego adicional de cordones de repuesto",
    },
    {
      nombre: "Plantillas",
      descripcion: "Par de plantillas anatómicas de obsequio",
    },
    {
      nombre: "Bolsa ecológica",
      descripcion: "Bolsa reutilizable de tela de la tienda",
    },
    {
      nombre: "Caja especial",
      descripcion: "Empaque o caja de edición especial de regalo",
    },
    {
      nombre: "Llavero",
      descripcion: "Llavero promocional coleccionable",
    },
    {
      nombre: "Protector gamuza",
      descripcion: "Spray o espuma limpiadora para cuidado del calzado",
    },
  ];

const COLORES_BASE_OFICIALES: string[] = [
  ...SEMILLA_COLORES_CATALOGO.map((c) => c.nombre),
  "Negro+Blanco",
  "Blanco+Negro",
  "Verde+Rojo+Amarillo",
];

@Injectable()
export class CalzadosServicio implements OnModuleInit {
  private readonly registro = new Logger(CalzadosServicio.name);
  private readonly coloresEnMemoria = new Set<string>(COLORES_BASE_OFICIALES);
  private readonly coloresDetalladosEnMemoria = new Map<
    string,
    ColorCatalogoDetallado
  >(
    SEMILLA_COLORES_CATALOGO.map((item, idx) => [
      item.nombre.toLowerCase(),
      {
        ...item,
        id: `mem-color-${idx + 1}`,
      },
    ]),
  );
  private readonly extrasCatalogoEnMemoria = new Map<string, ExtraCatalogoItem>(
    SEMILLA_EXTRAS_CATALOGO.map((item, idx) => [
      item.nombre.toLowerCase(),
      {
        id: `mem-extra-${idx + 1}`,
        nombre: item.nombre,
        descripcion: item.descripcion,
        activo: true,
        creadoEn: new Date().toISOString(),
      },
    ]),
  );

  constructor(
    @InjectRepository(Calzado)
    private readonly calzadoRepositorio: Repository<Calzado>,
  ) {}

  private normalizarMapaStockPorTalla(
    mapa?: Record<string, number> | null,
  ): Record<string, number> {
    return normalizarMapaCatalogo(mapa);
  }

  private ordenarTallasClaves(tallas: string[]): string[] {
    return ordenarClavesTallas(tallas);
  }

  private normalizarClaveColorSinTildes(texto: string): string {
    return (texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
  }

  private buscarSemillaColorEnMemoria(
    nombre: string,
  ): ColorCatalogoDetallado | undefined {
    const limpio = limpiarEspacios(nombre);
    if (!limpio) return undefined;
    const directo = this.coloresDetalladosEnMemoria.get(limpio.toLowerCase());
    if (directo) return directo;
    const claveSinTilde = this.normalizarClaveColorSinTildes(limpio);
    for (const item of this.coloresDetalladosEnMemoria.values()) {
      if (this.normalizarClaveColorSinTildes(item.nombre) === claveSinTilde) {
        return item;
      }
    }
    return undefined;
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.calzadoRepositorio.query(`
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS extras VARCHAR(255);
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS precio_promocion NUMERIC(10,2);
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS promocion_fecha_inicio VARCHAR(50);
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS promocion_fecha_fin VARCHAR(50);
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS promocion_motivo VARCHAR(150);
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS stock_por_talla JSONB DEFAULT '{}'::jsonb;
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS segmento_talla VARCHAR(30);
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS es_extra BOOLEAN DEFAULT false;
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS extras_incluidos JSONB DEFAULT '[]'::jsonb;
        ALTER TABLE calzados ALTER COLUMN foto_url TYPE TEXT;
        ALTER TABLE calzados ALTER COLUMN talla TYPE VARCHAR(255);
        ALTER TABLE calzados ALTER COLUMN color TYPE VARCHAR(160);
        CREATE TABLE IF NOT EXISTS catalogo_colores (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          nombre VARCHAR(120) UNIQUE NOT NULL,
          tipo VARCHAR(20) DEFAULT 'NORMAL',
          hex_primario VARCHAR(20),
          colores_hex JSONB DEFAULT '[]'::jsonb,
          colores_nombres JSONB DEFAULT '[]'::jsonb,
          patron VARCHAR(30) DEFAULT 'SOLIDO',
          descripcion VARCHAR(200),
          activo BOOLEAN DEFAULT true,
          eliminado_en TIMESTAMP NULL,
          creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        ALTER TABLE catalogo_colores ADD COLUMN IF NOT EXISTS tipo VARCHAR(20) DEFAULT 'NORMAL';
        ALTER TABLE catalogo_colores ADD COLUMN IF NOT EXISTS hex_primario VARCHAR(20);
        ALTER TABLE catalogo_colores ADD COLUMN IF NOT EXISTS colores_hex JSONB DEFAULT '[]'::jsonb;
        ALTER TABLE catalogo_colores ADD COLUMN IF NOT EXISTS colores_nombres JSONB DEFAULT '[]'::jsonb;
        ALTER TABLE catalogo_colores ADD COLUMN IF NOT EXISTS patron VARCHAR(30) DEFAULT 'SOLIDO';
        ALTER TABLE catalogo_colores ADD COLUMN IF NOT EXISTS descripcion VARCHAR(200);
        ALTER TABLE catalogo_colores ADD COLUMN IF NOT EXISTS eliminado_en TIMESTAMP NULL;
        CREATE TABLE IF NOT EXISTS catalogo_extras (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          nombre VARCHAR(120) UNIQUE NOT NULL,
          descripcion VARCHAR(255),
          activo BOOLEAN DEFAULT true,
          creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS catalogo_categorias (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          nombre VARCHAR(100) UNIQUE NOT NULL,
          descripcion VARCHAR(200),
          activo BOOLEAN DEFAULT true,
          creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS catalogo_marcas (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          nombre VARCHAR(80) UNIQUE NOT NULL,
          activo BOOLEAN DEFAULT true,
          creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS catalogo_nombres_producto (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          nombre VARCHAR(150) UNIQUE NOT NULL,
          activo BOOLEAN DEFAULT true,
          creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS categoria_id UUID REFERENCES catalogo_categorias(id) ON DELETE SET NULL;
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS marca_id UUID REFERENCES catalogo_marcas(id) ON DELETE SET NULL;
        ALTER TABLE calzados ADD COLUMN IF NOT EXISTS color_id UUID REFERENCES catalogo_colores(id) ON DELETE SET NULL;
        CREATE TABLE IF NOT EXISTS calzados_colores (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          calzado_id UUID NOT NULL REFERENCES calzados(id) ON DELETE CASCADE,
          color_catalogo_id UUID NOT NULL REFERENCES catalogo_colores(id) ON DELETE CASCADE,
          tipo VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
          tallas_asociadas JSONB NOT NULL DEFAULT '[]'::jsonb,
          orden INT NOT NULL DEFAULT 0,
          creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE (calzado_id, color_catalogo_id)
        );
        CREATE INDEX IF NOT EXISTS idx_calzados_colores_calzado ON calzados_colores(calzado_id);
        CREATE INDEX IF NOT EXISTS idx_calzados_colores_color ON calzados_colores(color_catalogo_id);
      `).catch(() => {});
    } catch {
      // Ignorar si ya existen
    }

    try {
      for (const item of SEMILLA_COLORES_CATALOGO) {
        await this.calzadoRepositorio.query(
          `INSERT INTO catalogo_colores (nombre, tipo, hex_primario, colores_hex, colores_nombres, patron, descripcion, activo)
           VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7, true)
           ON CONFLICT (nombre) DO UPDATE SET
             tipo = CASE
               WHEN catalogo_colores.eliminado_en IS NOT NULL THEN catalogo_colores.tipo
               WHEN catalogo_colores.hex_primario IS NULL OR catalogo_colores.hex_primario = '' THEN EXCLUDED.tipo
               ELSE catalogo_colores.tipo
             END,
             hex_primario = CASE
               WHEN catalogo_colores.hex_primario IS NULL
                 OR catalogo_colores.hex_primario = ''
                 OR (LOWER(TRIM(EXCLUDED.nombre)) != 'gris' AND UPPER(TRIM(catalogo_colores.hex_primario)) IN ('#64748B', '#94A3B8', '#6B7280'))
               THEN EXCLUDED.hex_primario
               ELSE catalogo_colores.hex_primario
             END,
             colores_hex = CASE
               WHEN catalogo_colores.colores_hex IS NULL
                 OR catalogo_colores.colores_hex = '[]'::jsonb
                 OR (LOWER(TRIM(EXCLUDED.nombre)) != 'gris' AND UPPER(TRIM(catalogo_colores.hex_primario)) IN ('#64748B', '#94A3B8', '#6B7280'))
               THEN EXCLUDED.colores_hex
               ELSE catalogo_colores.colores_hex
             END,
             colores_nombres = CASE
               WHEN catalogo_colores.colores_nombres IS NULL OR catalogo_colores.colores_nombres = '[]'::jsonb THEN EXCLUDED.colores_nombres
               ELSE catalogo_colores.colores_nombres
             END,
             patron = CASE
               WHEN catalogo_colores.hex_primario IS NULL OR catalogo_colores.hex_primario = '' THEN EXCLUDED.patron
               ELSE COALESCE(NULLIF(catalogo_colores.patron, ''), EXCLUDED.patron)
             END,
             descripcion = COALESCE(NULLIF(catalogo_colores.descripcion, ''), EXCLUDED.descripcion)
           WHERE catalogo_colores.eliminado_en IS NULL`,
          [
            item.nombre,
            item.tipo,
            item.hexPrimario,
            JSON.stringify(item.coloresHex),
            JSON.stringify(item.coloresNombres || []),
            item.patron,
            item.descripcion || null,
          ],
        );
      }

      // Vincular calzados existentes que coincidan por nombre con catalogo_colores activo
      await this.calzadoRepositorio.query(`
        UPDATE calzados c
        SET color_id = col.id
        FROM catalogo_colores col
        WHERE c.color_id IS NULL
          AND col.activo = true
          AND col.eliminado_en IS NULL
          AND LOWER(TRIM(c.color)) = LOWER(TRIM(col.nombre));
      `);

      // Poblar tabla relacional calzados_colores para calzados existentes aún sin vínculos
      const sinRelacion = await this.calzadoRepositorio.query(`
        SELECT c.id, c.color, c.color_id
        FROM calzados c
        WHERE c.activo = true
          AND NOT EXISTS (
            SELECT 1 FROM calzados_colores cc WHERE cc.calzado_id = c.id
          )
        LIMIT 1000
      `);
      if (Array.isArray(sinRelacion) && sinRelacion.length > 0) {
        for (const fila of sinRelacion as {
          id: string;
          color: string | null;
          color_id: string | null;
        }[]) {
          await this.sincronizarColoresRelacionados(fila.id, {
            colorTexto: fila.color || "",
            colorId: fila.color_id,
            actualizarTablaCalzado: false,
          });
        }
      }
    } catch {
      // Ignorar si falla semilla de colores
    }

    try {
      for (const extra of SEMILLA_EXTRAS_CATALOGO) {
        await this.calzadoRepositorio.query(
          `INSERT INTO catalogo_extras (nombre, descripcion, activo)
           VALUES ($1, $2, true)
           ON CONFLICT (nombre) DO NOTHING`,
          [extra.nombre, extra.descripcion],
        );
      }
    } catch {
      // Ignorar si falla semilla de extras
    }

    try {
      // Sembrar y vincular catalogo_categorias desde calzados existentes
      await this.calzadoRepositorio.query(`
        INSERT INTO catalogo_categorias (nombre, activo)
        SELECT DISTINCT TRIM(categoria), true
        FROM calzados
        WHERE categoria IS NOT NULL AND TRIM(categoria) != ''
        ON CONFLICT (nombre) DO NOTHING;

        UPDATE calzados c
        SET categoria_id = cc.id
        FROM catalogo_categorias cc
        WHERE c.categoria_id IS NULL
          AND LOWER(TRIM(c.categoria)) = LOWER(TRIM(cc.nombre));
      `);
    } catch {
      // Ignorar si falla semilla de categorías
    }

    try {
      // Sembrar y vincular catalogo_marcas desde marcas conocidas + calzados existentes
      const marcasBase = [
        "Nike",
        "Adidas",
        "Puma",
        "Vans",
        "Jordan",
        "Converse",
        "New Balance",
        "Reebok",
        "Fila",
        "Skechers",
      ];
      for (const m of marcasBase) {
        await this.calzadoRepositorio.query(
          `INSERT INTO catalogo_marcas (nombre, activo) VALUES ($1, true) ON CONFLICT (nombre) DO NOTHING`,
          [m],
        );
      }
      await this.calzadoRepositorio.query(
        `
        INSERT INTO catalogo_marcas (nombre, activo)
        SELECT DISTINCT TRIM(marca), true
        FROM calzados
        WHERE marca IS NOT NULL AND TRIM(marca) != '' AND TRIM(marca) != $1
        ON CONFLICT (nombre) DO NOTHING;

        UPDATE calzados c
        SET marca_id = cm.id
        FROM catalogo_marcas cm
        WHERE c.marca_id IS NULL
          AND LOWER(TRIM(c.marca)) = LOWER(TRIM(cm.nombre));
      `,
        [MARCA_SIN_DEFINIR],
      );
    } catch {
      // Ignorar si falla semilla de marcas
    }

    try {
      // Sembrar catalogo_nombres_producto desde los calzados activos existentes
      await this.calzadoRepositorio.query(`
        INSERT INTO catalogo_nombres_producto (nombre, activo)
        SELECT DISTINCT TRIM(nombre_producto), true
        FROM calzados
        WHERE activo = true
          AND nombre_producto IS NOT NULL
          AND TRIM(nombre_producto) != ''
        ON CONFLICT (nombre) DO NOTHING;
      `);
    } catch {
      // Ignorar si falla semilla de nombres de producto
    }

    try {
      // Normalización ligera de marcas pendientes (máximo 50 por arranque)
      const pendientes = await this.calzadoRepositorio.find({
        where: { marca: MARCA_SIN_DEFINIR },
        take: 50,
      });
      if (pendientes.length > 0) {
        const modificados: Calzado[] = [];
        for (const calzado of pendientes) {
          calzado.nombreProducto = normalizarNombreProducto(
            calzado.nombreProducto,
          );
          calzado.marca = extraerMarca(calzado.nombreProducto);
          calzado.tipoProducto = detectarTipoProducto(calzado.nombreProducto);
          calzado.talla = normalizarTalla(calzado.talla, calzado.tipoProducto);
          modificados.push(calzado);
        }
        if (modificados.length > 0) {
          await this.calzadoRepositorio.save(modificados);
          this.registro.log(
            `Catálogo normalizado: ${modificados.length} productos actualizados`,
          );
        }
      }
    } catch (err) {
      this.registro.warn(`Aviso en normalización de marcas: ${err}`);
    }

    try {
      // Regla de dominio §1: El stock nunca puede ser negativo. Reparación rápida atómica.
      await this.calzadoRepositorio.query(`
        UPDATE calzados
        SET stock_actual = GREATEST(0, stock_inicial + total_ingresado - total_vendido)
        WHERE stock_actual < 0;
      `);
    } catch {
      // Ignorar
    }

    try {
      // Sincronizar segmento_talla si es nulo con una sola consulta SQL rápida
      await this.calzadoRepositorio.query(`
        UPDATE calzados
        SET segmento_talla = CASE
          WHEN UPPER(categoria) LIKE '%BEBE%' OR UPPER(categoria) LIKE '%BEBÉ%' THEN 'BEBE'
          WHEN UPPER(categoria) LIKE '%NINO%' OR UPPER(categoria) LIKE '%NIÑO%' OR UPPER(categoria) LIKE '%NINA%' OR UPPER(categoria) LIKE '%NIÑA%' THEN 'NINO'
          WHEN UPPER(categoria) LIKE '%JUVENIL%' THEN 'JUVENIL'
          WHEN UPPER(categoria) LIKE '%ESPECIAL%' OR talla ~ '(^|[^0-9])(4[5-9]|50)([^0-9]|$)' THEN 'ESPECIAL'
          ELSE 'ADULTO'
        END
        WHERE segmento_talla IS NULL OR segmento_talla = '';
      `);

      // Reclasificar productos existentes con tallas especiales (45-50) que estaban marcados como ADULTO
      const candidatosEspeciales = await this.calzadoRepositorio
        .createQueryBuilder("c")
        .where("c.segmentoTalla = :seg", { seg: "ADULTO" })
        .andWhere(
          "(c.talla ~ '(^|[^0-9])(4[5-9]|50)([^0-9]|$)' OR c.stock_por_talla::text ~ '\"(4[5-9]|50)')",
        )
        .take(200)
        .getMany();

      if (candidatosEspeciales.length > 0) {
        const paraActualizar: Calzado[] = [];
        for (const item of candidatosEspeciales) {
          const nuevoSegmento = calcularSegmentoTalla(
            item.talla,
            item.stockPorTalla,
            item.tipoProducto,
            item.esExtra,
          );
          if (nuevoSegmento !== item.segmentoTalla) {
            item.segmentoTalla = nuevoSegmento;
            paraActualizar.push(item);
          }
        }
        if (paraActualizar.length > 0) {
          await this.calzadoRepositorio.save(paraActualizar);
        }
      }
    } catch {
      // Ignorar
    }

    try {
      await this.calzadoRepositorio.query(
        `UPDATE calzados SET alerta_stock_minimo = 1 WHERE alerta_stock_minimo = 2`,
      );
    } catch {
      // Ignorar
    }

    try {
      // INV-001: Migración de códigos antiguos P001..P999 a P-1..P-999 (máximo 50 por arranque)
      const antiguos = await this.calzadoRepositorio
        .createQueryBuilder("c")
        .where("c.codigoProducto ~ '^P[0-9]{3,}$'")
        .take(50)
        .getMany();

      for (const item of antiguos) {
        const normalizado = normalizarCodigoProducto(item.codigoProducto);
        if (normalizado !== item.codigoProducto) {
          try {
            await this.calzadoRepositorio.query(
              `UPDATE calzados SET codigo_producto = $1 WHERE id = $2`,
              [normalizado, item.id],
            );
            await this.calzadoRepositorio.query(
              `UPDATE ingresos_mercancia SET codigo_producto = $1 WHERE codigo_producto = $2`,
              [normalizado, item.codigoProducto],
            );
            await this.calzadoRepositorio.query(
              `UPDATE detalles_venta SET codigo_producto = $1 WHERE codigo_producto = $2`,
              [normalizado, item.codigoProducto],
            );
          } catch {
            // Ignorar conflicto de código
          }
        }
      }
    } catch (err) {
      this.registro.warn(`Aviso en migración de códigos: ${err}`);
    }
  }

  async obtenerTodos(filtros: FiltrosCalzados = {}) {
    const {
      busqueda,
      categoria,
      marca,
      talla,
      segmentoTalla,
      esExtra,
      soloStockCritico,
      estadoStock,
      pagina = 1,
      limite = 50,
    } = filtros;
    const query = this.calzadoRepositorio.createQueryBuilder("calzado");

    query.where("calzado.activo = :activo", { activo: true });

    if (busqueda) {
      query.andWhere(
        "(LOWER(calzado.nombreProducto) LIKE :busqueda OR LOWER(calzado.codigoProducto) LIKE :busqueda OR LOWER(calzado.categoria) LIKE :busqueda OR LOWER(calzado.marca) LIKE :busqueda OR LOWER(calzado.color) LIKE :busqueda)",
        { busqueda: `%${busqueda.toLowerCase()}%` },
      );
    }

    if (categoria) {
      query.andWhere("LOWER(TRIM(calzado.categoria)) = LOWER(TRIM(:categoria))", {
        categoria,
      });
    }

    if (marca) {
      query.andWhere("LOWER(TRIM(calzado.marca)) = LOWER(TRIM(:marca))", {
        marca,
      });
    }

    if (talla) {
      const tallaLimpia = limpiarEspacios(talla);
      const tallaNormalizada = normalizarClaveTalla(tallaLimpia) || tallaLimpia;
      query.andWhere(
        new Brackets((qb) => {
          qb.where(
            "LOWER(TRIM(calzado.talla)) IN (LOWER(:talla), LOWER(:tallaNormalizada))",
            {
              talla: tallaLimpia,
              tallaNormalizada,
            },
          )
            .orWhere(
              "EXISTS (SELECT 1 FROM unnest(string_to_array(LOWER(calzado.talla), ',')) AS token_talla WHERE TRIM(token_talla) IN (LOWER(:talla), LOWER(:tallaNormalizada)))",
              {
                talla: tallaLimpia,
                tallaNormalizada,
              },
            )
            .orWhere("calzado.stock_por_talla ? :talla", {
              talla: tallaLimpia,
            })
            .orWhere("calzado.stock_por_talla ? :tallaNormalizada", {
              tallaNormalizada,
            });
        }),
      );
    }

    if (segmentoTalla && segmentoTalla !== "todos") {
      query.andWhere("UPPER(calzado.segmentoTalla) = UPPER(:segmentoTalla)", {
        segmentoTalla: segmentoTalla.trim(),
      });
    }

    if (esExtra === false) {
      query.andWhere(
        "(calzado.esExtra = false AND calzado.tipoProducto != :tipoAcc)",
        { tipoAcc: TipoProducto.ACCESORIO },
      );
    } else if (esExtra === true) {
      query.andWhere(
        "(calzado.esExtra = true OR calzado.tipoProducto = :tipoAcc)",
        { tipoAcc: TipoProducto.ACCESORIO },
      );
    }

    if (soloStockCritico) {
      query.andWhere("calzado.stockActual <= 1");
    }

    if (estadoStock) {
      const estado = estadoStock.trim().toLowerCase();
      if (estado === "agotado") {
        query.andWhere("calzado.stockActual <= 0");
      } else if (estado === "critico") {
        query.andWhere("calzado.stockActual = 1");
      } else if (estado === "bajo") {
        query.andWhere("calzado.stockActual = 2");
      } else if (estado === "disponible") {
        query.andWhere("calzado.stockActual >= 3");
      }
    }

    const limiteFinal = Math.min(Math.max(limite, 1), 500);

    query
      .orderBy("LENGTH(calzado.codigoProducto)", "ASC")
      .addOrderBy("calzado.codigoProducto", "ASC");
    query.skip((pagina - 1) * limiteFinal);
    query.take(limiteFinal);

    const [elementos, total] = await query.getManyAndCount();
    await this.adjuntarColoresRelacionados(elementos);

    return {
      elementos,
      total,
      pagina,
      limite: limiteFinal,
      totalPaginas: Math.ceil(total / limiteFinal),
    };
  }

  async obtenerPorId(id: string): Promise<Calzado> {
    const calzado = await this.calzadoRepositorio.findOne({
      where: { id, activo: true },
    });
    if (!calzado) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-001",
        mensaje: `Calzado con ID ${id} no encontrado`,
      });
    }
    await this.adjuntarColoresRelacionados([calzado]);
    return calzado;
  }

  async obtenerSiguienteCodigo(): Promise<{ codigoSugerido: string }> {
    const filas = await this.calzadoRepositorio
      .createQueryBuilder("calzado")
      .select("calzado.codigoProducto", "codigo")
      .getRawMany<{ codigo: string }>();

    let maxNumero = 0;
    for (const fila of filas) {
      if (!fila.codigo) continue;
      const match = fila.codigo.match(/^p-?0*(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNumero) {
          maxNumero = num;
        }
      }
    }

    const siguiente = maxNumero + 1;
    return { codigoSugerido: `P-${siguiente}` };
  }

  async obtenerPorCodigo(codigoProducto: string): Promise<Calzado> {
    const normalizado = normalizarCodigoProducto(codigoProducto);
    const variantes = new Set<string>([codigoProducto, normalizado]);
    const match = codigoProducto.match(/^p-?0*(\d+)$/i);
    if (match) {
      const num = parseInt(match[1], 10);
      variantes.add(`P-${num}`);
      variantes.add(`P${num}`);
      variantes.add(`P${String(num).padStart(3, "0")}`);
      variantes.add(`P${String(num).padStart(4, "0")}`);
    }

    const codigosMinusculas = Array.from(variantes).map((c) => c.toLowerCase());

    const calzado = await this.calzadoRepositorio
      .createQueryBuilder("calzado")
      .where("calzado.activo = :activo", { activo: true })
      .andWhere("LOWER(calzado.codigoProducto) IN (:...codigos)", {
        codigos: codigosMinusculas,
      })
      .getOne();

    if (!calzado) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-001",
        mensaje: `Calzado con código ${codigoProducto} no encontrado`,
      });
    }
    await this.adjuntarColoresRelacionados([calzado]);
    return calzado;
  }

  async buscarPorCodigo(codigo: string): Promise<Calzado> {
    return this.obtenerPorCodigo(codigo);
  }

  private async asegurarCategoriaCatalogoId(
    nombreCategoria?: string | null,
    categoriaIdDto?: string | null,
  ): Promise<{ nombre: string; id: string | null }> {
    const limpio = limpiarEspacios(nombreCategoria) || "General";
    if (categoriaIdDto) {
      try {
        const filas = await this.calzadoRepositorio.query(
          `SELECT id, nombre FROM catalogo_categorias WHERE id = $1 LIMIT 1`,
          [categoriaIdDto],
        );
        if (filas?.[0]) {
          return { nombre: String(filas[0].nombre), id: String(filas[0].id) };
        }
      } catch {
        // Ignorar
      }
    }
    try {
      const filas = await this.calzadoRepositorio.query(
        `INSERT INTO catalogo_categorias (nombre, activo)
         VALUES ($1, true)
         ON CONFLICT (nombre) DO UPDATE SET activo = true
         RETURNING id, nombre`,
        [limpio],
      );
      if (filas?.[0]) {
        return { nombre: String(filas[0].nombre), id: String(filas[0].id) };
      }
    } catch {
      // Fallback
    }
    return { nombre: limpio, id: null };
  }


  private async asegurarMarcaCatalogoId(
    nombreMarca?: string | null,
    nombreProducto?: string,
    marcaIdDto?: string | null,
  ): Promise<{ nombre: string; id: string | null }> {
    if (marcaIdDto) {
      try {
        const filas = await this.calzadoRepositorio.query(
          `SELECT id, nombre FROM catalogo_marcas WHERE id = $1 LIMIT 1`,
          [marcaIdDto],
        );
        if (filas?.[0]) {
          return { nombre: String(filas[0].nombre), id: String(filas[0].id) };
        }
      } catch {
        // Ignorar
      }
    }

    let nombreFinal = limpiarEspacios(nombreMarca);
    if (!nombreFinal && nombreProducto) {
      nombreFinal = extraerMarca(nombreProducto);
      if (nombreFinal === MARCA_SIN_DEFINIR) {
        try {
          const marcasDb = await this.obtenerMarcas();
          const nombreLow = nombreProducto.toLowerCase();
          const coincidencia = marcasDb
            .sort((a, b) => b.length - a.length)
            .find((m) => nombreLow.startsWith(m.toLowerCase() + " ") || nombreLow === m.toLowerCase());
          if (coincidencia) nombreFinal = coincidencia;
        } catch {
          // Ignorar
        }
      }
    }

    if (!nombreFinal || nombreFinal === MARCA_SIN_DEFINIR) {
      return { nombre: MARCA_SIN_DEFINIR, id: null };
    }

    try {
      const filas = await this.calzadoRepositorio.query(
        `INSERT INTO catalogo_marcas (nombre, activo)
         VALUES ($1, true)
         ON CONFLICT (nombre) DO UPDATE SET activo = true
         RETURNING id, nombre`,
        [nombreFinal],
      );
      if (filas?.[0]) {
        return { nombre: String(filas[0].nombre), id: String(filas[0].id) };
      }
    } catch {
      // Fallback
    }
    return { nombre: nombreFinal, id: null };
  }

  private normalizarTokenColorCatalogo(token?: string | null): string {
    const limpio = limpiarEspacios(token);
    if (!limpio) return "";
    const clave = this.normalizarClaveColorSinTildes(limpio);
    if (clave === "marron" || clave === "cafe") {
      return "Café";
    }
    if (clave === "rosada" || clave === "rosado") {
      return "Rosado";
    }
    return limpio;
  }

  private normalizarAliasColorCatalogo(nombreColor?: string | null): string {
    const limpio = limpiarEspacios(nombreColor);
    if (!limpio) return "";
    if (limpio.includes("/")) {
      return limpio
        .split("/")
        .map((parte) => this.normalizarTokenColorCatalogo(parte))
        .filter(Boolean)
        .join("/");
    }
    return this.normalizarTokenColorCatalogo(limpio);
  }

  private async asegurarColorCatalogoId(
    nombreColor?: string | null,
    colorIdDto?: string | null,
  ): Promise<{ nombre: string; id: string | null }> {
    if (colorIdDto) {
      try {
        const filas = await this.calzadoRepositorio.query(
          `SELECT id, nombre
           FROM catalogo_colores
           WHERE id = $1 AND activo = true AND eliminado_en IS NULL
           LIMIT 1`,
          [colorIdDto],
        );
        if (filas?.[0]) {
          const nombreNormalizado = this.normalizarTokenColorCatalogo(
            String(filas[0].nombre),
          );
          if (nombreNormalizado === String(filas[0].nombre)) {
            return { nombre: String(filas[0].nombre), id: String(filas[0].id) };
          }
        }
      } catch {
        // Ignorar
      }
    }

    const limpio = this.normalizarAliasColorCatalogo(nombreColor);
    if (!limpio) {
      return { nombre: "", id: null };
    }

    const primerToken = this.normalizarTokenColorCatalogo(
      limpio.split("/")[0] || limpio,
    );

    try {
      const filas = await this.calzadoRepositorio.query(
        `SELECT id, nombre
         FROM catalogo_colores
         WHERE LOWER(TRIM(nombre)) = LOWER(TRIM($1))
           AND activo = true
           AND eliminado_en IS NULL
         LIMIT 1`,
        [primerToken],
      );
      if (filas?.[0]) {
        return {
          nombre: limpio.includes("/") ? limpio : String(filas[0].nombre),
          id: String(filas[0].id),
        };
      }
    } catch {
      // Fallback
    }
    return { nombre: limpio, id: null };
  }

  private inferirTipoColorNombre(
    nombre: string,
    tipoExplicito?: TipoColorCatalogo,
  ): TipoColorCatalogo {
    if (
      tipoExplicito === "NORMAL" ||
      tipoExplicito === "ESPECIAL" ||
      tipoExplicito === "COMBINACION"
    ) {
      return tipoExplicito;
    }
    if (nombre.includes("+")) return "COMBINACION";
    const enMemoria = this.buscarSemillaColorEnMemoria(nombre);
    if (enMemoria) return enMemoria.tipo;
    return "NORMAL";
  }

  private async asegurarColorCatalogoConTipo(
    entrada: {
      id?: string | null;
      colorId?: string | null;
      nombre: string;
      tipo?: TipoColorCatalogo;
    },
    manager?: EntityManager,
  ): Promise<{
    id: string;
    nombre: string;
    tipo: TipoColorCatalogo;
    hexPrimario: string;
    coloresHex: string[];
    patron: PatronColorCatalogo;
  } | null> {
    const ejecutorSql = manager ?? this.calzadoRepositorio;
    const idCandidato = (entrada.colorId || entrada.id || "").trim();
    const nombreLimpio = this.normalizarTokenColorCatalogo(
      entrada.nombre || "",
    );

    if (idCandidato && !idCandidato.startsWith("mem-")) {
      try {
        const filas = await ejecutorSql.query(
          `SELECT id, nombre, tipo, hex_primario, colores_hex, patron
           FROM catalogo_colores
           WHERE id::text = $1 AND activo = true AND eliminado_en IS NULL
           LIMIT 1`,
          [idCandidato],
        );
        if (filas?.[0]) {
          const det = this.mapearFilaColorDetallado(filas[0]);
          return {
            id: det.id,
            nombre: det.nombre,
            tipo: det.tipo,
            hexPrimario: det.hexPrimario,
            coloresHex: det.coloresHex,
            patron: det.patron,
          };
        }
      } catch {
        // Ignorar
      }
    }

    if (!nombreLimpio) return null;
    const tipoEsperado = this.inferirTipoColorNombre(
      nombreLimpio,
      entrada.tipo,
    );

    try {
      const filasExactas = await ejecutorSql.query(
        `SELECT id, nombre, tipo, hex_primario, colores_hex, patron, activo, eliminado_en
         FROM catalogo_colores
         WHERE LOWER(TRIM(nombre)) = LOWER(TRIM($1))
         ORDER BY
           CASE WHEN activo = true AND eliminado_en IS NULL THEN 0 ELSE 1 END,
           CASE WHEN tipo = $2 THEN 0 ELSE 1 END
         LIMIT 1`,
        [nombreLimpio, tipoEsperado],
      );
      if (filasExactas?.[0]) {
        const fila = filasExactas[0];
        if (!fila.activo || fila.eliminado_en !== null) {
          await ejecutorSql.query(
            `UPDATE catalogo_colores
             SET activo = true, eliminado_en = NULL
             WHERE id = $1`,
            [fila.id],
          );
          fila.activo = true;
          fila.eliminado_en = null;
        }
        const det = this.mapearFilaColorDetallado(fila);
        this.coloresEnMemoria.add(det.nombre);
        this.coloresDetalladosEnMemoria.set(det.nombre.toLowerCase(), det);
        return {
          id: det.id,
          nombre: det.nombre,
          tipo: det.tipo,
          hexPrimario: det.hexPrimario,
          coloresHex: det.coloresHex,
          patron: det.patron,
        };
      }

      // Crear entrada relacional en catalogo_colores si aún no existía
      const semilla = this.buscarSemillaColorEnMemoria(nombreLimpio);
      const partesComb =
        tipoEsperado === "COMBINACION"
          ? nombreLimpio
              .split("+")
              .map((p) => limpiarEspacios(p))
              .filter(Boolean)
          : [];
      const hexBase = semilla?.hexPrimario || "#64748B";
      const hexs = semilla?.coloresHex?.length
        ? semilla.coloresHex
        : partesComb.length > 0
          ? partesComb.map(
              (p) =>
                this.buscarSemillaColorEnMemoria(p)?.hexPrimario || "#64748B",
            )
          : [hexBase];
      const patron: PatronColorCatalogo =
        semilla?.patron ||
        (hexs.length === 2
          ? "BICOLOR"
          : hexs.length >= 3
            ? "TRICOLOR"
            : "SOLIDO");

      const insertadas = await ejecutorSql.query(
        `INSERT INTO catalogo_colores (nombre, tipo, hex_primario, colores_hex, colores_nombres, patron, activo)
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, true)
         ON CONFLICT (nombre) DO UPDATE SET
           activo = true,
           eliminado_en = NULL
         RETURNING id, nombre, tipo, hex_primario, colores_hex, patron`,
        [
          nombreLimpio,
          tipoEsperado,
          hexs[0] || hexBase,
          JSON.stringify(hexs),
          JSON.stringify(partesComb),
          patron,
        ],
      );
      if (insertadas?.[0]) {
        const det = this.mapearFilaColorDetallado(insertadas[0]);
        this.coloresEnMemoria.add(det.nombre);
        this.coloresDetalladosEnMemoria.set(det.nombre.toLowerCase(), det);
        return {
          id: det.id,
          nombre: det.nombre,
          tipo: det.tipo,
          hexPrimario: det.hexPrimario,
          coloresHex: det.coloresHex,
          patron: det.patron,
        };
      }
    } catch {
      // Fallback silencioso
    }
    return null;
  }

  private async sincronizarColoresRelacionados(
    calzadoId: string,
    entrada: {
      coloresSeleccionados?: ColorRelacionadoCalzadoDto[];
      colorTexto?: string;
      colorId?: string | null;
      actualizarTablaCalzado?: boolean;
    },
    manager?: EntityManager,
  ): Promise<{
    colorTexto: string;
    colorId: string | null;
    coloresRelacionados: ColorRelacionadoCalzado[];
  }> {
    const ejecutorSql = manager ?? this.calzadoRepositorio;
    const candidatos: {
      id?: string | null;
      colorId?: string | null;
      nombre: string;
      tipo?: TipoColorCatalogo;
      tallasAsociadas?: string[];
    }[] = [];

    if (
      Array.isArray(entrada.coloresSeleccionados) &&
      entrada.coloresSeleccionados.length > 0
    ) {
      for (const item of entrada.coloresSeleccionados) {
        const limpio = limpiarEspacios(item.nombre || "");
        if (!limpio) continue;
        candidatos.push({
          id: item.id,
          colorId: item.colorId,
          nombre: limpio,
          tipo: item.tipo,
          tallasAsociadas: Array.isArray(item.tallasAsociadas)
            ? item.tallasAsociadas.filter(Boolean)
            : [],
        });
      }
    } else if (entrada.colorTexto && limpiarEspacios(entrada.colorTexto)) {
      const partes = limpiarEspacios(entrada.colorTexto)
        .split(/[\/,]+/)
        .map((p) => limpiarEspacios(p))
        .filter(Boolean);

      partes.forEach((parte, idx) => {
        candidatos.push({
          colorId: idx === 0 && partes.length === 1 ? entrada.colorId : null,
          nombre: parte,
          tallasAsociadas: [],
        });
      });
    } else if (entrada.colorId) {
      candidatos.push({
        colorId: entrada.colorId,
        nombre: "",
        tallasAsociadas: [],
      });
    }

    const resueltos: ColorRelacionadoCalzado[] = [];
    const idsVistos = new Set<string>();

    for (let i = 0; i < candidatos.length; i += 1) {
      const resolved = await this.asegurarColorCatalogoConTipo(
        candidatos[i],
        manager,
      );
      if (!resolved || idsVistos.has(resolved.id)) continue;
      idsVistos.add(resolved.id);
      resueltos.push({
        id: resolved.id,
        nombre: resolved.nombre,
        tipo: resolved.tipo,
        hexPrimario: resolved.hexPrimario,
        coloresHex: resolved.coloresHex,
        patron: resolved.patron,
        tallasAsociadas: candidatos[i].tallasAsociadas || [],
        orden: resueltos.length,
      });
    }

    try {
      await ejecutorSql.query(
        `DELETE FROM calzados_colores WHERE calzado_id = $1`,
        [calzadoId],
      );
      for (const item of resueltos) {
        await ejecutorSql.query(
          `INSERT INTO calzados_colores (calzado_id, color_catalogo_id, tipo, tallas_asociadas, orden)
           VALUES ($1, $2, $3, $4::jsonb, $5)
           ON CONFLICT (calzado_id, color_catalogo_id) DO UPDATE SET
             tipo = EXCLUDED.tipo,
             tallas_asociadas = EXCLUDED.tallas_asociadas,
             orden = EXCLUDED.orden`,
          [
            calzadoId,
            item.id,
            item.tipo,
            JSON.stringify(item.tallasAsociadas || []),
            item.orden ?? 0,
          ],
        );
      }
    } catch {
      // Ignorar si la tabla aún no existe
    }

    const resumenColor =
      resueltos.length > 0
        ? resueltos.map((r) => r.nombre).join("/")
        : limpiarEspacios(entrada.colorTexto || "");
    const primerId = resueltos[0]?.id ?? null;

    if (entrada.actualizarTablaCalzado !== false) {
      try {
        await ejecutorSql.query(
          `UPDATE calzados SET color = $1, color_id = $2 WHERE id = $3`,
          [resumenColor, primerId, calzadoId],
        );
      } catch {
        // Ignorar
      }
    }

    return {
      colorTexto: resumenColor,
      colorId: primerId,
      coloresRelacionados: resueltos,
    };
  }

  private async adjuntarColoresRelacionados(calzados: Calzado[]): Promise<void> {
    if (!Array.isArray(calzados) || calzados.length === 0) return;

    const ids = calzados.map((c) => c.id).filter(Boolean);
    const mapaPorCalzado = new Map<string, ColorRelacionadoCalzado[]>();

    if (ids.length > 0) {
      try {
        const filas = await this.calzadoRepositorio.query(
          `SELECT
             cc.calzado_id,
             cat.id AS color_catalogo_id,
             cat.nombre,
             COALESCE(NULLIF(cc.tipo, ''), cat.tipo, 'NORMAL') AS tipo,
             cat.hex_primario,
             cat.colores_hex,
             cat.patron,
             cc.tallas_asociadas,
             cc.orden
           FROM calzados_colores cc
           INNER JOIN catalogo_colores cat ON cat.id = cc.color_catalogo_id
           WHERE cc.calzado_id = ANY($1::uuid[])
             AND cat.activo = true
             AND cat.eliminado_en IS NULL
           ORDER BY cc.orden ASC, cc.creado_en ASC`,
          [ids],
        );

        for (const fila of filas as Record<string, unknown>[]) {
          const calzadoId = String(fila.calzado_id || "");
          if (!calzadoId) continue;

          const det = this.mapearFilaColorDetallado({
            id: fila.color_catalogo_id,
            nombre: fila.nombre,
            tipo: fila.tipo,
            hex_primario: fila.hex_primario,
            colores_hex: fila.colores_hex,
            patron: fila.patron,
          });

          let tallasAsociadas: string[] = [];
          if (Array.isArray(fila.tallas_asociadas)) {
            tallasAsociadas = fila.tallas_asociadas.map(String).filter(Boolean);
          } else if (typeof fila.tallas_asociadas === "string") {
            try {
              const parseado = JSON.parse(fila.tallas_asociadas);
              if (Array.isArray(parseado)) {
                tallasAsociadas = parseado.map(String).filter(Boolean);
              }
            } catch {
              tallasAsociadas = [];
            }
          }

          const lista = mapaPorCalzado.get(calzadoId) || [];
          lista.push({
            id: det.id,
            nombre: det.nombre,
            tipo: det.tipo,
            hexPrimario: det.hexPrimario,
            coloresHex: det.coloresHex,
            patron: det.patron,
            tallasAsociadas,
            orden: Number(fila.orden ?? lista.length),
          });
          mapaPorCalzado.set(calzadoId, lista);
        }
      } catch {
        // Fallback a resolución por cadena de texto si falla SQL
      }
    }

    for (const calzado of calzados) {
      const relaciones = mapaPorCalzado.get(calzado.id);
      if (relaciones && relaciones.length > 0) {
        calzado.coloresRelacionados = relaciones;
        continue;
      }

      const texto = limpiarEspacios(calzado.color || "");
      if (!texto) {
        calzado.coloresRelacionados = [];
        continue;
      }

      const partes = texto
        .split(/[\/,]+/)
        .map((p) => limpiarEspacios(p))
        .filter(Boolean);

      calzado.coloresRelacionados = partes.map((parte, idx) => {
        const mem = this.buscarSemillaColorEnMemoria(parte);
        const tipo = mem?.tipo || this.inferirTipoColorNombre(parte);
        return {
          id: mem?.id || (idx === 0 && calzado.colorId ? calzado.colorId : ""),
          nombre: mem?.nombre || parte,
          tipo,
          hexPrimario: mem?.hexPrimario,
          coloresHex: mem?.coloresHex,
          patron: mem?.patron,
          tallasAsociadas: [],
          orden: idx,
        };
      });
    }
  }

  private normalizarFotoUrlCalzado(fotoUrl?: string | null): string | null {
    if (fotoUrl === undefined || fotoUrl === null) {
      return null;
    }
    const limpia = fotoUrl.trim();
    if (!limpia) {
      return null;
    }
    if (/^data:image\//i.test(limpia)) {
      return limpia;
    }
    try {
      const analizada = new URL(limpia);
      const ruta = analizada.pathname;
      if (
        /^\/api\/v1\/almacenamiento\/archivo\/[^\s]+$/i.test(ruta) ||
        /^\/uploads\/[^\s]+$/i.test(ruta)
      ) {
        return ruta;
      }
    } catch {
      // No es URL absoluta
    }
    if (
      /^\/api\/v1\/almacenamiento\/archivo\/[^\s]+/i.test(limpia) ||
      /^\/uploads\/[^\s]+/i.test(limpia)
    ) {
      return limpia.split(/[?#]/)[0];
    }
    return limpia;
  }

  private validarFotoUrlCalzado(fotoUrl?: string | null): void {
    const limpia = this.normalizarFotoUrlCalzado(fotoUrl);
    if (!limpia) {
      return;
    }
    if (
      /(?:^|\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i.test(
        limpia,
      )
    ) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-012",
        mensaje:
          "La URL de la fotografía no es válida porque apunta a un servidor local (localhost) inaccesible en producción",
      });
    }
    const esFormatoValido =
      /^https?:\/\/[^\s]+$/i.test(limpia) ||
      /^\/api\/v1\/almacenamiento\/archivo\/[^\s]+$/i.test(limpia) ||
      /^\/uploads\/[^\s]+$/i.test(limpia) ||
      /^data:image\/(jpeg|jpg|png|webp|avif|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(
        limpia,
      );
    if (!esFormatoValido) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-012",
        mensaje:
          "El formato de la URL o imagen de fotografía proporcionada no es válido",
      });
    }
  }

  private async generarCodigoProductoLibre(
    manager?: EntityManager,
  ): Promise<string> {
    const repositorio = manager
      ? manager.getRepository(Calzado)
      : this.calzadoRepositorio;
    const filas = await repositorio
      .createQueryBuilder("calzado")
      .select("calzado.codigoProducto", "codigo")
      .getRawMany<{ codigo: string }>();

    const ocupados = new Set<string>();
    let maxNumero = 0;

    for (const fila of filas) {
      const codigo = (fila.codigo || "").trim().toUpperCase();
      if (codigo) {
        ocupados.add(codigo);
      }
      const match = codigo.match(/^P-?0*(\d+)$/);
      if (match) {
        const num = Number(match[1]);
        if (Number.isFinite(num) && num > maxNumero) {
          maxNumero = num;
        }
      }
    }

    let candidatoNum = maxNumero + 1;
    while (
      ocupados.has(`P-${candidatoNum}`) ||
      ocupados.has(`P${candidatoNum}`)
    ) {
      candidatoNum += 1;
    }

    return `P-${candidatoNum}`;
  }

  async crear(dto: CrearCalzadoDto): Promise<Calzado> {
    if (dto.fotoUrl !== undefined && dto.fotoUrl !== null) {
      this.validarFotoUrlCalzado(dto.fotoUrl);
    }
    if (Array.isArray(dto.fotosGaleria)) {
      for (const fotoGaleria of dto.fotosGaleria) {
        this.validarFotoUrlCalzado(fotoGaleria);
      }
    }

    const rawCodigo = limpiarEspacios(dto.codigoProducto ?? "");
    const solicitaAuto = !rawCodigo || rawCodigo.toUpperCase() === "AUTO";

    const nombreProducto = normalizarNombreProducto(dto.nombreProducto);
    const esExtra = Boolean(dto.esExtra);
    const tipoProducto = esExtra
      ? TipoProducto.ACCESORIO
      : (dto.tipoProducto ?? detectarTipoProducto(nombreProducto));

    const mapaTallas = this.normalizarMapaStockPorTalla(dto.stockPorTalla);
    const clavesTallas = this.ordenarTallasClaves(Object.keys(mapaTallas));

    let stockInicial = Math.max(0, Math.floor(Number(dto.stockInicial ?? 0)));
    let talla = normalizarTalla(dto.talla, tipoProducto);

    if (clavesTallas.length > 0) {
      stockInicial = Object.values(mapaTallas).reduce(
        (acc, val) => acc + Math.max(0, Number(val) || 0),
        0,
      );
      talla = clavesTallas.join(", ");
    } else {
      if (!talla) {
        if (esExtra || tipoProducto === TipoProducto.ACCESORIO) {
          talla = TALLA_UNICA;
        } else {
          throw new BadRequestException({
            codigo: "ERR-CALZ-006",
            mensaje:
              "El calzado requiere al menos una talla (solo los accesorios o extras pueden omitirla)",
          });
        }
      }
      mapaTallas[talla] = stockInicial;
    }

    const segmentoTalla =
      dto.segmentoTalla ||
      calcularSegmentoTalla(talla, mapaTallas, tipoProducto, esExtra);

    const { coloresSeleccionados, ...dtoLimpio } = dto;
    const fotoUrlNormalizada = this.normalizarFotoUrlCalzado(dtoLimpio.fotoUrl);

    const colorLimpio =
      dtoLimpio.color !== undefined
        ? limpiarEspacios(dtoLimpio.color)
        : "Blanco";
    const colorInfo = await this.asegurarColorCatalogoId(
      colorLimpio,
      dtoLimpio.colorId,
    );
    if (colorInfo.nombre) {
      this.coloresEnMemoria.add(colorInfo.nombre);
    }

    const colorEsperadoSync =
      Array.isArray(coloresSeleccionados) && coloresSeleccionados.length > 0
        ? coloresSeleccionados
            .map((item) => this.normalizarTokenColorCatalogo(item.nombre || ""))
            .filter(Boolean)
            .join("/")
        : colorInfo.nombre;

    const catInfo = await this.asegurarCategoriaCatalogoId(
      dtoLimpio.categoria || (esExtra ? "Extra / Promoción" : "General"),
      dtoLimpio.categoriaId,
    );
    const marcaInfo = await this.asegurarMarcaCatalogoId(
      dtoLimpio.marca,
      nombreProducto,
      dtoLimpio.marcaId,
    );
    const precioVentaNumerico = Number(dtoLimpio.precioVenta ?? 0);

    const queryRunner =
      this.calzadoRepositorio.manager.connection.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      let codigoProducto: string;

      if (solicitaAuto) {
        await queryRunner.query("SELECT pg_advisory_xact_lock(84729103)");

        const duplicadoReciente = await queryRunner.manager
          .createQueryBuilder(Calzado, "c")
          .where("c.activo = :activo", { activo: true })
          .andWhere(
            "LOWER(TRIM(c.nombreProducto)) = LOWER(TRIM(:nombreProducto))",
            { nombreProducto },
          )
          .andWhere("LOWER(TRIM(c.categoria)) = LOWER(TRIM(:categoria))", {
            categoria: catInfo.nombre,
          })
          .andWhere("LOWER(TRIM(c.talla)) = LOWER(TRIM(:talla))", {
            talla,
          })
          .andWhere(
            "LOWER(TRIM(c.color)) IN (LOWER(TRIM(:colorBase)), LOWER(TRIM(:colorSync)))",
            {
              colorBase: colorInfo.nombre,
              colorSync: colorEsperadoSync || colorInfo.nombre,
            },
          )
          .andWhere("c.precioVenta = :precioVenta", {
            precioVenta: precioVentaNumerico,
          })
          .andWhere("c.creadoEn >= NOW() - INTERVAL '10 seconds'")
          .orderBy("c.creadoEn", "DESC")
          .getOne();

        if (duplicadoReciente) {
          await queryRunner.commitTransaction();
          await this.adjuntarColoresRelacionados([duplicadoReciente]);
          return duplicadoReciente;
        }

        codigoProducto = await this.generarCodigoProductoLibre(
          queryRunner.manager,
        );
      } else {
        codigoProducto = normalizarCodigoProducto(rawCodigo);
        const existente = await queryRunner.manager.findOne(Calzado, {
          where: { codigoProducto },
        });
        if (existente) {
          throw new ConflictException({
            codigo: "ERR-CALZ-005",
            mensaje: `Ya existe un calzado registrado con el código ${codigoProducto}`,
          });
        }
      }

      const nuevo = queryRunner.manager.create(Calzado, {
        ...dtoLimpio,
        fotoUrl: fotoUrlNormalizada,
        codigoProducto,
        nombreProducto,
        marca: marcaInfo.nombre,
        marcaId: marcaInfo.id,
        categoria: catInfo.nombre,
        categoriaId: catInfo.id,
        tipoProducto,
        talla,
        stockPorTalla: mapaTallas,
        segmentoTalla,
        color: colorInfo.nombre,
        colorId: colorInfo.id,
        precioCompra: Number(dtoLimpio.precioCompra ?? 0),
        precioVenta: precioVentaNumerico,
        extras: dtoLimpio.extras ? dtoLimpio.extras.trim() : null,
        esExtra,
        extrasIncluidos: Array.isArray(dtoLimpio.extrasIncluidos)
          ? dtoLimpio.extrasIncluidos
          : [],
        stockInicial,
        stockActual: stockInicial,
        totalIngresado: 0,
        totalVendido: 0,
        alertaStockMinimo: dtoLimpio.alertaStockMinimo ?? 1,
      });

      const guardado = await queryRunner.manager.save(Calzado, nuevo);
      const syncColor = await this.sincronizarColoresRelacionados(
        guardado.id,
        {
          coloresSeleccionados,
          colorTexto: guardado.color,
          colorId: guardado.colorId,
        },
        queryRunner.manager,
      );
      if (syncColor.colorTexto) {
        guardado.color = syncColor.colorTexto;
      }
      guardado.colorId = syncColor.colorId;
      guardado.coloresRelacionados = syncColor.coloresRelacionados;

      await queryRunner.commitTransaction();
      await this.asegurarNombreProductoCatalogo(guardado.nombreProducto);
      return guardado;
    } catch (error: unknown) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async actualizar(
    id: string,
    dto: ActualizarCalzadoDto,
  ): Promise<Calzado> {
    const calzado = await this.obtenerPorId(id);

    if (dto.stockActual !== undefined && dto.stockActual < 0) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-003",
        mensaje: "El stock no puede ser negativo",
      });
    }

    if (dto.fotoUrl !== undefined && dto.fotoUrl !== null) {
      const fotoTrim = dto.fotoUrl.trim();
      if (fotoTrim.length > 0) {
        this.validarFotoUrlCalzado(fotoTrim);
      }
    }
    if (Array.isArray(dto.fotosGaleria)) {
      for (const fotoGaleria of dto.fotosGaleria) {
        this.validarFotoUrlCalzado(fotoGaleria);
      }
    }

    const mapaPrevio = this.normalizarMapaStockPorTalla(calzado.stockPorTalla);
    const clavesPrevias = this.ordenarTallasClaves(Object.keys(mapaPrevio));
    const stockPrevio = Math.max(0, Math.floor(Number(calzado.stockActual || 0)));

    const {
      stockPorTalla: mapaDto,
      coloresSeleccionados,
      fotoUrl: fotoUrlDto,
      ...restoDto
    } = dto;

    if (
      dto.stockActual !== undefined &&
      (!mapaDto || typeof mapaDto !== "object") &&
      clavesPrevias.length > 1
    ) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-003",
        mensaje:
          "Para modificar el stock de un calzado con múltiples tallas debes enviar el desglose completo en stockPorTalla",
      });
    }

    Object.assign(calzado, restoDto);

    if (fotoUrlDto === null) {
      calzado.fotoUrl = null;
    } else if (typeof fotoUrlDto === "string" && fotoUrlDto.trim().length > 0) {
      calzado.fotoUrl = this.normalizarFotoUrlCalzado(fotoUrlDto);
    }

    if (dto.extras !== undefined) {
      calzado.extras = dto.extras ? dto.extras.trim() : null;
    }

    calzado.nombreProducto = normalizarNombreProducto(calzado.nombreProducto);
    const marcaInfo = await this.asegurarMarcaCatalogoId(
      dto.marca !== undefined ? dto.marca : calzado.marca,
      calzado.nombreProducto,
      dto.marcaId,
    );
    calzado.marca = marcaInfo.nombre;
    calzado.marcaId = marcaInfo.id;

    if (dto.categoria !== undefined || dto.categoriaId !== undefined) {
      const catInfo = await this.asegurarCategoriaCatalogoId(
        dto.categoria ?? calzado.categoria,
        dto.categoriaId,
      );
      calzado.categoria = catInfo.nombre;
      calzado.categoriaId = catInfo.id;
    }

    const totalVendido = Math.max(0, Math.floor(Number(calzado.totalVendido || 0)));
    const totalIngresado = Math.max(
      0,
      Math.floor(Number(calzado.totalIngresado || 0)),
    );

    if (mapaDto && typeof mapaDto === "object") {
      const mapaNormalizado = this.normalizarMapaStockPorTalla(mapaDto);
      const claves = this.ordenarTallasClaves(Object.keys(mapaNormalizado));
      if (claves.length === 0) {
        throw new BadRequestException({
          codigo: "ERR-CALZ-006",
          mensaje: "El mapa stockPorTalla debe incluir al menos una talla válida",
        });
      }
      const nuevoStockActual = sumarStockPorTalla(mapaNormalizado);
      const nuevoStockInicial =
        nuevoStockActual + totalVendido - totalIngresado;
      if (nuevoStockInicial < 0) {
        throw new BadRequestException({
          codigo: "ERR-CALZ-003",
          mensaje: `El stock resultante (${nuevoStockActual}) es incompatible con el historial del calzado (ingresado: ${totalIngresado}, vendido: ${totalVendido}): stockInicial quedaría negativo (${nuevoStockInicial})`,
        });
      }
      calzado.stockPorTalla = mapaNormalizado;
      calzado.stockActual = nuevoStockActual;
      calzado.stockInicial = nuevoStockInicial;
      calzado.talla = claves.join(", ");
    } else if (dto.talla !== undefined || dto.stockActual !== undefined) {
      calzado.talla = normalizarTalla(calzado.talla, calzado.tipoProducto);
      const nuevoStockActual =
        dto.stockActual !== undefined
          ? Math.max(0, Math.floor(Number(dto.stockActual || 0)))
          : stockPrevio;
      const nuevoStockInicial =
        nuevoStockActual + totalVendido - totalIngresado;
      if (nuevoStockInicial < 0) {
        throw new BadRequestException({
          codigo: "ERR-CALZ-003",
          mensaje: `El stock resultante (${nuevoStockActual}) es incompatible con el historial del calzado (ingresado: ${totalIngresado}, vendido: ${totalVendido}): stockInicial quedaría negativo (${nuevoStockInicial})`,
        });
      }
      calzado.stockActual = nuevoStockActual;
      calzado.stockInicial = nuevoStockInicial;

      if (clavesPrevias.length <= 1) {
        const claveUnica =
          calzado.talla || clavesPrevias[0] || TALLA_UNICA;
        calzado.stockPorTalla = {
          [claveUnica]: nuevoStockActual,
        };
        calzado.talla = claveUnica;
      }
    }

    calzado.segmentoTalla =
      dto.segmentoTalla ||
      calcularSegmentoTalla(
        calzado.talla,
        calzado.stockPorTalla,
        calzado.tipoProducto,
        calzado.esExtra,
      );

    const debeSincronizarColores =
      coloresSeleccionados !== undefined ||
      dto.color !== undefined ||
      dto.colorId !== undefined;

    if (debeSincronizarColores) {
      const colorInput =
        dto.color !== undefined
          ? limpiarEspacios(dto.color)
          : (calzado.color ?? "");
      if (
        (!coloresSeleccionados || coloresSeleccionados.length === 0) &&
        !colorInput &&
        !dto.colorId
      ) {
        calzado.color = "";
        calzado.colorId = null;
      } else {
        const colorInfo = await this.asegurarColorCatalogoId(
          colorInput,
          dto.colorId,
        );
        calzado.color = colorInfo.nombre;
        calzado.colorId = colorInfo.id;
        if (colorInfo.nombre) {
          this.coloresEnMemoria.add(colorInfo.nombre);
        }
      }
    }

    const guardado = await this.calzadoRepositorio.save(calzado);
    await this.asegurarNombreProductoCatalogo(guardado.nombreProducto);
    if (debeSincronizarColores) {
      const syncColor = await this.sincronizarColoresRelacionados(guardado.id, {
        coloresSeleccionados,
        colorTexto: guardado.color,
        colorId: guardado.colorId,
      });
      guardado.color = syncColor.colorTexto;
      guardado.colorId = syncColor.colorId;
      guardado.coloresRelacionados = syncColor.coloresRelacionados;
    } else {
      await this.adjuntarColoresRelacionados([guardado]);
    }
    return guardado;
  }

  private mapearFilaColorDetallado(
    fila: Record<string, unknown>,
  ): ColorCatalogoDetallado {
    const nombre = limpiarEspacios(String(fila.nombre || ""));
    const semilla = this.buscarSemillaColorEnMemoria(nombre);
    const tipoRaw = String(fila.tipo || semilla?.tipo || "NORMAL")
      .trim()
      .toUpperCase();
    const tipo: TipoColorCatalogo =
      tipoRaw === "COMBINACION"
        ? "COMBINACION"
        : tipoRaw === "ESPECIAL"
          ? "ESPECIAL"
          : "NORMAL";

    let coloresHex: string[] = [];
    if (Array.isArray(fila.colores_hex)) {
      coloresHex = fila.colores_hex
        .map((c) => String(c || "").trim())
        .filter(Boolean);
    } else if (typeof fila.colores_hex === "string") {
      try {
        const parseado = JSON.parse(fila.colores_hex);
        if (Array.isArray(parseado)) {
          coloresHex = parseado
            .map((c) => String(c || "").trim())
            .filter(Boolean);
        }
      } catch {
        coloresHex = [];
      }
    }

    let coloresNombres: string[] = [];
    if (Array.isArray(fila.colores_nombres)) {
      coloresNombres = fila.colores_nombres
        .map((c) => limpiarEspacios(String(c || "")))
        .filter(Boolean);
    } else if (typeof fila.colores_nombres === "string") {
      try {
        const parseado = JSON.parse(fila.colores_nombres);
        if (Array.isArray(parseado)) {
          coloresNombres = parseado
            .map((c) => limpiarEspacios(String(c || "")))
            .filter(Boolean);
        }
      } catch {
        coloresNombres = [];
      }
    }
    if (coloresNombres.length === 0 && semilla?.coloresNombres?.length) {
      coloresNombres = [...semilla.coloresNombres];
    }
    if (coloresNombres.length === 0 && tipo === "COMBINACION" && nombre) {
      coloresNombres = nombre
        .split(/[+/]/)
        .map((c) => limpiarEspacios(c))
        .filter(Boolean);
    }

    const hexPrimario =
      limpiarEspacios(String(fila.hex_primario || "")) ||
      coloresHex[0] ||
      semilla?.hexPrimario ||
      "#6B7280";

    if (coloresHex.length === 0) {
      coloresHex =
        semilla?.coloresHex && semilla.coloresHex.length > 0
          ? [...semilla.coloresHex]
          : [hexPrimario];
    }

    const patronRaw = String(fila.patron || semilla?.patron || "SOLIDO")
      .trim()
      .toUpperCase();
    const patronesValidos: PatronColorCatalogo[] = [
      "SOLIDO",
      "GRADIENTE",
      "ANIMAL",
      "BICOLOR",
      "TRICOLOR",
    ];
    const patron: PatronColorCatalogo = patronesValidos.includes(
      patronRaw as PatronColorCatalogo,
    )
      ? (patronRaw as PatronColorCatalogo)
      : "SOLIDO";

    return {
      id: String(fila.id || semilla?.id || `mem-color-${nombre.toLowerCase()}`),
      nombre,
      tipo,
      hexPrimario,
      coloresHex,
      coloresNombres,
      patron,
      descripcion:
        fila.descripcion !== undefined && fila.descripcion !== null
          ? String(fila.descripcion)
          : (semilla?.descripcion ?? null),
      activo: fila.activo !== undefined ? Boolean(fila.activo) : true,
      eliminadoEn: fila.eliminado_en
        ? new Date(String(fila.eliminado_en)).toISOString()
        : null,
    };
  }

  async obtenerColores(): Promise<string[]> {
    const conjunto = new Set<string>(this.coloresEnMemoria);

    try {
      const filasCatalogo = await this.calzadoRepositorio.query(
        `SELECT nombre
         FROM catalogo_colores
         WHERE activo = true AND eliminado_en IS NULL
         ORDER BY nombre ASC`,
      );
      for (const fila of filasCatalogo) {
        if (fila?.nombre && String(fila.nombre).trim()) {
          conjunto.add(String(fila.nombre).trim());
        }
      }
    } catch {
      // Ignorar si la tabla aún no existe
    }

    try {
      const filasCalzados = await this.calzadoRepositorio
        .createQueryBuilder("calzado")
        .select("DISTINCT calzado.color", "color")
        .where("calzado.activo = :activo", { activo: true })
        .andWhere("calzado.color IS NOT NULL")
        .andWhere("TRIM(calzado.color) != ''")
        .getRawMany<{ color: string }>();

      for (const fila of filasCalzados) {
        const limpio = limpiarEspacios(fila.color);
        if (limpio) {
          conjunto.add(limpio);
        }
      }
    } catch {
      // Ignorar
    }

    return Array.from(conjunto).sort((a, b) => a.localeCompare(b, "es"));
  }

  async obtenerColoresDetallados(): Promise<ColorCatalogoDetallado[]> {
    try {
      const filas = await this.calzadoRepositorio.query(
        `SELECT id, nombre, tipo, hex_primario, colores_hex, colores_nombres, patron, descripcion, activo, eliminado_en
         FROM catalogo_colores
         WHERE activo = true AND eliminado_en IS NULL
         ORDER BY
           CASE
             WHEN tipo = 'ESPECIAL' THEN 0
             WHEN tipo = 'COMBINACION' THEN 1
             ELSE 2
           END,
           nombre ASC`,
      );
      if (Array.isArray(filas)) {
        const mapeados = filas.map((fila: Record<string, unknown>) =>
          this.mapearFilaColorDetallado(fila),
        );
        for (const item of mapeados) {
          this.coloresDetalladosEnMemoria.set(item.nombre.toLowerCase(), item);
        }
        return mapeados;
      }
    } catch {
      // Fallback seguro en memoria si falla SQL
    }

    const ordenTipo: Record<TipoColorCatalogo, number> = {
      ESPECIAL: 0,
      COMBINACION: 1,
      NORMAL: 2,
    };
    return Array.from(this.coloresDetalladosEnMemoria.values())
      .filter((c) => c.activo && !c.eliminadoEn)
      .sort((a, b) => {
        if (a.tipo !== b.tipo) return ordenTipo[a.tipo] - ordenTipo[b.tipo];
        return a.nombre.localeCompare(b.nombre, "es");
      });
  }

  async registrarColor(
    entrada: string | RegistrarColorCatalogoDto,
  ): Promise<{
    nombre: string;
    colores: string[];
    detalle: ColorCatalogoDetallado;
  }> {
    const dto: RegistrarColorCatalogoDto =
      typeof entrada === "string" ? { nombre: entrada } : entrada || {};
    const nombresComponentes = Array.isArray(dto.coloresNombres)
      ? dto.coloresNombres.map((c) => limpiarEspacios(c)).filter(Boolean)
      : [];

    const nombreManual = limpiarEspacios(dto.nombre || dto.color || "");
    const semillaPrevia = nombreManual
      ? this.coloresDetalladosEnMemoria.get(nombreManual.toLowerCase())
      : undefined;

    const tipo: TipoColorCatalogo =
      dto.tipo === "COMBINACION"
        ? "COMBINACION"
        : dto.tipo === "ESPECIAL"
          ? "ESPECIAL"
          : !dto.tipo && semillaPrevia?.tipo
            ? semillaPrevia.tipo
            : "NORMAL";

    const limpio =
      tipo === "COMBINACION" && nombresComponentes.length > 0
        ? nombresComponentes.join("+")
        : nombreManual;

    if (!limpio) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-007",
        mensaje:
          tipo === "COMBINACION"
            ? "Debes seleccionar al menos dos colores para la combinación"
            : "El nombre del color o categoría no puede estar vacío",
      });
    }

    const semillaExistente =
      this.coloresDetalladosEnMemoria.get(limpio.toLowerCase()) ||
      semillaPrevia;

    const coloresNombresFinal =
      nombresComponentes.length > 0
        ? nombresComponentes
        : tipo === "COMBINACION"
          ? limpio
              .split(/[+/]/)
              .map((c) => limpiarEspacios(c))
              .filter(Boolean)
          : semillaExistente?.coloresNombres || [];

    const coloresHex =
      Array.isArray(dto.coloresHex) && dto.coloresHex.length > 0
        ? dto.coloresHex.map((c) => limpiarEspacios(c)).filter(Boolean)
        : semillaExistente?.coloresHex ||
          (dto.hexPrimario ? [limpiarEspacios(dto.hexPrimario)] : ["#6B7280"]);
    const hexPrimario =
      limpiarEspacios(dto.hexPrimario || "") ||
      coloresHex[0] ||
      semillaExistente?.hexPrimario ||
      "#6B7280";
    const patron: PatronColorCatalogo =
      dto.patron ||
      semillaExistente?.patron ||
      (coloresHex.length === 2
        ? "BICOLOR"
        : coloresHex.length >= 3
          ? "TRICOLOR"
          : "SOLIDO");
    const descripcion =
      dto.descripcion !== undefined
        ? limpiarEspacios(dto.descripcion) || null
        : (semillaExistente?.descripcion ?? null);

    this.coloresEnMemoria.add(limpio);

    let detalle: ColorCatalogoDetallado = {
      id: semillaExistente?.id || `mem-color-${Date.now()}`,
      nombre: limpio,
      tipo,
      hexPrimario,
      coloresHex,
      coloresNombres: coloresNombresFinal,
      patron,
      descripcion,
      activo: true,
      eliminadoEn: null,
    };

    try {
      const existentes = await this.calzadoRepositorio.query(
        `SELECT id, nombre
         FROM catalogo_colores
         WHERE LOWER(TRIM(nombre)) = LOWER(TRIM($1))
         LIMIT 1`,
        [limpio],
      );
      const nombreCanonico =
        Array.isArray(existentes) && existentes[0]?.nombre
          ? String(existentes[0].nombre).trim()
          : limpio;

      const filas = await this.calzadoRepositorio.query(
        `INSERT INTO catalogo_colores (nombre, tipo, hex_primario, colores_hex, colores_nombres, patron, descripcion, activo, eliminado_en)
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7, true, NULL)
         ON CONFLICT (nombre) DO UPDATE SET
           activo = true,
           eliminado_en = NULL,
           tipo = COALESCE($2, catalogo_colores.tipo),
           hex_primario = COALESCE($3, catalogo_colores.hex_primario),
           colores_hex = CASE WHEN $4::jsonb != '[]'::jsonb THEN $4::jsonb ELSE catalogo_colores.colores_hex END,
           colores_nombres = CASE WHEN $5::jsonb != '[]'::jsonb THEN $5::jsonb ELSE catalogo_colores.colores_nombres END,
           patron = COALESCE($6, catalogo_colores.patron),
           descripcion = COALESCE($7, catalogo_colores.descripcion)
         RETURNING id, nombre, tipo, hex_primario, colores_hex, colores_nombres, patron, descripcion, activo, eliminado_en`,
        [
          nombreCanonico,
          tipo,
          hexPrimario,
          JSON.stringify(coloresHex),
          JSON.stringify(coloresNombresFinal),
          patron,
          descripcion,
        ],
      );
      if (Array.isArray(filas) && filas[0]) {
        detalle = this.mapearFilaColorDetallado(filas[0]);
      }
    } catch {
      // Ya está en memoria
    }

    this.coloresDetalladosEnMemoria.set(limpio.toLowerCase(), detalle);
    const colores = await this.obtenerColores();
    return { nombre: limpio, colores, detalle };
  }

  async actualizarColorCatalogo(
    id: string,
    dto: ActualizarColorCatalogoDto,
  ): Promise<ColorCatalogoDetallado> {
    let filaExistente: Record<string, unknown> | null = null;
    try {
      const filas = await this.calzadoRepositorio.query(
        `SELECT id, nombre, tipo, hex_primario, colores_hex, colores_nombres, patron, descripcion, activo, eliminado_en
         FROM catalogo_colores
         WHERE id::text = $1 OR LOWER(nombre) = LOWER($1)
         LIMIT 1`,
        [id],
      );
      if (Array.isArray(filas) && filas[0]) {
        filaExistente = filas[0];
      }
    } catch {
      // Buscar en memoria si falla SQL
    }

    const enMemoria = Array.from(this.coloresDetalladosEnMemoria.values()).find(
      (c) => c.id === id || c.nombre.toLowerCase() === id.toLowerCase(),
    );

    if (!filaExistente && !enMemoria) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-008",
        mensaje: `Color o categoría especial con identificador ${id} no encontrado en el catálogo`,
      });
    }

    const actual = filaExistente
      ? this.mapearFilaColorDetallado(filaExistente)
      : (enMemoria as ColorCatalogoDetallado);

    const nombreAnterior = actual.nombre;
    const nuevoTipo: TipoColorCatalogo = dto.tipo || actual.tipo;
    const nuevosColoresNombres =
      Array.isArray(dto.coloresNombres) && dto.coloresNombres.length > 0
        ? dto.coloresNombres.map((c) => limpiarEspacios(c)).filter(Boolean)
        : actual.coloresNombres || [];
    const nombreDto = limpiarEspacios(dto.nombre || dto.color || "");
    const nuevoNombre =
      nuevoTipo === "COMBINACION" &&
      Array.isArray(dto.coloresNombres) &&
      dto.coloresNombres.length > 0 &&
      !nombreDto
        ? nuevosColoresNombres.join("+")
        : nombreDto ||
          (nuevoTipo === "COMBINACION" && nuevosColoresNombres.length > 0
            ? nuevosColoresNombres.join("+")
            : actual.nombre);
    const nuevosColoresHex =
      Array.isArray(dto.coloresHex) && dto.coloresHex.length > 0
        ? dto.coloresHex.map((c) => limpiarEspacios(c)).filter(Boolean)
        : actual.coloresHex;
    const nuevoHexPrimario =
      limpiarEspacios(dto.hexPrimario || "") ||
      nuevosColoresHex[0] ||
      actual.hexPrimario;
    const nuevoPatron: PatronColorCatalogo =
      dto.patron ||
      (nuevosColoresHex.length === 2
        ? "BICOLOR"
        : nuevosColoresHex.length >= 3
          ? "TRICOLOR"
          : actual.patron);
    const nuevaDescripcion =
      dto.descripcion !== undefined
        ? dto.descripcion
          ? limpiarEspacios(dto.descripcion)
          : null
        : (actual.descripcion ?? null);
    const nuevoActivo = dto.activo !== undefined ? dto.activo : actual.activo;

    let actualizado: ColorCatalogoDetallado = {
      id: actual.id,
      nombre: nuevoNombre,
      tipo: nuevoTipo,
      hexPrimario: nuevoHexPrimario,
      coloresHex: nuevosColoresHex,
      coloresNombres: nuevosColoresNombres,
      patron: nuevoPatron,
      descripcion: nuevaDescripcion,
      activo: nuevoActivo,
      eliminadoEn: nuevoActivo ? null : actual.eliminadoEn || null,
    };

    try {
      const filas = await this.calzadoRepositorio.query(
        `UPDATE catalogo_colores
         SET nombre = $1,
             tipo = $2,
             hex_primario = $3,
             colores_hex = $4::jsonb,
             colores_nombres = $5::jsonb,
             patron = $6,
             descripcion = $7,
             activo = $8,
             eliminado_en = CASE WHEN $8 = true THEN NULL ELSE COALESCE(eliminado_en, CURRENT_TIMESTAMP) END
         WHERE id::text = $9 OR LOWER(nombre) = LOWER($10)
         RETURNING id, nombre, tipo, hex_primario, colores_hex, colores_nombres, patron, descripcion, activo, eliminado_en`,
        [
          nuevoNombre,
          nuevoTipo,
          nuevoHexPrimario,
          JSON.stringify(nuevosColoresHex),
          JSON.stringify(nuevosColoresNombres),
          nuevoPatron,
          nuevaDescripcion,
          nuevoActivo,
          actual.id,
          nombreAnterior,
        ],
      );
      if (Array.isArray(filas) && filas[0]) {
        actualizado = this.mapearFilaColorDetallado(filas[0]);
      }
    } catch {
      // Conservar actualización en memoria
    }

    if (
      nuevoNombre.toLowerCase() !== nombreAnterior.toLowerCase() ||
      nuevoNombre !== nombreAnterior
    ) {
      this.coloresEnMemoria.delete(nombreAnterior);
      this.coloresDetalladosEnMemoria.delete(nombreAnterior.toLowerCase());
      if (dto.actualizarCalzados !== false) {
        try {
          await this.calzadoRepositorio.query(
            `UPDATE calzados
             SET color = $1,
                 color_id = COALESCE(color_id, NULLIF($2, '')::uuid)
             WHERE (color_id IS NOT NULL AND color_id::text = $2)
                OR LOWER(TRIM(color)) = LOWER(TRIM($3))`,
            [nuevoNombre, actual.id, nombreAnterior],
          );
          await this.calzadoRepositorio.query(
            `UPDATE calzados c
             SET color = sub.resumen
             FROM (
               SELECT cc.calzado_id,
                      STRING_AGG(cat.nombre, '/' ORDER BY cc.orden ASC, cc.creado_en ASC) AS resumen
               FROM calzados_colores cc
               INNER JOIN catalogo_colores cat ON cat.id = cc.color_catalogo_id
               WHERE cat.activo = true
                 AND cat.eliminado_en IS NULL
                 AND cc.calzado_id IN (
                   SELECT calzado_id FROM calzados_colores WHERE color_catalogo_id::text = $1
                 )
               GROUP BY cc.calzado_id
             ) sub
             WHERE c.id = sub.calzado_id`,
            [actualizado.id],
          );
        } catch {
          // Ignorar si id no es uuid válido (memoria)
        }
      }
    }

    if (nuevoActivo) {
      this.coloresEnMemoria.add(nuevoNombre);
    } else {
      this.coloresEnMemoria.delete(nuevoNombre);
    }
    this.coloresDetalladosEnMemoria.set(nuevoNombre.toLowerCase(), actualizado);

    return actualizado;
  }

  async eliminarColorCatalogo(id: string): Promise<{
    id: string;
    nombre: string;
    eliminado: boolean;
    activo: boolean;
    calzadosActualizados: number;
  }> {
    let nombreEliminado = "";
    let idReal = id;
    let encontrado = false;

    try {
      const filas = await this.calzadoRepositorio.query(
        `UPDATE catalogo_colores
         SET activo = false,
             eliminado_en = COALESCE(eliminado_en, CURRENT_TIMESTAMP)
         WHERE id::text = $1 OR LOWER(nombre) = LOWER($1)
         RETURNING id, nombre`,
        [id],
      );
      if (Array.isArray(filas) && filas[0]) {
        encontrado = true;
        idReal = String(filas[0].id || id);
        nombreEliminado = String(filas[0].nombre || "");
      }
    } catch {
      // Fallback memoria
    }

    const enMemoria = Array.from(this.coloresDetalladosEnMemoria.values()).find(
      (c) => c.id === id || c.nombre.toLowerCase() === id.toLowerCase(),
    );
    if (enMemoria) {
      encontrado = true;
      nombreEliminado = nombreEliminado || enMemoria.nombre;
      enMemoria.activo = false;
      enMemoria.eliminadoEn = new Date().toISOString();
      this.coloresDetalladosEnMemoria.set(
        enMemoria.nombre.toLowerCase(),
        enMemoria,
      );
      this.coloresEnMemoria.delete(enMemoria.nombre);
    }

    if (!encontrado) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-008",
        mensaje: `Color o categoría especial con identificador ${id} no encontrado en el catálogo`,
      });
    }

    let calzadosActualizados = 0;
    if (nombreEliminado) {
      this.coloresEnMemoria.delete(nombreEliminado);

      // Remover este color o categoría/combinación de los calzados asociados
      try {
        const asociados = await this.calzadoRepositorio.query(
          `SELECT id, color, color_id
           FROM calzados
           WHERE color_id::text = $1
              OR LOWER(TRIM(color)) = LOWER(TRIM($2))
              OR LOWER(color) LIKE $3`,
          [idReal, nombreEliminado, `%${nombreEliminado.toLowerCase()}%`],
        );

        const objetivoLower = nombreEliminado.trim().toLowerCase();
        if (Array.isArray(asociados)) {
          for (const zapato of asociados) {
            const colorActual = String(zapato.color || "").trim();
            const vinculadoPorId = String(zapato.color_id || "") === idReal;

            if (
              vinculadoPorId ||
              colorActual.toLowerCase() === objetivoLower
            ) {
              await this.calzadoRepositorio.query(
                `UPDATE calzados SET color = '', color_id = NULL WHERE id = $1`,
                [zapato.id],
              );
              calzadosActualizados += 1;
              continue;
            }

            // Si el calzado tenía múltiples colores separados por '+' o '/', quitar solo el token eliminado
            const partes = colorActual
              .split(/\s*([+/])\s*/)
              .map((p) => p.trim())
              .filter(Boolean);
            const restantes: string[] = [];
            for (const parte of partes) {
              if (parte === "+" || parte === "/") continue;
              if (parte.toLowerCase() === objetivoLower) continue;
              restantes.push(parte);
            }

            if (restantes.length !== partes.filter((p) => p !== "+" && p !== "/").length) {
              const separador = colorActual.includes("+") ? "+" : "/";
              const nuevoColor = restantes.join(separador);
              await this.calzadoRepositorio.query(
                `UPDATE calzados
                 SET color = $1,
                     color_id = CASE WHEN $1 = '' THEN NULL ELSE color_id END
                 WHERE id = $2`,
                [nuevoColor, zapato.id],
              );
              calzadosActualizados += 1;
            }
          }
        }
      } catch {
        // Ignorar si no hay calzados vinculados
      }
    }

    return {
      id: idReal,
      nombre: nombreEliminado,
      eliminado: true,
      activo: false,
      calzadosActualizados,
    };
  }

  async listarExtrasCatalogo(): Promise<ExtraCatalogoItem[]> {
    try {
      const filas = await this.calzadoRepositorio.query(
        `SELECT id, nombre, descripcion, activo, creado_en
         FROM catalogo_extras
         WHERE activo = true
         ORDER BY nombre ASC`,
      );
      if (Array.isArray(filas) && filas.length > 0) {
        const items: ExtraCatalogoItem[] = filas.map(
          (f: Record<string, unknown>) => ({
            id: String(f.id),
            nombre: limpiarEspacios(String(f.nombre || "")),
            descripcion:
              f.descripcion !== undefined && f.descripcion !== null
                ? String(f.descripcion)
                : null,
            activo: f.activo !== undefined ? Boolean(f.activo) : true,
            creadoEn: f.creado_en
              ? new Date(String(f.creado_en)).toISOString()
              : undefined,
          }),
        );
        for (const item of items) {
          this.extrasCatalogoEnMemoria.set(item.nombre.toLowerCase(), item);
        }
        return items;
      }
    } catch {
      // Fallback memoria
    }

    return Array.from(this.extrasCatalogoEnMemoria.values())
      .filter((e) => e.activo)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }

  async crearExtraCatalogo(
    dto: CrearExtraCatalogoDto,
  ): Promise<ExtraCatalogoItem> {
    const nombreLimpio = limpiarEspacios(dto.nombre || "");
    if (!nombreLimpio) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-008",
        mensaje: "El nombre del extra promocional no puede estar vacío",
      });
    }

    const descripcion = dto.descripcion
      ? limpiarEspacios(dto.descripcion)
      : null;

    let item: ExtraCatalogoItem = {
      id: `mem-extra-${Date.now()}`,
      nombre: nombreLimpio,
      descripcion,
      activo: true,
      creadoEn: new Date().toISOString(),
    };

    try {
      const filas = await this.calzadoRepositorio.query(
        `INSERT INTO catalogo_extras (nombre, descripcion, activo)
         VALUES ($1, $2, true)
         ON CONFLICT (nombre) DO UPDATE SET
           activo = true,
           descripcion = COALESCE($2, catalogo_extras.descripcion)
         RETURNING id, nombre, descripcion, activo, creado_en`,
        [nombreLimpio, descripcion],
      );
      if (Array.isArray(filas) && filas[0]) {
        item = {
          id: String(filas[0].id),
          nombre: limpiarEspacios(String(filas[0].nombre || "")),
          descripcion:
            filas[0].descripcion !== undefined && filas[0].descripcion !== null
              ? String(filas[0].descripcion)
              : null,
          activo: Boolean(filas[0].activo),
          creadoEn: filas[0].creado_en
            ? new Date(String(filas[0].creado_en)).toISOString()
            : new Date().toISOString(),
        };
      }
    } catch {
      // Conservar en memoria
    }

    this.extrasCatalogoEnMemoria.set(nombreLimpio.toLowerCase(), item);
    return item;
  }

  async actualizarExtraCatalogo(
    id: string,
    dto: ActualizarExtraCatalogoDto,
  ): Promise<ExtraCatalogoItem> {
    let filaExistente: Record<string, unknown> | null = null;
    try {
      const filas = await this.calzadoRepositorio.query(
        `SELECT id, nombre, descripcion, activo, creado_en
         FROM catalogo_extras
         WHERE id::text = $1 OR LOWER(nombre) = LOWER($1)
         LIMIT 1`,
        [id],
      );
      if (Array.isArray(filas) && filas[0]) {
        filaExistente = filas[0];
      }
    } catch {
      // Fallback memoria
    }

    const enMemoria = Array.from(this.extrasCatalogoEnMemoria.values()).find(
      (e) => e.id === id || e.nombre.toLowerCase() === id.toLowerCase(),
    );

    if (!filaExistente && !enMemoria) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-008",
        mensaje: `Extra promocional con identificador ${id} no encontrado en el catálogo`,
      });
    }

    const nombreAnterior = filaExistente
      ? limpiarEspacios(String(filaExistente.nombre || ""))
      : (enMemoria?.nombre ?? "");
    const nuevoNombre = limpiarEspacios(dto.nombre || "") || nombreAnterior;
    const nuevaDescripcion =
      dto.descripcion !== undefined
        ? dto.descripcion
          ? limpiarEspacios(dto.descripcion)
          : null
        : filaExistente && filaExistente.descripcion !== null
          ? String(filaExistente.descripcion)
          : (enMemoria?.descripcion ?? null);
    const nuevoActivo =
      dto.activo !== undefined
        ? dto.activo
        : filaExistente !== null
          ? Boolean(filaExistente.activo)
          : (enMemoria?.activo ?? true);

    let actualizado: ExtraCatalogoItem = {
      id: filaExistente ? String(filaExistente.id) : (enMemoria?.id ?? id),
      nombre: nuevoNombre,
      descripcion: nuevaDescripcion,
      activo: nuevoActivo,
      creadoEn: enMemoria?.creadoEn || new Date().toISOString(),
    };

    try {
      const filas = await this.calzadoRepositorio.query(
        `UPDATE catalogo_extras
         SET nombre = $1,
             descripcion = $2,
             activo = $3
         WHERE id::text = $4 OR LOWER(nombre) = LOWER($5)
         RETURNING id, nombre, descripcion, activo, creado_en`,
        [
          nuevoNombre,
          nuevaDescripcion,
          nuevoActivo,
          actualizado.id,
          nombreAnterior,
        ],
      );
      if (Array.isArray(filas) && filas[0]) {
        actualizado = {
          id: String(filas[0].id),
          nombre: limpiarEspacios(String(filas[0].nombre || "")),
          descripcion:
            filas[0].descripcion !== undefined && filas[0].descripcion !== null
              ? String(filas[0].descripcion)
              : null,
          activo: Boolean(filas[0].activo),
          creadoEn: filas[0].creado_en
            ? new Date(String(filas[0].creado_en)).toISOString()
            : actualizado.creadoEn,
        };
      }
    } catch {
      // Conservar en memoria
    }

    if (nombreAnterior.toLowerCase() !== nuevoNombre.toLowerCase()) {
      this.extrasCatalogoEnMemoria.delete(nombreAnterior.toLowerCase());
    }
    this.extrasCatalogoEnMemoria.set(nuevoNombre.toLowerCase(), actualizado);

    return actualizado;
  }

  async eliminarExtraCatalogo(id: string): Promise<{
    id: string;
    nombre: string;
    eliminado: boolean;
    activo: boolean;
  }> {
    let nombreEliminado = "";
    let encontrado = false;

    try {
      const filas = await this.calzadoRepositorio.query(
        `UPDATE catalogo_extras
         SET activo = false
         WHERE id::text = $1 OR LOWER(nombre) = LOWER($1)
         RETURNING id, nombre`,
        [id],
      );
      if (Array.isArray(filas) && filas[0]) {
        encontrado = true;
        nombreEliminado = String(filas[0].nombre || "");
      }
    } catch {
      // Fallback memoria
    }

    const enMemoria = Array.from(this.extrasCatalogoEnMemoria.values()).find(
      (e) => e.id === id || e.nombre.toLowerCase() === id.toLowerCase(),
    );
    if (enMemoria) {
      encontrado = true;
      nombreEliminado = nombreEliminado || enMemoria.nombre;
      enMemoria.activo = false;
      this.extrasCatalogoEnMemoria.set(
        enMemoria.nombre.toLowerCase(),
        enMemoria,
      );
    }

    if (!encontrado) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-008",
        mensaje: `Extra promocional con identificador ${id} no encontrado en el catálogo`,
      });
    }

    return {
      id,
      nombre: nombreEliminado,
      eliminado: true,
      activo: false,
    };
  }

  async programarPromocion(
    dto: ProgramarPromocionDto,
  ): Promise<{ calzadosAfectados: number; mensaje: string; modelo: string }> {
    let calzadoBase: Calzado | null = null;
    let nombreModelo = dto.nombreModelo?.trim();

    if (dto.calzadoId) {
      calzadoBase = await this.obtenerPorId(String(dto.calzadoId));
      if (!nombreModelo) {
        nombreModelo = calzadoBase.nombreProducto;
      }
    }

    if (!nombreModelo && !calzadoBase) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-004",
        mensaje:
          "Debe especificar un calzado o un nombre de modelo para programar la promoción",
      });
    }

    const esLimpieza = !dto.precioPromocion || Number(dto.precioPromocion) <= 0;
    const precioPromocion = esLimpieza ? null : Number(dto.precioPromocion);
    const promocionFechaInicio = esLimpieza
      ? null
      : dto.promocionFechaInicio?.trim() || null;
    const promocionFechaFin = esLimpieza
      ? null
      : dto.promocionFechaFin?.trim() || null;
    const promocionMotivo = esLimpieza
      ? null
      : dto.promocionMotivo?.trim() || "Liquidación";

    let calzadosAfectados = 0;
    const aplicarATodoElModelo =
      dto.aplicarATodoElModelo === true ||
      (!dto.calzadoId && Boolean(nombreModelo));

    if (aplicarATodoElModelo && nombreModelo) {
      const query = this.calzadoRepositorio
        .createQueryBuilder("calzado")
        .where("calzado.activo = :activo", { activo: true })
        .andWhere(
          "LOWER(TRIM(calzado.nombreProducto)) = LOWER(TRIM(:nombreModelo))",
          {
            nombreModelo,
          },
        );

      let calzados = await query.getMany();
      if (calzados.length === 0 && calzadoBase) {
        calzados = [calzadoBase];
      }

      for (const item of calzados) {
        item.precioPromocion = precioPromocion;
        item.promocionFechaInicio = promocionFechaInicio;
        item.promocionFechaFin = promocionFechaFin;
        item.promocionMotivo = promocionMotivo;
      }

      await this.calzadoRepositorio.save(calzados);
      calzadosAfectados = calzados.length;
    } else if (calzadoBase) {
      calzadoBase.precioPromocion = precioPromocion;
      calzadoBase.promocionFechaInicio = promocionFechaInicio;
      calzadoBase.promocionFechaFin = promocionFechaFin;
      calzadoBase.promocionMotivo = promocionMotivo;
      await this.calzadoRepositorio.save(calzadoBase);
      calzadosAfectados = 1;
    }

    const mensaje = esLimpieza
      ? `Promoción removida exitosamente (${calzadosAfectados} variantes actualizadas)`
      : `Promoción de Bs ${precioPromocion} programada exitosamente (${calzadosAfectados} variantes actualizadas)`;

    return {
      calzadosAfectados,
      mensaje,
      modelo: nombreModelo || calzadoBase?.nombreProducto || "",
    };
  }

  async obtenerMarcas(): Promise<string[]> {
    const conjunto = new Set<string>();
    try {
      const filasCat = await this.calzadoRepositorio.query(
        `SELECT nombre FROM catalogo_marcas WHERE activo = true ORDER BY nombre ASC`,
      );
      for (const f of filasCat) {
        const nombre = limpiarEspacios(String(f?.nombre || ""));
        if (nombre && nombre !== MARCA_SIN_DEFINIR) conjunto.add(nombre);
      }
    } catch {
      // Fallback
    }

    const filas = await this.calzadoRepositorio
      .createQueryBuilder("calzado")
      .select("DISTINCT calzado.marca", "marca")
      .where("calzado.activo = :activo", { activo: true })
      .orderBy("calzado.marca", "ASC")
      .getRawMany<{ marca: string }>();
    for (const fila of filas) {
      const nombre = limpiarEspacios(fila.marca);
      if (nombre && nombre !== MARCA_SIN_DEFINIR) conjunto.add(nombre);
    }

    return Array.from(conjunto).sort((a, b) => a.localeCompare(b, "es"));
  }

  async obtenerMarcasDetalladas(): Promise<MarcaCatalogoItem[]> {
    try {
      const filas = await this.calzadoRepositorio.query(`
        SELECT cm.id, cm.nombre, cm.activo, cm.creado_en,
          COUNT(c.id)::int AS total_calzados
        FROM catalogo_marcas cm
        LEFT JOIN calzados c ON (c.marca_id = cm.id OR LOWER(TRIM(c.marca)) = LOWER(TRIM(cm.nombre))) AND c.activo = true
        WHERE cm.activo = true
        GROUP BY cm.id, cm.nombre, cm.activo, cm.creado_en
        ORDER BY cm.nombre ASC
      `);
      return filas.map((f: Record<string, unknown>) => ({
        id: String(f.id),
        nombre: String(f.nombre),
        activo: f.activo !== false,
        totalCalzados: Number(f.total_calzados ?? 0),
        creadoEn: f.creado_en ? String(f.creado_en) : undefined,
      }));
    } catch {
      const nombres = await this.obtenerMarcas();
      return nombres.map((nombre, idx) => ({
        id: `mem-marca-${idx}`,
        nombre,
        activo: true,
        totalCalzados: 0,
      }));
    }
  }

  async crearMarcaCatalogo(
    dto: CrearMarcaCatalogoDto,
  ): Promise<MarcaCatalogoItem> {
    const limpio = limpiarEspacios(dto.nombre);
    if (!limpio) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-009",
        mensaje: "El nombre de la marca no puede estar vacío",
      });
    }

    const filas = await this.calzadoRepositorio.query(
      `INSERT INTO catalogo_marcas (nombre, activo)
       VALUES ($1, true)
       ON CONFLICT (nombre) DO UPDATE SET activo = true
       RETURNING id, nombre, activo, creado_en`,
      [limpio],
    );
    const f = filas[0];
    return {
      id: String(f.id),
      nombre: String(f.nombre),
      activo: f.activo !== false,
      totalCalzados: 0,
      creadoEn: f.creado_en ? String(f.creado_en) : undefined,
    };
  }

  async actualizarMarcaCatalogo(
    id: string,
    dto: ActualizarMarcaCatalogoDto,
  ): Promise<MarcaCatalogoItem> {
    const existentes = await this.calzadoRepositorio.query(
      `SELECT id, nombre, activo, creado_en FROM catalogo_marcas WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (!existentes?.[0]) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-010",
        mensaje: "No existe la marca solicitada en el catálogo",
      });
    }

    const anterior = String(existentes[0].nombre);
    const nuevoNombre = dto.nombre ? limpiarEspacios(dto.nombre) : anterior;
    if (!nuevoNombre) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-009",
        mensaje: "El nombre de la marca no puede estar vacío",
      });
    }

    const activo =
      dto.activo !== undefined ? dto.activo : existentes[0].activo !== false;

    const filas = await this.calzadoRepositorio.query(
      `UPDATE catalogo_marcas SET nombre = $1, activo = $2 WHERE id = $3 RETURNING id, nombre, activo, creado_en`,
      [nuevoNombre, activo, id],
    );

    if (nuevoNombre !== anterior && dto.actualizarCalzados !== false) {
      await this.calzadoRepositorio.query(
        `UPDATE calzados SET marca = $1, marca_id = $2 WHERE marca_id = $2 OR LOWER(TRIM(marca)) = LOWER(TRIM($3))`,
        [nuevoNombre, id, anterior],
      );
    }

    const f = filas[0];
    return {
      id: String(f.id),
      nombre: String(f.nombre),
      activo: f.activo !== false,
      creadoEn: f.creado_en ? String(f.creado_en) : undefined,
    };
  }

  private async asegurarNombreProductoCatalogo(
    nombreProducto?: string | null,
  ): Promise<void> {
    const limpio = limpiarEspacios(nombreProducto);
    if (!limpio) return;
    try {
      const existente = await this.calzadoRepositorio.query(
        `SELECT id FROM catalogo_nombres_producto WHERE LOWER(TRIM(nombre)) = LOWER(TRIM($1)) LIMIT 1`,
        [limpio],
      );
      if (existente?.[0]) {
        await this.calzadoRepositorio.query(
          `UPDATE catalogo_nombres_producto SET activo = true WHERE id = $1`,
          [existente[0].id],
        );
        return;
      }
      await this.calzadoRepositorio.query(
        `INSERT INTO catalogo_nombres_producto (nombre, activo)
         VALUES ($1, true)
         ON CONFLICT (nombre) DO UPDATE SET activo = true`,
        [limpio],
      );
    } catch {
      // Ignorar si falla inserción en catálogo de nombres
    }
  }

  private async verificarUsoCatalogoEnCalzados(
    tipo: "marca" | "categoria" | "nombre_producto",
    id: string,
    nombre: string,
  ): Promise<{ total: number; codigos: string[] }> {
    const filtroSql =
      tipo === "marca"
        ? `activo = true AND (marca_id = $1 OR LOWER(TRIM(marca)) = LOWER(TRIM($2)))`
        : tipo === "categoria"
          ? `activo = true AND (categoria_id = $1 OR LOWER(TRIM(categoria)) = LOWER(TRIM($2)))`
          : `activo = true AND LOWER(TRIM(nombre_producto)) = LOWER(TRIM($2))`;

    const parametros = tipo === "nombre_producto" ? [nombre] : [id, nombre];
    const sqlFinal =
      tipo === "nombre_producto"
        ? `activo = true AND LOWER(TRIM(nombre_producto)) = LOWER(TRIM($1))`
        : filtroSql;

    const filas = await this.calzadoRepositorio.query(
      `SELECT codigo_producto
       FROM calzados
       WHERE ${sqlFinal}
       ORDER BY creado_en DESC`,
      parametros,
    );

    const codigos = Array.isArray(filas)
      ? filas.map((f: Record<string, unknown>) => String(f.codigo_producto || "")).filter(Boolean)
      : [];
    return { total: codigos.length, codigos };
  }

  async eliminarMarcaCatalogo(id: string): Promise<{ id: string; eliminado: boolean }> {
    const existentes = await this.calzadoRepositorio.query(
      `SELECT id, nombre FROM catalogo_marcas WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (!existentes?.[0]) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-010",
        mensaje: "No existe la marca solicitada en el catálogo",
      });
    }

    const nombre = String(existentes[0].nombre);
    const uso = await this.verificarUsoCatalogoEnCalzados("marca", id, nombre);
    if (uso.total > 0) {
      const ejemplos = uso.codigos.slice(0, 3).join(", ");
      throw new ConflictException({
        codigo: "ERR-CALZ-013",
        mensaje: `No se puede eliminar la marca "${nombre}" porque está siendo utilizada por ${uso.total} ${uso.total === 1 ? "producto activo" : "productos activos"}${ejemplos ? ` (${ejemplos})` : ""}.`,
      });
    }

    await this.calzadoRepositorio.query(
      `DELETE FROM catalogo_marcas WHERE id = $1`,
      [id],
    );
    return { id, eliminado: true };
  }

  async obtenerCategorias(): Promise<string[]> {
    const conjunto = new Set<string>();
    try {
      const filasCat = await this.calzadoRepositorio.query(
        `SELECT nombre FROM catalogo_categorias WHERE activo = true ORDER BY nombre ASC`,
      );
      for (const f of filasCat) {
        const nombre = limpiarEspacios(String(f?.nombre || ""));
        if (nombre) conjunto.add(nombre);
      }
    } catch {
      // Fallback
    }

    const filas = await this.calzadoRepositorio
      .createQueryBuilder("calzado")
      .select("DISTINCT calzado.categoria", "categoria")
      .where("calzado.activo = :activo", { activo: true })
      .andWhere("calzado.categoria IS NOT NULL")
      .andWhere("TRIM(calzado.categoria) != ''")
      .orderBy("calzado.categoria", "ASC")
      .getRawMany<{ categoria: string }>();

    for (const fila of filas) {
      const cat = fila.categoria?.trim();
      if (cat) conjunto.add(cat);
    }

    return Array.from(conjunto).sort((a, b) => a.localeCompare(b, "es"));
  }

  async obtenerCategoriasDetalladas(): Promise<CategoriaCatalogoItem[]> {
    try {
      const filas = await this.calzadoRepositorio.query(`
        SELECT cc.id, cc.nombre, cc.descripcion, cc.activo, cc.creado_en,
          COUNT(c.id)::int AS total_calzados
        FROM catalogo_categorias cc
        LEFT JOIN calzados c ON (c.categoria_id = cc.id OR LOWER(TRIM(c.categoria)) = LOWER(TRIM(cc.nombre))) AND c.activo = true
        WHERE cc.activo = true
        GROUP BY cc.id, cc.nombre, cc.descripcion, cc.activo, cc.creado_en
        ORDER BY cc.nombre ASC
      `);
      return filas.map((f: Record<string, unknown>) => ({
        id: String(f.id),
        nombre: String(f.nombre),
        descripcion: f.descripcion ? String(f.descripcion) : null,
        activo: f.activo !== false,
        totalCalzados: Number(f.total_calzados ?? 0),
        creadoEn: f.creado_en ? String(f.creado_en) : undefined,
      }));
    } catch {
      const nombres = await this.obtenerCategorias();
      return nombres.map((nombre, idx) => ({
        id: `mem-cat-${idx}`,
        nombre,
        descripcion: null,
        activo: true,
        totalCalzados: 0,
      }));
    }
  }

  async crearCategoriaCatalogo(
    dto: CrearCategoriaCatalogoDto,
  ): Promise<CategoriaCatalogoItem> {
    const limpio = limpiarEspacios(dto.nombre);
    if (!limpio) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-009",
        mensaje: "El nombre de la categoría no puede estar vacío",
      });
    }

    const filas = await this.calzadoRepositorio.query(
      `INSERT INTO catalogo_categorias (nombre, descripcion, activo)
       VALUES ($1, $2, true)
       ON CONFLICT (nombre) DO UPDATE SET
         descripcion = COALESCE(EXCLUDED.descripcion, catalogo_categorias.descripcion),
         activo = true
       RETURNING id, nombre, descripcion, activo, creado_en`,
      [limpio, dto.descripcion ? limpiarEspacios(dto.descripcion) : null],
    );
    const f = filas[0];
    return {
      id: String(f.id),
      nombre: String(f.nombre),
      descripcion: f.descripcion ? String(f.descripcion) : null,
      activo: f.activo !== false,
      totalCalzados: 0,
      creadoEn: f.creado_en ? String(f.creado_en) : undefined,
    };
  }

  async actualizarCategoriaCatalogo(
    id: string,
    dto: ActualizarCategoriaCatalogoDto,
  ): Promise<CategoriaCatalogoItem> {
    const existentes = await this.calzadoRepositorio.query(
      `SELECT id, nombre, descripcion, activo, creado_en FROM catalogo_categorias WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (!existentes?.[0]) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-010",
        mensaje: "No existe la categoría solicitada en el catálogo",
      });
    }

    const anterior = String(existentes[0].nombre);
    const nuevoNombre = dto.nombre ? limpiarEspacios(dto.nombre) : anterior;
    if (!nuevoNombre) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-009",
        mensaje: "El nombre de la categoría no puede estar vacío",
      });
    }

    const descripcionFinal =
      dto.descripcion !== undefined
        ? dto.descripcion
          ? limpiarEspacios(dto.descripcion)
          : null
        : existentes[0].descripcion;
    const activo =
      dto.activo !== undefined ? dto.activo : existentes[0].activo !== false;

    const filas = await this.calzadoRepositorio.query(
      `UPDATE catalogo_categorias SET nombre = $1, descripcion = $2, activo = $3 WHERE id = $4 RETURNING id, nombre, descripcion, activo, creado_en`,
      [nuevoNombre, descripcionFinal, activo, id],
    );

    if (nuevoNombre !== anterior && dto.actualizarCalzados !== false) {
      await this.calzadoRepositorio.query(
        `UPDATE calzados SET categoria = $1, categoria_id = $2 WHERE categoria_id = $2 OR LOWER(TRIM(categoria)) = LOWER(TRIM($3))`,
        [nuevoNombre, id, anterior],
      );
    }

    const f = filas[0];
    return {
      id: String(f.id),
      nombre: String(f.nombre),
      descripcion: f.descripcion ? String(f.descripcion) : null,
      activo: f.activo !== false,
      creadoEn: f.creado_en ? String(f.creado_en) : undefined,
    };
  }

  async eliminarCategoriaCatalogo(
    id: string,
  ): Promise<{ id: string; eliminado: boolean }> {
    const existentes = await this.calzadoRepositorio.query(
      `SELECT id, nombre FROM catalogo_categorias WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (!existentes?.[0]) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-010",
        mensaje: "No existe la categoría solicitada en el catálogo",
      });
    }

    const nombre = String(existentes[0].nombre);
    const uso = await this.verificarUsoCatalogoEnCalzados("categoria", id, nombre);
    if (uso.total > 0) {
      const ejemplos = uso.codigos.slice(0, 3).join(", ");
      throw new ConflictException({
        codigo: "ERR-CALZ-013",
        mensaje: `No se puede eliminar la categoría "${nombre}" porque está siendo utilizada por ${uso.total} ${uso.total === 1 ? "producto activo" : "productos activos"}${ejemplos ? ` (${ejemplos})` : ""}.`,
      });
    }

    await this.calzadoRepositorio.query(
      `DELETE FROM catalogo_categorias WHERE id = $1`,
      [id],
    );
    return { id, eliminado: true };
  }

  async obtenerNombresProductoDetallado(): Promise<NombreProductoCatalogoItem[]> {
    try {
      const filas = await this.calzadoRepositorio.query(`
        SELECT cnp.id, cnp.nombre, cnp.activo, cnp.creado_en,
          COUNT(c.id)::int AS total_calzados
        FROM catalogo_nombres_producto cnp
        LEFT JOIN calzados c ON LOWER(TRIM(c.nombre_producto)) = LOWER(TRIM(cnp.nombre)) AND c.activo = true
        WHERE cnp.activo = true
        GROUP BY cnp.id, cnp.nombre, cnp.activo, cnp.creado_en
        ORDER BY cnp.nombre ASC
      `);
      return filas.map((f: Record<string, unknown>) => ({
        id: String(f.id),
        nombre: String(f.nombre),
        activo: f.activo !== false,
        totalCalzados: Number(f.total_calzados ?? 0),
        creadoEn: f.creado_en ? String(f.creado_en) : undefined,
      }));
    } catch {
      const filas = await this.calzadoRepositorio
        .createQueryBuilder("calzado")
        .select("TRIM(calzado.nombreProducto)", "nombre")
        .addSelect("COUNT(*)", "total")
        .where("calzado.activo = :activo", { activo: true })
        .groupBy("TRIM(calzado.nombreProducto)")
        .orderBy("TRIM(calzado.nombreProducto)", "ASC")
        .getRawMany<{ nombre: string; total: string }>();

      return filas.map((f, idx) => ({
        id: `mem-nombre-${idx}`,
        nombre: String(f.nombre),
        activo: true,
        totalCalzados: Number(f.total ?? 0),
      }));
    }
  }

  async crearNombreProductoCatalogo(
    dto: CrearNombreProductoCatalogoDto,
  ): Promise<NombreProductoCatalogoItem> {
    const limpio = normalizarNombreProducto(dto.nombre);
    if (!limpio) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-009",
        mensaje: "El nombre del producto no puede estar vacío",
      });
    }

    const existente = await this.calzadoRepositorio.query(
      `SELECT id, nombre, activo, creado_en FROM catalogo_nombres_producto WHERE LOWER(TRIM(nombre)) = LOWER(TRIM($1)) LIMIT 1`,
      [limpio],
    );
    if (existente?.[0]) {
      await this.calzadoRepositorio.query(
        `UPDATE catalogo_nombres_producto SET activo = true WHERE id = $1`,
        [existente[0].id],
      );
      const uso = await this.verificarUsoCatalogoEnCalzados(
        "nombre_producto",
        String(existente[0].id),
        String(existente[0].nombre),
      );
      return {
        id: String(existente[0].id),
        nombre: String(existente[0].nombre),
        activo: true,
        totalCalzados: uso.total,
        creadoEn: existente[0].creado_en ? String(existente[0].creado_en) : undefined,
      };
    }

    const filas = await this.calzadoRepositorio.query(
      `INSERT INTO catalogo_nombres_producto (nombre, activo)
       VALUES ($1, true)
       ON CONFLICT (nombre) DO UPDATE SET activo = true
       RETURNING id, nombre, activo, creado_en`,
      [limpio],
    );
    const f = filas[0];
    return {
      id: String(f.id),
      nombre: String(f.nombre),
      activo: f.activo !== false,
      totalCalzados: 0,
      creadoEn: f.creado_en ? String(f.creado_en) : undefined,
    };
  }

  async actualizarNombreProductoCatalogo(
    id: string,
    dto: ActualizarNombreProductoCatalogoDto,
  ): Promise<NombreProductoCatalogoItem> {
    const existentes = await this.calzadoRepositorio.query(
      `SELECT id, nombre, activo, creado_en FROM catalogo_nombres_producto WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (!existentes?.[0]) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-010",
        mensaje: "No existe el nombre de producto solicitado en el catálogo",
      });
    }

    const anterior = String(existentes[0].nombre);
    const nuevoNombre = dto.nombre ? normalizarNombreProducto(dto.nombre) : anterior;
    if (!nuevoNombre) {
      throw new BadRequestException({
        codigo: "ERR-CALZ-009",
        mensaje: "El nombre del producto no puede estar vacío",
      });
    }

    const activo =
      dto.activo !== undefined ? dto.activo : existentes[0].activo !== false;

    const filas = await this.calzadoRepositorio.query(
      `UPDATE catalogo_nombres_producto SET nombre = $1, activo = $2 WHERE id = $3 RETURNING id, nombre, activo, creado_en`,
      [nuevoNombre, activo, id],
    );

    if (nuevoNombre !== anterior && dto.actualizarCalzados !== false) {
      await this.calzadoRepositorio.query(
        `UPDATE calzados SET nombre_producto = $1 WHERE LOWER(TRIM(nombre_producto)) = LOWER(TRIM($2))`,
        [nuevoNombre, anterior],
      );
    }

    const f = filas[0];
    return {
      id: String(f.id),
      nombre: String(f.nombre),
      activo: f.activo !== false,
      creadoEn: f.creado_en ? String(f.creado_en) : undefined,
    };
  }

  async eliminarNombreProductoCatalogo(
    id: string,
  ): Promise<{ id: string; eliminado: boolean }> {
    const existentes = await this.calzadoRepositorio.query(
      `SELECT id, nombre FROM catalogo_nombres_producto WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (!existentes?.[0]) {
      throw new NotFoundException({
        codigo: "ERR-CALZ-010",
        mensaje: "No existe el nombre de producto solicitado en el catálogo",
      });
    }

    const nombre = String(existentes[0].nombre);
    const uso = await this.verificarUsoCatalogoEnCalzados(
      "nombre_producto",
      id,
      nombre,
    );
    if (uso.total > 0) {
      const ejemplos = uso.codigos.slice(0, 3).join(", ");
      throw new ConflictException({
        codigo: "ERR-CALZ-013",
        mensaje: `No se puede eliminar el nombre "${nombre}" porque está siendo utilizado por ${uso.total} ${uso.total === 1 ? "producto activo" : "productos activos"}${ejemplos ? ` (${ejemplos})` : ""}.`,
      });
    }

    await this.calzadoRepositorio.query(
      `DELETE FROM catalogo_nombres_producto WHERE id = $1`,
      [id],
    );
    return { id, eliminado: true };
  }

  async eliminarCalzado(
    id: string,
  ): Promise<{ id: string; codigoProducto: string; eliminado: boolean }> {
    const calzado = await this.obtenerPorId(id);

    const [ventasRef, ingresosRef] = await Promise.all([
      this.calzadoRepositorio.query(
        `SELECT COUNT(*)::int AS total FROM detalles_venta WHERE calzado_id = $1`,
        [id],
      ),
      this.calzadoRepositorio.query(
        `SELECT COUNT(*)::int AS total FROM ingresos_mercancia WHERE calzado_id = $1`,
        [id],
      ),
    ]);

    const totalVentasRef = Number(ventasRef?.[0]?.total ?? 0);
    const totalIngresosRef = Number(ingresosRef?.[0]?.total ?? 0);

    if (
      totalVentasRef > 0 ||
      totalIngresosRef > 0 ||
      Number(calzado.totalVendido || 0) > 0 ||
      Number(calzado.totalIngresado || 0) > 0
    ) {
      throw new ConflictException({
        codigo: "ERR-CALZ-014",
        mensaje: `No se puede eliminar "${calzado.nombreProducto}" (${calzado.codigoProducto}) porque ya tiene ventas o ingresos de mercancía registrados.`,
      });
    }

    await this.calzadoRepositorio.query(`DELETE FROM calzados WHERE id = $1`, [
      id,
    ]);

    return {
      id,
      codigoProducto: calzado.codigoProducto,
      eliminado: true,
    };
  }

  async ajustarStock(
    id: string,
    delta: number,
    tallaEspecifica?: string,
  ): Promise<Calzado> {
    const deltaEntero = Math.trunc(Number(delta) || 0);
    const queryRunner =
      this.calzadoRepositorio.manager.connection.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const calzado = await queryRunner.manager.findOne(Calzado, {
        where: { id, activo: true },
        lock: { mode: "pessimistic_write" },
      });
      if (!calzado) {
        throw new NotFoundException({
          codigo: "ERR-CALZ-001",
          mensaje: `Calzado con ID ${id} no encontrado`,
        });
      }

      const mapa = this.normalizarMapaStockPorTalla(calzado.stockPorTalla);
      const claves = this.ordenarTallasClaves(Object.keys(mapa));

      if (claves.length > 0) {
        const clave = resolverClaveTallaEnMapa(mapa, tallaEspecifica, {
          permitirUnicaConExistencias: false,
        });
        if (!clave) {
          throw new BadRequestException({
            codigo: "ERR-CALZ-002",
            mensaje: `Debes especificar una talla válida para ajustar el stock de ${calzado.nombreProducto} (${calzado.codigoProducto}). Tallas registradas: ${describirTallasDisponibles(mapa)}`,
          });
        }
        const disponibleEnTalla = mapa[clave] ?? 0;
        const nuevoSaldoTalla = disponibleEnTalla + deltaEntero;
        if (nuevoSaldoTalla < 0) {
          throw new BadRequestException({
            codigo: "ERR-CALZ-003",
            mensaje: `Stock insuficiente para ${calzado.nombreProducto} (Talla: ${clave}). Disponible: ${disponibleEnTalla}`,
          });
        }
        mapa[clave] = nuevoSaldoTalla;
        calzado.stockPorTalla = mapa;
        calzado.stockActual = sumarStockPorTalla(mapa);
        calzado.talla = this.ordenarTallasClaves(Object.keys(mapa)).join(", ");
      } else {
        const nuevoStockActual = Number(calzado.stockActual || 0) + deltaEntero;
        if (nuevoStockActual < 0) {
          throw new BadRequestException({
            codigo: "ERR-CALZ-003",
            mensaje: `Stock insuficiente para ${calzado.nombreProducto} (Talla: ${tallaEspecifica || calzado.talla}). Disponible: ${calzado.stockActual}`,
          });
        }
        calzado.stockActual = nuevoStockActual;
      }

      const nuevoStockInicial =
        calzado.stockActual +
        Math.max(0, Math.floor(Number(calzado.totalVendido || 0))) -
        Math.max(0, Math.floor(Number(calzado.totalIngresado || 0)));

      if (nuevoStockInicial < 0) {
        throw new BadRequestException({
          codigo: "ERR-CALZ-003",
          mensaje: `El ajuste de stock dejaría stockInicial negativo (${nuevoStockInicial}) para ${calzado.nombreProducto}`,
        });
      }

      calzado.stockInicial = nuevoStockInicial;
      calzado.segmentoTalla = calcularSegmentoTalla(
        calzado.talla,
        calzado.stockPorTalla,
        calzado.tipoProducto,
        calzado.esExtra,
      );

      const guardado = await queryRunner.manager.save(Calzado, calzado);
      await queryRunner.commitTransaction();
      await this.adjuntarColoresRelacionados([guardado]);
      return guardado;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async obtenerStockCritico(): Promise<Calzado[]> {
    return this.calzadoRepositorio
      .createQueryBuilder("calzado")
      .where("calzado.activo = :activo", { activo: true })
      .andWhere("calzado.stockActual <= 1")
      .orderBy("calzado.stockActual", "ASC")
      .getMany();
  }
}
