import { describe, expect, it } from "vitest";
import {
  cashCountedCents,
  createEmptyTurn,
  moneyToCents,
  normalizeTurn,
  totalsForTurn,
  validateFinalInvoiceNumber,
  validateInvoiceNumber,
  validateInitialInvoiceNumber,
  type Turn,
} from "./domain";
import { createTurnReportPdf } from "./report";

describe("arqueo del turno", () => {
  it("calcula la venta, anticipos y denominaciones del caso obligatorio", () => {
    const empty = createEmptyTurn({}, {}, "100");
    const turn: Turn = {
      ...empty,
      pumps: empty.pumps.map((pump) => {
        if (pump.id === 1) return { ...pump, initialReading: 1000, finalReading: 1100 };
        if (pump.id === 3) return { ...pump, initialReading: 500, finalReading: 600 };
        return { ...pump, finalReading: pump.initialReading };
      }),
      regularCredits: [{ id: "c1", number: "100", detail: "Crédito", amountCents: moneyToCents(1000) }],
      nagarote: [
        { id: "n1", number: "101", detail: "", amountCents: moneyToCents(500) },
        { id: "n2", number: "102", detail: "", amountCents: moneyToCents(300) },
      ],
      laPazCentro: [{ id: "p1", number: "103", detail: "", amountCents: moneyToCents(400) }],
      discounts: [
        { id: "d1", number: "104", grossCents: moneyToCents(1000), payment: "Tarjeta" },
        { id: "d2", number: "105", grossCents: moneyToCents(500), payment: "Efectivo" },
      ],
      posVouchers: [{ id: "v1", number: "", detail: "", amountCents: moneyToCents(990) }],
      incidents: [{ id: "i1", number: "", detail: "Gastos finca", requestedBy: "Gerente", amountCents: moneyToCents(600) }],
      advances: [
        { id: "a1", amountCents: moneyToCents(2000) },
        { id: "a2", amountCents: moneyToCents(1000) },
      ],
      cashCounts: { 100000: 2, 20000: 1, 10000: 1, 5000: 1, 2000: 2, 500: 1, 100: 3 },
    };

    const totals = totalsForTurn(turn);
    expect(totals.pumpSalesCents).toBe(920800);
    expect(totals.cashExpectedCents).toBe(239800);
    expect(totals.cashCountedCents).toBe(239800);
    expect(totals.differenceCents).toBe(0);
    expect(cashCountedCents(turn)).toBe(239800);
  });

  it("deja la lectura final pendiente hasta que se registre", () => {
    const turn = createEmptyTurn();
    expect(turn.pumps.every((pump) => pump.finalReading === null)).toBe(true);
    expect(totalsForTurn(turn).pumpSalesCents).toBe(0);
  });

  it("rechaza lecturas finales menores que las iniciales", () => {
    const turn = createEmptyTurn();
    const pump = { ...turn.pumps[0], initialReading: 10, finalReading: 9 };
    expect(totalsForTurn({ ...turn, pumps: [pump] }).pumpSalesCents).toBe(0);
  });

  it("usa las lecturas finales y precios del turno anterior como inicio del nuevo", () => {
    const next = createEmptyTurn({ 1: 1100, 3: 600 }, { 1: 4500, 3: 4900 }, "200");
    expect(next.pumps.find((pump) => pump.id === 1)).toMatchObject({
      initialReading: 1100,
      finalReading: null,
      priceCentsPerLiter: 4500,
    });
    expect(next.pumps.find((pump) => pump.id === 3)).toMatchObject({
      initialReading: 600,
      finalReading: null,
      priceCentsPerLiter: 4900,
    });
  });

  it("rechaza facturas menores, mayores y repetidas, incluyendo al editar", () => {
    const turn: Turn = {
      ...createEmptyTurn({}, {}, "100"),
      finalInvoiceNumber: "110",
      regularCredits: [{ id: "c1", number: "102", detail: "Cliente", amountCents: 500 }],
      nagarote: [{ id: "n1", number: "105", detail: "", amountCents: 500 }],
    };

    expect(validateInvoiceNumber(turn, "99", "laPazCentro")).toMatch(/menor/);
    expect(validateInvoiceNumber(turn, "111", "laPazCentro")).toMatch(/mayor/);
    expect(validateInvoiceNumber(turn, "102", "laPazCentro")).toMatch(/registrado/);
    expect(validateInvoiceNumber(turn, "102", "regularCredits", "c1")).toBeNull();
    expect(validateInvoiceNumber(turn, "106", "laPazCentro")).toBeNull();
  });

  it("valida la factura final contra los registros existentes y la inicial", () => {
    const turn: Turn = {
      ...createEmptyTurn({}, {}, "100"),
      regularCredits: [{ id: "c1", number: "108", detail: "Cliente", amountCents: 100 }],
    };
    expect(validateFinalInvoiceNumber(turn, "99")).toMatch(/menor/);
    expect(validateFinalInvoiceNumber(turn, "107")).toMatch(/supera/);
    expect(validateFinalInvoiceNumber(turn, "108")).toBeNull();
    expect(validateFinalInvoiceNumber({
      ...turn,
      nagarote: [{ id: "n1", number: "108", detail: "", amountCents: 100 }],
    }, "108")).toMatch(/repetida/);
  });

  it("valida la inicial contra facturas ya guardadas", () => {
    const turn: Turn = {
      ...createEmptyTurn(),
      regularCredits: [{ id: "c1", number: "101", detail: "Cliente", amountCents: 100 }],
    };
    expect(validateInitialInvoiceNumber(turn, "102")).toMatch(/menor/);
    expect(validateInitialInvoiceNumber(turn, "100")).toBeNull();
  });

  it("permite recuperar turnos antiguos con facturas sin número para corregirlas", () => {
    const turn: Turn = {
      ...createEmptyTurn(),
      discounts: [{ id: "d1", number: "", grossCents: 50000, payment: "Tarjeta" }],
    };
    expect(validateInitialInvoiceNumber(turn, "100")).toBeNull();
    expect(validateFinalInvoiceNumber({ ...turn, initialInvoiceNumber: "100" }, "120")).toMatch(/sin número/);
  });

  it("migra turnos antiguos sin descartar datos ni efectivo contado", () => {
    const legacy = {
      ...createEmptyTurn(),
      initialInvoiceNumber: undefined,
      finalInvoiceNumber: undefined,
      advances: undefined,
      cashCounts: undefined,
      coinsRemainderCents: undefined,
      cashCountedCents: 432100,
      regularCredits: [{ id: "c1", number: "12", detail: "Guardado", amountCents: 500 }],
      pumps: [{ ...createEmptyTurn().pumps[0], finalReading: 5 }],
    } as unknown as Turn;

    const migrated = normalizeTurn(legacy);
    expect(migrated.initialInvoiceNumber).toBe("");
    expect(migrated.regularCredits[0].detail).toBe("Guardado");
    expect(migrated.pumps[0].finalReading).toBe(5);
    expect(migrated.coinsRemainderCents).toBe(0);
    expect(migrated.cashCounts[100000]).toBe(4);
    expect(migrated.cashCounts[100]).toBe(1);
    expect(totalsForTurn(migrated).cashCountedCents).toBe(432100);
  });

  it("genera un PDF local con el detalle del turno", async () => {
    const turn = createEmptyTurn({}, {}, "100");
    turn.regularCredits = Array.from({ length: 100 }, (_, index) => ({
      id: `c${index}`,
      number: String(index + 100),
      detail: `Cliente ${index}`,
      amountCents: 50000,
    }));
    const report = createTurnReportPdf(turn);
    const signature = new TextDecoder().decode(await report.slice(0, 5).arrayBuffer());
    const pdfSource = await report.text();
    expect(report.type).toBe("application/pdf");
    expect(report.name).toMatch(/^arqueo-/);
    expect(signature).toBe("%PDF-");
    expect(pdfSource.match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(1);
  });
});
