import { describe, expect, it } from "vitest";
import { createEmptyTurn, moneyToCents, totalsForTurn, type Turn } from "./domain";

describe("arqueo del turno", () => {
  it("calcula la venta y el efectivo esperado del caso obligatorio en centavos", () => {
    const turn: Turn = {
      ...createEmptyTurn(),
      pumps: createEmptyTurn().pumps.map((pump) => {
        if (pump.id === 1) return { ...pump, initialReading: 1000, finalReading: 1100 };
        if (pump.id === 3) return { ...pump, initialReading: 500, finalReading: 600 };
        return pump;
      }),
      regularCredits: [{ id: "c1", number: "1", detail: "Crédito", amountCents: moneyToCents(1000) }],
      nagarote: [
        { id: "n1", number: "1", detail: "Factura 1", amountCents: moneyToCents(500) },
        { id: "n2", number: "2", detail: "Factura 2", amountCents: moneyToCents(300) },
      ],
      laPazCentro: [{ id: "p1", number: "1", detail: "Contado administración", amountCents: moneyToCents(400) }],
      discounts: [
        { id: "d1", number: "1", grossCents: moneyToCents(1000), payment: "Tarjeta" },
        { id: "d2", number: "2", grossCents: moneyToCents(500), payment: "Efectivo" },
      ],
      posVouchers: [{ id: "v1", number: "1", detail: "Tarjeta neta", amountCents: moneyToCents(990) }],
      incidents: [{ id: "i1", number: "1", detail: "Gastos finca", requestedBy: "Gerente", amountCents: moneyToCents(600) }],
    };

    const totals = totalsForTurn(turn);
    expect(totals.pumpSalesCents).toBe(920800);
    expect(totals.cashExpectedCents).toBe(539800);
    expect(totals.discountsCents).toBe(2000);
  });

  it("rechaza lecturas finales menores que las iniciales", () => {
    const turn = createEmptyTurn();
    const pump = { ...turn.pumps[0], initialReading: 10, finalReading: 9 };
    expect(() => totalsForTurn({ ...turn, pumps: [pump] })).toThrow(/no puede ser menor/);
  });

  it("usa las lecturas finales y precios del turno anterior como inicio del nuevo", () => {
    const next = createEmptyTurn({ 1: 1100, 3: 600 }, { 1: 4500, 3: 4900 });
    expect(next.pumps.find((pump) => pump.id === 1)).toMatchObject({
      initialReading: 1100,
      finalReading: 1100,
      priceCentsPerLiter: 4500,
    });
    expect(next.pumps.find((pump) => pump.id === 3)).toMatchObject({
      initialReading: 600,
      finalReading: 600,
      priceCentsPerLiter: 4900,
    });
  });
});
