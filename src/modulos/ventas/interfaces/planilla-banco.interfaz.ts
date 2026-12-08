import {
  MotivoDescuento,
} from "../entidades/venta.entidad";

/** Fila de la Planilla para Banco: un producto vendido (sin datos del cliente). */
export interface FilaPlanillaBanco {
  /** Fecha de la venta en formato ISO `YYYY-MM-DD`. */
  fecha: string;
  numeroTicket: string;
  codigoProducto: string;
  nombreProducto: string;
  talla: string;
  cantidad: number;
  precioUnitario: number;
  descuento: number;
  motivoDescuento: MotivoDescuento | null;
  motivoTexto: string | null;
  total: number;
  formaPago: string;
}

export interface ResumenPlanillaBanco {
  totalOperaciones: number;
  totalUnidades: number;
  ventasBrutasBs: number;
  descuentosTotalesBs: number;
  ventasNetasBs: number;
  fechaPrimeraVenta: string | null;
  fechaUltimaVenta: string | null;
}

export interface PlanillaBanco {
  filas: FilaPlanillaBanco[];
  resumen: ResumenPlanillaBanco;
}
