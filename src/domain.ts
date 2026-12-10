export type PumpId = 1 | 2 | 3 | 4;

export type Pump = {
  id: PumpId;
  fuel: "Diésel" | "Gasolina";
  priceCentsPerLiter: number;
  initialReading: number;
  finalReading: number;
};

export type Receipt = {
  id: string;
  number: string;
  detail: string;
  amountCents: number;
};

export type Discount = {
  id: string;
  number: string;
  grossCents: number;
  payment: "Tarjeta" | "Efectivo";
};

export type Incident = Receipt & {
  requestedBy: string;
};

export type Turn = {
  id: string;
  startedAt: string;
  closedAt?: string;
  pumps: Pump[];
  regularCredits: Receipt[];
  nagarote: Receipt[];
  laPazCentro: Receipt[];
  discounts: Discount[];
  posVouchers: Receipt[];
  incidents: Incident[];
  cashCountedCents: number;
};

export type TurnTotals = {
  pumpSalesCents: number;
  regularCreditsCents: number;
  nagaroteCents: number;
  laPazCentroCents: number;
  discountsCents: number;
  posVouchersCents: number;
  incidentsCents: number;
  cashExpectedCents: number;
  differenceCents: number;
};

export const DEFAULT_PUMPS: Pump[] = [
  { id: 1, fuel: "Diésel", priceCentsPerLiter: 4375, initialReading: 0, finalReading: 0 },
  { id: 2, fuel: "Diésel", priceCentsPerLiter: 4375, initialReading: 0, finalReading: 0 },
  { id: 3, fuel: "Gasolina", priceCentsPerLiter: 4833, initialReading: 0, finalReading: 0 },
  { id: 4, fuel: "Gasolina", priceCentsPerLiter: 4833, initialReading: 0, finalReading: 0 },
];

export function moneyToCents(value: string | number): number {
  const parsed = typeof value === "number" ? value : Number(value.replace(",", "."));
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

export function litersSold(pump: Pump): number {
  if (pump.finalReading < pump.initialReading) {
    throw new RangeError(`La lectura final de la bomba ${pump.id} no puede ser menor que la inicial.`);
  }
  return Math.round((pump.finalReading - pump.initialReading) * 1000) / 1000;
}

export function pumpSalesCents(pump: Pump): number {
  const milliLiters = Math.round(litersSold(pump) * 1000);
  return Math.round((milliLiters * pump.priceCentsPerLiter) / 1000);
}

export function discountCents(discount: Discount): number {
  const percent = discount.payment === "Tarjeta" ? 1 : 2;
  return Math.round((discount.grossCents * percent) / 100);
}

export function receiptTotal(receipts: Receipt[]): number {
  return receipts.reduce((sum, receipt) => sum + receipt.amountCents, 0);
}

export function totalsForTurn(turn: Turn): TurnTotals {
  const pumpSales = turn.pumps.reduce((sum, pump) => sum + pumpSalesCents(pump), 0);
  const discounts = turn.discounts.reduce((sum, discount) => sum + discountCents(discount), 0);
  const expected =
    pumpSales -
    receiptTotal(turn.regularCredits) -
    receiptTotal(turn.nagarote) -
    receiptTotal(turn.laPazCentro) -
    discounts -
    receiptTotal(turn.posVouchers) -
    receiptTotal(turn.incidents);

  return {
    pumpSalesCents: pumpSales,
    regularCreditsCents: receiptTotal(turn.regularCredits),
    nagaroteCents: receiptTotal(turn.nagarote),
    laPazCentroCents: receiptTotal(turn.laPazCentro),
    discountsCents: discounts,
    posVouchersCents: receiptTotal(turn.posVouchers),
    incidentsCents: receiptTotal(turn.incidents),
    cashExpectedCents: expected,
    differenceCents: turn.cashCountedCents - expected,
  };
}

export function formatCordobas(cents: number): string {
  const amount = (cents / 100).toLocaleString("es-NI", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `C$${amount}`;
}

export function createEmptyTurn(
  previousReadings: Partial<Record<PumpId, number>> = {},
  previousPrices: Partial<Record<PumpId, number>> = {},
): Turn {
  return {
    id: crypto.randomUUID(),
    startedAt: new Date().toISOString(),
    pumps: DEFAULT_PUMPS.map((pump) => ({
      ...pump,
      priceCentsPerLiter: previousPrices[pump.id] ?? pump.priceCentsPerLiter,
      initialReading: previousReadings[pump.id] ?? 0,
      finalReading: previousReadings[pump.id] ?? 0,
    })),
    regularCredits: [],
    nagarote: [],
    laPazCentro: [],
    discounts: [],
    posVouchers: [],
    incidents: [],
    cashCountedCents: 0,
  };
}
