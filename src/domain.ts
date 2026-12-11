export type PumpId = 1 | 2 | 3 | 4;
export const CASH_DENOMINATIONS_CENTS = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 100] as const;
export type CashDenomination = (typeof CASH_DENOMINATIONS_CENTS)[number];
export type CashCounts = Partial<Record<CashDenomination, number>>;
export type RecordSection = "regularCredits" | "nagarote" | "laPazCentro" | "discounts";

export type Pump = {
  id: PumpId;
  fuel: "Diésel" | "Gasolina";
  priceCentsPerLiter: number;
  initialReading: number;
  finalReading: number | null;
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

export type Incident = {
  id: string;
  number: string;
  detail: string;
  amountCents: number;
  requestedBy: string;
};

export type Advance = {
  id: string;
  amountCents: number;
};

export type Turn = {
  id: string;
  startedAt: string;
  closedAt?: string;
  initialInvoiceNumber: string;
  finalInvoiceNumber: string;
  pumps: Pump[];
  regularCredits: Receipt[];
  nagarote: Receipt[];
  laPazCentro: Receipt[];
  discounts: Discount[];
  posVouchers: Receipt[];
  incidents: Incident[];
  advances: Advance[];
  cashCounts: CashCounts;
  coinsRemainderCents: number;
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
  advancesCents: number;
  cashExpectedCents: number;
  cashCountedCents: number;
  differenceCents: number;
};

export const DEFAULT_PUMPS: Pump[] = [
  { id: 1, fuel: "Diésel", priceCentsPerLiter: 4375, initialReading: 0, finalReading: null },
  { id: 2, fuel: "Diésel", priceCentsPerLiter: 4375, initialReading: 0, finalReading: null },
  { id: 3, fuel: "Gasolina", priceCentsPerLiter: 4833, initialReading: 0, finalReading: null },
  { id: 4, fuel: "Gasolina", priceCentsPerLiter: 4833, initialReading: 0, finalReading: null },
];

export function moneyToCents(value: string | number): number {
  const parsed = typeof value === "number" ? value : Number(value.replace(",", "."));
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

export function litersSold(pump: Pump): number | null {
  if (pump.finalReading === null || pump.finalReading < pump.initialReading) return null;
  return Math.round((pump.finalReading - pump.initialReading) * 1000) / 1000;
}

export function pumpSalesCents(pump: Pump): number {
  const liters = litersSold(pump);
  if (liters === null) return 0;
  const milliLiters = Math.round(liters * 1000);
  return Math.round((milliLiters * pump.priceCentsPerLiter) / 1000);
}

export function discountCents(discount: Discount): number {
  const percent = discount.payment === "Tarjeta" ? 1 : 2;
  return Math.round((discount.grossCents * percent) / 100);
}

export function receiptTotal(receipts: Array<{ amountCents: number }>): number {
  return receipts.reduce((sum, receipt) => sum + receipt.amountCents, 0);
}

export function cashCountedCents(turn: Pick<Turn, "cashCounts" | "coinsRemainderCents" | "cashCountedCents">): number {
  const hasNewCount = Object.keys(turn.cashCounts ?? {}).length > 0 || (turn.coinsRemainderCents ?? 0) > 0;
  if (!hasNewCount && turn.cashCountedCents > 0) return turn.cashCountedCents;
  const denominations = CASH_DENOMINATIONS_CENTS.reduce(
    (sum, denomination) => sum + denomination * (turn.cashCounts?.[denomination] ?? 0),
    0,
  );
  return denominations + (turn.coinsRemainderCents ?? 0);
}

export function totalsForTurn(turn: Turn): TurnTotals {
  const pumpSales = turn.pumps.reduce((sum, pump) => sum + pumpSalesCents(pump), 0);
  const discounts = turn.discounts.reduce((sum, discount) => sum + discountCents(discount), 0);
  const advances = receiptTotal(turn.advances ?? []);
  const expected =
    pumpSales -
    receiptTotal(turn.regularCredits) -
    receiptTotal(turn.nagarote) -
    receiptTotal(turn.laPazCentro) -
    discounts -
    receiptTotal(turn.posVouchers) -
    receiptTotal(turn.incidents) -
    advances;
  const counted = cashCountedCents(turn);

  return {
    pumpSalesCents: pumpSales,
    regularCreditsCents: receiptTotal(turn.regularCredits),
    nagaroteCents: receiptTotal(turn.nagarote),
    laPazCentroCents: receiptTotal(turn.laPazCentro),
    discountsCents: discounts,
    posVouchersCents: receiptTotal(turn.posVouchers),
    incidentsCents: receiptTotal(turn.incidents),
    advancesCents: advances,
    cashExpectedCents: expected,
    cashCountedCents: counted,
    differenceCents: counted - expected,
  };
}

export function parseInvoiceNumber(value: string): number | null {
  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function invoiceRecords(turn: Turn): Array<{ id: string; number: string; section: RecordSection }> {
  return [
    ...turn.regularCredits.map((record) => ({ id: record.id, number: record.number, section: "regularCredits" as const })),
    ...turn.nagarote.map((record) => ({ id: record.id, number: record.number, section: "nagarote" as const })),
    ...turn.laPazCentro.map((record) => ({ id: record.id, number: record.number, section: "laPazCentro" as const })),
    ...turn.discounts.map((record) => ({ id: record.id, number: record.number, section: "discounts" as const })),
  ];
}

export function validateInvoiceNumber(
  turn: Turn,
  number: string,
  _section: RecordSection,
  editingId?: string,
): string | null {
  const parsed = parseInvoiceNumber(number);
  if (parsed === null) return "Ingresa un número de factura válido.";
  const initial = parseInvoiceNumber(turn.initialInvoiceNumber);
  if (initial === null) return "Primero define la factura inicial del turno.";
  if (parsed < initial) return `La factura no puede ser menor que la inicial (${initial}).`;
  const final = parseInvoiceNumber(turn.finalInvoiceNumber);
  if (final !== null && parsed > final) return `La factura no puede ser mayor que la final (${final}).`;
  const duplicate = invoiceRecords(turn).some((record) =>
    record.id !== editingId && parseInvoiceNumber(record.number) === parsed,
  );
  if (duplicate) return "Ese número de factura ya está registrado en este turno.";
  return null;
}

export function validateInitialInvoiceNumber(turn: Turn, number: string): string | null {
  const initial = parseInvoiceNumber(number);
  if (initial === null) return "Ingresa un número de factura inicial válido.";
  const existing = invoiceRecords(turn);
  const used = new Set<number>();
  for (const record of existing) {
    const parsed = parseInvoiceNumber(record.number);
    if (parsed === null && !record.number.trim()) continue;
    if (parsed === null) return `La factura "${record.number}" de un registro existente no es válida. Corrígela primero.`;
    if (parsed < initial) return `La factura ${parsed} ya registrada es menor que la inicial propuesta.`;
    if (used.has(parsed)) return `La factura ${parsed} está repetida en los registros existentes.`;
    used.add(parsed);
  }
  const final = parseInvoiceNumber(turn.finalInvoiceNumber);
  if (final !== null && final < initial) return "La factura inicial no puede ser mayor que la final.";
  if (final !== null && existing.some((record) => {
    const parsed = parseInvoiceNumber(record.number);
    return parsed !== null && parsed > final;
  })) return "Hay facturas registradas mayores que la factura final.";
  return null;
}

export function validateFinalInvoiceNumber(turn: Turn, number: string): string | null {
  const final = parseInvoiceNumber(number);
  const initial = parseInvoiceNumber(turn.initialInvoiceNumber);
  if (final === null) return "Ingresa un número de factura final válido.";
  if (initial === null) return "Primero define la factura inicial del turno.";
  if (final < initial) return "La factura final no puede ser menor que la inicial.";
  const used = new Set<number>();
  for (const record of invoiceRecords(turn)) {
    const invoice = parseInvoiceNumber(record.number);
    if (invoice === null || invoice > final) {
      return `La factura ${record.number || "(sin número)"} de un registro supera la factura final propuesta.`;
    }
    if (used.has(invoice)) return `La factura ${invoice} está repetida en los registros existentes.`;
    used.add(invoice);
  }
  return null;
}

export function validatePumpReadings(turn: Turn): string | null {
  const incomplete = turn.pumps.find((pump) => pump.finalReading === null);
  if (incomplete) return `Falta la lectura final de la bomba ${incomplete.id}.`;
  const invalid = turn.pumps.find((pump) => (pump.finalReading ?? 0) < pump.initialReading);
  if (invalid) return `La lectura final de la bomba ${invalid.id} no puede ser menor que la inicial.`;
  return null;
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
  initialInvoiceNumber = "",
): Turn {
  return {
    id: crypto.randomUUID(),
    startedAt: new Date().toISOString(),
    initialInvoiceNumber,
    finalInvoiceNumber: "",
    pumps: DEFAULT_PUMPS.map((pump) => ({
      ...pump,
      priceCentsPerLiter: previousPrices[pump.id] ?? pump.priceCentsPerLiter,
      initialReading: previousReadings[pump.id] ?? 0,
      finalReading: null,
    })),
    regularCredits: [],
    nagarote: [],
    laPazCentro: [],
    discounts: [],
    posVouchers: [],
    incidents: [],
    advances: [],
    cashCounts: {},
    coinsRemainderCents: 0,
    cashCountedCents: 0,
  };
}

export function normalizeTurn(turn: Turn): Turn {
  const oldCashCount = turn.cashCountedCents ?? 0;
  const hasCashBreakdown = turn.cashCounts !== undefined || turn.coinsRemainderCents !== undefined;
  const cashCounts = turn.cashCounts ?? {};
  let legacyRemainder = Math.max(0, oldCashCount);
  if (!hasCashBreakdown) {
    for (const denomination of CASH_DENOMINATIONS_CENTS) {
      const count = Math.floor(legacyRemainder / denomination);
      if (count > 0) cashCounts[denomination] = count;
      legacyRemainder -= count * denomination;
    }
  }
  return {
    ...turn,
    initialInvoiceNumber: turn.initialInvoiceNumber ?? "",
    finalInvoiceNumber: turn.finalInvoiceNumber ?? "",
    pumps: (turn.pumps ?? DEFAULT_PUMPS).map((pump) => ({
      ...pump,
      finalReading: pump.finalReading === undefined ? pump.initialReading : pump.finalReading,
    })),
    regularCredits: turn.regularCredits ?? [],
    nagarote: turn.nagarote ?? [],
    laPazCentro: turn.laPazCentro ?? [],
    discounts: (turn.discounts ?? []).map((discount) => ({ ...discount, number: discount.number ?? "" })),
    posVouchers: turn.posVouchers ?? [],
    incidents: (turn.incidents ?? []).map((incident) => ({ ...incident, number: incident.number ?? "" })),
    advances: turn.advances ?? [],
    cashCounts,
    coinsRemainderCents: turn.coinsRemainderCents ?? (hasCashBreakdown ? 0 : legacyRemainder),
    cashCountedCents: 0,
  };
}
