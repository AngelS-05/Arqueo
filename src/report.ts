import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  CASH_DENOMINATIONS_CENTS,
  cashCountedCents,
  discountCents,
  formatCordobas,
  litersSold,
  pumpSalesCents,
  totalsForTurn,
  type Receipt,
  type Turn,
} from "./domain";

export function createTurnReportPdf(turn: Turn): File {
  const doc = new jsPDF();
  const totals = totalsForTurn(turn);
  const date = new Date(turn.startedAt).toLocaleString("es-NI");
  const finalInvoice = turn.finalInvoiceNumber || "Pendiente";
  doc.setFontSize(18);
  doc.text("Reporte de arqueo de turno", 14, 18);
  doc.setFontSize(10);
  doc.text(`Fecha: ${date}`, 14, 26);
  doc.text(`Rango de facturas: ${turn.initialInvoiceNumber || "—"} a ${finalInvoice}`, 14, 32);
  let y = 40;
  const table = (
    title: string,
    head: string[],
    body: string[][],
    totalLabel: string,
    totalCents: number,
    footer?: string[],
  ) => {
    autoTable(doc, {
      startY: y,
      head: [[{ content: title, colSpan: head.length }], head],
      body: body.length ? body : [head.length === 1 ? ["Sin registros"] : Array.from({ length: head.length }, (_, index) => index === 0 ? "—" : "")],
      foot: [footer ?? (head.length === 1
        ? [`${totalLabel}: ${formatCordobas(totalCents)}`]
        : [{ content: totalLabel, colSpan: head.length - 1 }, formatCordobas(totalCents)])],
      showFoot: "lastPage",
      theme: "striped",
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [16, 42, 35] },
      footStyles: { fillColor: [232, 241, 235], textColor: [16, 42, 35], fontStyle: "bold" },
      margin: { left: 14, right: 14 },
      rowPageBreak: "avoid",
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  };

  table(
    "Bombas",
    ["Bomba / combustible", "Inicial", "Final", "Precio/L", "Litros", "Venta"],
    turn.pumps.map((pump) => [
      `Bomba ${pump.id} · ${pump.fuel}`,
      String(pump.initialReading),
      pump.finalReading === null ? "Pendiente" : String(pump.finalReading),
      formatCordobas(pump.priceCentsPerLiter),
      litersSold(pump) === null ? "—" : String(litersSold(pump)),
      litersSold(pump) === null ? "—" : formatCordobas(pumpSalesCents(pump)),
    ]),
    "Total venta",
    totals.pumpSalesCents,
    [
      "Total venta",
      "",
      "",
      "",
      String(turn.pumps.reduce((sum, pump) => sum + (litersSold(pump) ?? 0), 0)),
      formatCordobas(totals.pumpSalesCents),
    ],
  );
  const receiptRows = (records: Receipt[]) => records.map((item) => [item.number, item.detail || "—", formatCordobas(item.amountCents)]);
  table("Créditos regulares", ["Factura", "Cliente o detalle", "Monto"], receiptRows(turn.regularCredits), "Total créditos", totals.regularCreditsCents);
  table("Alcaldía de Nagarote", ["Factura", "Detalle", "Monto"], receiptRows(turn.nagarote), "Total Nagarote", totals.nagaroteCents);
  table("Alcaldía de La Paz Centro", ["Factura", "Detalle", "Monto"], receiptRows(turn.laPazCentro), "Total La Paz Centro", totals.laPazCentroCents);
  table("Vouchers POS", ["Monto"], turn.posVouchers.map((item) => [formatCordobas(item.amountCents)]), "Total vouchers POS", totals.posVouchersCents);
  table("Imprevistos", ["Detalle", "Solicitó", "Comprobante", "Monto"], turn.incidents.map((item) => [item.detail, item.requestedBy, item.number || "—", formatCordobas(item.amountCents)]), "Total imprevistos", totals.incidentsCents);
  const grossDiscounts = turn.discounts.reduce((sum, item) => sum + item.grossCents, 0);
  const netDiscounts = grossDiscounts - totals.discountsCents;
  table(
    "Descuentos",
    ["Factura", "Pago", "Bruto", "Descuento", "Neto"],
    turn.discounts.map((item) => [item.number || "—", item.payment, formatCordobas(item.grossCents), formatCordobas(discountCents(item)), formatCordobas(item.grossCents - discountCents(item))]),
    "Total descuentos",
    totals.discountsCents,
    ["Totales", "", formatCordobas(grossDiscounts), formatCordobas(totals.discountsCents), formatCordobas(netDiscounts)],
  );
  table("Anticipos", ["Nombre", "Monto"], turn.advances.map((item, index) => [`Anticipo ${index + 1}`, formatCordobas(item.amountCents)]), "Total anticipos", totals.advancesCents);

  autoTable(doc, {
    startY: y,
    head: [["Resumen de efectivo"]],
    body: [["Efectivo esperado", formatCordobas(totals.cashExpectedCents)]],
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: [29, 96, 73] },
    margin: { left: 14, right: 14 },
  });
  y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 2;
  autoTable(doc, {
    startY: y,
    head: [["Denominación", "Cantidad", "Subtotal"]],
    body: CASH_DENOMINATIONS_CENTS.map((denomination) => [
      formatCordobas(denomination),
      String(turn.cashCounts[denomination] ?? 0),
      formatCordobas(denomination * (turn.cashCounts[denomination] ?? 0)),
    ]),
    foot: [["Centavos / monedas menores", "", formatCordobas(turn.coinsRemainderCents)], ["Total contado", "", formatCordobas(cashCountedCents(turn))]],
    theme: "striped",
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [16, 42, 35] },
    footStyles: { fillColor: [232, 241, 235], textColor: [16, 42, 35], fontStyle: "bold" },
    margin: { left: 14, right: 14 },
  });
  y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  autoTable(doc, {
    startY: y,
    body: [["Diferencia", differenceLabel(totals.differenceCents)]],
    theme: "grid",
    styles: { fontSize: 11, cellPadding: 3, fontStyle: "bold" },
    margin: { left: 14, right: 14 },
  });
  const filenameDate = new Date(turn.startedAt).toISOString().slice(0, 10);
  return new File([doc.output("blob")], `arqueo-${filenameDate}.pdf`, { type: "application/pdf" });
}

function differenceLabel(differenceCents: number): string {
  if (differenceCents === 0) return "Cuadrado";
  return differenceCents > 0 ? `Sobra ${formatCordobas(differenceCents)}` : `Falta ${formatCordobas(Math.abs(differenceCents))}`;
}
