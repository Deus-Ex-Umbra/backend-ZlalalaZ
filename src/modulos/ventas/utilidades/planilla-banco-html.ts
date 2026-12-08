import { MotivoDescuento } from "../entidades/venta.entidad";
import {
  FilaPlanillaBanco,
  ResumenPlanillaBanco,
} from "../interfaces/planilla-banco.interfaz";

const ETIQUETAS_MOTIVO: Record<MotivoDescuento, string> = {
  [MotivoDescuento.CLIENTE_FRECUENTE]: "Cliente frecuente",
  [MotivoDescuento.PROMOCION]: "Promoción",
  [MotivoDescuento.LIQUIDACION]: "Liquidación",
  [MotivoDescuento.CAMBIO_MERCADERIA]: "Cambio de mercadería",
  [MotivoDescuento.ACTUALIZACION]: "Actualización",
  [MotivoDescuento.OTRO]: "Otro",
};

export interface DatosHtmlPlanillaBanco {
  filas: FilaPlanillaBanco[];
  resumen: ResumenPlanillaBanco;
  logoDataUrl: string | null;
  fechaInicio?: string;
  fechaFin?: string;
}

export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatearMontoBs(valor: number): string {
  return valor.toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Convierte `YYYY-MM-DD` en `dd/MM/yyyy`. */
export function formatearFechaCorta(fechaIso: string | null): string {
  if (!fechaIso) {
    return "—";
  }
  const [anio, mes, dia] = fechaIso.slice(0, 10).split("-");
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : fechaIso;
}

export function describirMotivo(fila: FilaPlanillaBanco): string {
  if (fila.descuento <= 0) {
    return "—";
  }
  const partes: string[] = [];
  if (fila.motivoDescuento) {
    partes.push(ETIQUETAS_MOTIVO[fila.motivoDescuento] ?? fila.motivoDescuento);
  }
  if (fila.motivoTexto) {
    partes.push(fila.motivoTexto);
  }
  return partes.length > 0 ? partes.join(" — ") : "Sin motivo registrado";
}

function describirPeriodo(
  resumen: ResumenPlanillaBanco,
  fechaInicio?: string,
  fechaFin?: string,
): string {
  if (!fechaInicio && !fechaFin) {
    return `Todo el histórico (${formatearFechaCorta(resumen.fechaPrimeraVenta)} al ${formatearFechaCorta(resumen.fechaUltimaVenta)})`;
  }
  return `Del ${fechaInicio ? formatearFechaCorta(fechaInicio) : "inicio"} al ${fechaFin ? formatearFechaCorta(fechaFin) : "presente"}`;
}

/** Plantilla del pie de página de Puppeteer con numeración `Página X de Y`. */
export const PIE_PAGINA_PLANILLA_BANCO = `
<div style="width:100%;font-size:8px;font-family:Arial,Helvetica,sans-serif;color:#555;padding:0 10mm;display:flex;justify-content:space-between;">
  <span>Tienda LA, LA, LA — Planilla de Ventas para Banco</span>
  <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
</div>`;

export function construirHtmlPlanillaBanco(datos: DatosHtmlPlanillaBanco): string {
  const { filas, resumen, logoDataUrl, fechaInicio, fechaFin } = datos;
  const emitidaEl = new Date().toLocaleString("es-BO", {
    timeZone: "America/La_Paz",
    dateStyle: "short",
    timeStyle: "short",
  });

  const filasHtml = filas
    .map((fila) => {
      const producto = `${escaparHtml(fila.codigoProducto)} — ${escaparHtml(fila.nombreProducto)}`;
      const talla = fila.talla
        ? ` <span class="sec">(Talla ${escaparHtml(fila.talla)})</span>`
        : "";
      return `<tr>
  <td class="nw">${formatearFechaCorta(fila.fecha)}</td>
  <td class="nw">${escaparHtml(fila.numeroTicket)}</td>
  <td>${producto}${talla}</td>
  <td class="num">${fila.cantidad}</td>
  <td class="num nw">${formatearMontoBs(fila.precioUnitario)}</td>
  <td class="num nw">${fila.descuento > 0 ? formatearMontoBs(fila.descuento) : "—"}</td>
  <td class="motivo">${escaparHtml(describirMotivo(fila))}</td>
  <td class="num nw"><strong>${formatearMontoBs(fila.total)}</strong></td>
  <td class="nw">${escaparHtml(fila.formaPago)}</td>
</tr>`;
    })
    .join("\n");

  const logoHtml = logoDataUrl
    ? `<img class="logo" src="${logoDataUrl}" alt="LaLaLa" />`
    : "";

  const cuerpoTabla =
    filas.length > 0
      ? filasHtml
      : `<tr><td colspan="9" class="vacio">No hay ventas registradas en el período seleccionado.</td></tr>`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Planilla de Ventas para Banco</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1a1a1a; font-size: 9.5px; margin: 0; }
  .encabezado { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #1a1a1a; padding-bottom: 8px; margin-bottom: 10px; }
  .logo { height: 54px; width: auto; }
  .titulos h1 { font-size: 16px; margin: 0 0 2px; }
  .titulos h2 { font-size: 11px; margin: 0; font-weight: normal; color: #444; }
  .meta { margin-left: auto; text-align: right; font-size: 9px; color: #444; line-height: 1.5; }
  .resumen { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 10px; }
  .kpi { border: 1px solid #c9c9c9; border-radius: 4px; padding: 6px 8px; }
  .kpi .etq { font-size: 8px; text-transform: uppercase; color: #666; letter-spacing: .04em; }
  .kpi .val { font-size: 13px; font-weight: bold; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tfoot { display: table-row-group; }
  th { background: #1a1a1a; color: #fff; font-size: 8.5px; text-align: left; padding: 5px 6px; text-transform: uppercase; letter-spacing: .03em; }
  td { padding: 4px 6px; border-bottom: 1px solid #e0e0e0; vertical-align: top; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  tbody tr:nth-child(even) td { background: #f6f6f6; }
  .num { text-align: right; }
  .nw { white-space: nowrap; }
  .sec { color: #666; }
  .motivo { color: #333; max-width: 190px; }
  .vacio { text-align: center; padding: 18px; color: #666; }
  tfoot td { font-weight: bold; border-top: 2px solid #1a1a1a; border-bottom: none; background: #fff; }
</style>
</head>
<body>
  <div class="encabezado">
    ${logoHtml}
    <div class="titulos">
      <h1>Tienda LA, LA, LA — Calzados Brasileños</h1>
      <h2>Planilla de Ventas Diarias · Extracto para Banco</h2>
    </div>
    <div class="meta">
      <div>Período: ${escaparHtml(describirPeriodo(resumen, fechaInicio, fechaFin))}</div>
      <div>Emitida el ${escaparHtml(emitidaEl)} (hora de Bolivia)</div>
      <div>Montos expresados en bolivianos (Bs)</div>
    </div>
  </div>

  <div class="resumen">
    <div class="kpi"><div class="etq">Operaciones</div><div class="val">${resumen.totalOperaciones}</div></div>
    <div class="kpi"><div class="etq">Unidades vendidas</div><div class="val">${resumen.totalUnidades}</div></div>
    <div class="kpi"><div class="etq">Ventas brutas</div><div class="val">Bs ${formatearMontoBs(resumen.ventasBrutasBs)}</div></div>
    <div class="kpi"><div class="etq">Descuentos totales</div><div class="val">Bs ${formatearMontoBs(resumen.descuentosTotalesBs)}</div></div>
    <div class="kpi"><div class="etq">Ventas netas</div><div class="val">Bs ${formatearMontoBs(resumen.ventasNetasBs)}</div></div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Fecha</th>
        <th>Ticket</th>
        <th>Producto</th>
        <th class="num">Cant.</th>
        <th class="num">Precio unit. (Bs)</th>
        <th class="num">Rebaja (Bs)</th>
        <th>Motivo de la rebaja</th>
        <th class="num">Total (Bs)</th>
        <th>Forma de pago</th>
      </tr>
    </thead>
    <tbody>
${cuerpoTabla}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="3">TOTALES</td>
        <td class="num">${resumen.totalUnidades}</td>
        <td></td>
        <td class="num nw">${formatearMontoBs(resumen.descuentosTotalesBs)}</td>
        <td></td>
        <td class="num nw">${formatearMontoBs(resumen.ventasNetasBs)}</td>
        <td></td>
      </tr>
    </tfoot>
  </table>
</body>
</html>`;
}
