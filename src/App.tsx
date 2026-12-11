import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Archive,
  ArrowDownToLine,
  Banknote,
  Check,
  CreditCard,
  Download,
  Fuel,
  History,
  Moon,
  Plus,
  ReceiptText,
  Sun,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  CASH_DENOMINATIONS_CENTS,
  cashCountedCents,
  createEmptyTurn,
  discountCents,
  formatCordobas,
  litersSold,
  moneyToCents,
  normalizeTurn,
  parseInvoiceNumber,
  pumpSalesCents,
  totalsForTurn,
  validateFinalInvoiceNumber,
  validateInitialInvoiceNumber,
  validateInvoiceNumber,
  validatePumpReadings,
  type Advance,
  type CashCounts,
  type Discount,
  type Incident,
  type Pump,
  type PumpId,
  type Receipt,
  type RecordSection,
  type Turn,
} from "./domain";
import { useLocalStorage } from "./useLocalStorage";

type Tab = "bombas" | "registros" | "cuadre" | "historial";
type RecordKey = "regularCredits" | "nagarote" | "laPazCentro" | "posVouchers" | "incidents";
type ReceiptRecord = Receipt | Incident;

const recordSections: {
  key: RecordKey;
  title: string;
  caption: string;
  invoice?: RecordSection;
  incident?: boolean;
  detailRequired?: boolean;
  amountOnly?: boolean;
}[] = [
  { key: "regularCredits", title: "Créditos regulares", caption: "Facturas fiadas", invoice: "regularCredits", detailRequired: true },
  { key: "nagarote", title: "Alcaldía de Nagarote", caption: "Crédito · facturas del día", invoice: "nagarote" },
  { key: "laPazCentro", title: "Alcaldía de La Paz Centro", caption: "Contado pagado por administración", invoice: "laPazCentro" },
  { key: "posVouchers", title: "Vouchers POS", caption: "Cobros con tarjeta · monto neto", amountOnly: true },
  { key: "incidents", title: "Imprevistos", caption: "Efectivo entregado por orden", incident: true, detailRequired: true },
];

const tabs: { id: Tab; label: string; icon: typeof Fuel }[] = [
  { id: "bombas", label: "Bombas", icon: Fuel },
  { id: "registros", label: "Registros", icon: ReceiptText },
  { id: "cuadre", label: "Cuadre", icon: Wallet },
  { id: "historial", label: "Historial", icon: History },
];

function needsMigration(turn: Turn): boolean {
  const raw = turn as Turn & Record<string, unknown>;
  return (
    raw.initialInvoiceNumber === undefined ||
    raw.finalInvoiceNumber === undefined ||
    raw.advances === undefined ||
    raw.cashCounts === undefined ||
    raw.coinsRemainderCents === undefined ||
    turn.pumps.some((pump) => pump.finalReading === undefined) ||
    turn.discounts.some((discount) => discount.number === undefined)
  );
}

function nextInvoiceSuggestion(turns: Turn[]): string {
  const lastClosed = [...turns].reverse().find((turn) => turn.closedAt && parseInvoiceNumber(turn.finalInvoiceNumber) !== null);
  const finalNumber = lastClosed ? parseInvoiceNumber(lastClosed.finalInvoiceNumber) : null;
  return finalNumber !== null && finalNumber < Number.MAX_SAFE_INTEGER ? String(finalNumber + 1) : "";
}

function App() {
  const [storedTurns, setStoredTurns] = useLocalStorage<Turn[]>("arqueo-turnos-v1", () => [createEmptyTurn()]);
  const turns = useMemo(() => storedTurns.map(normalizeTurn), [storedTurns]);
  const [darkMode, setDarkMode] = useLocalStorage<boolean>("arqueo-modo-oscuro", false);
  const [tab, setTab] = useState<Tab>("bombas");
  const [message, setMessage] = useState("");
  const [initialInvoiceDraft, setInitialInvoiceDraft] = useState(() => nextInvoiceSuggestion(turns));
  const [finalInvoiceDraft, setFinalInvoiceDraft] = useState("");
  const [invoiceError, setInvoiceError] = useState("");
  const [showCloseDialog, setShowCloseDialog] = useState(false);
  const activeTurn = turns.find((turn) => !turn.closedAt);
  const totals = useMemo(() => (activeTurn ? totalsForTurn(activeTurn) : null), [activeTurn]);

  useEffect(() => {
    if (storedTurns.some(needsMigration)) {
      setStoredTurns((current) => current.map(normalizeTurn));
    }
  }, [setStoredTurns, storedTurns]);

  useEffect(() => {
    setInitialInvoiceDraft(nextInvoiceSuggestion(turns));
  }, [activeTurn?.id]);

  const updateTurns = (updater: (current: Turn[]) => Turn[]) => {
    setStoredTurns((current) => updater(current.map(normalizeTurn)));
  };

  const updateActive = (updater: (turn: Turn) => Turn) => {
    if (!activeTurn) return;
    updateTurns((current) => current.map((turn) => (turn.id === activeTurn.id ? updater(turn) : turn)));
  };

  const updatePump = (id: PumpId, updater: (pump: Pump) => Pump) => {
    updateActive((turn) => ({
      ...turn,
      pumps: turn.pumps.map((pump) => (pump.id === id ? updater(pump) : pump)),
    }));
  };

  const saveRecords = (key: RecordKey, records: ReceiptRecord[]) => {
    updateActive((turn) => ({ ...turn, [key]: records }));
  };

  const acceptInitialInvoice = (event: FormEvent) => {
    event.preventDefault();
    if (!activeTurn) {
      const newTurn = createEmptyTurn({}, {}, initialInvoiceDraft.trim());
      const error = validateInitialInvoiceNumber(newTurn, initialInvoiceDraft);
      if (error) { setInvoiceError(error); return; }
      updateTurns((current) => [...current, newTurn]);
      setInvoiceError("");
      return;
    }
    const error = validateInitialInvoiceNumber(activeTurn, initialInvoiceDraft);
    if (error) { setInvoiceError(error); return; }
    updateActive((turn) => ({ ...turn, initialInvoiceNumber: initialInvoiceDraft.trim() }));
    setInvoiceError("");
  };

  const closeTurn = (event: FormEvent) => {
    event.preventDefault();
    if (!activeTurn) return;
    const readingError = validatePumpReadings(activeTurn);
    const finalError = validateFinalInvoiceNumber(activeTurn, finalInvoiceDraft);
    if (readingError || finalError) {
      setInvoiceError(readingError ?? finalError ?? "No se puede cerrar el turno.");
      return;
    }
    if (!window.confirm("¿Confirmas cerrar este turno? Las lecturas finales iniciarán el siguiente turno.")) return;
    const finalNumber = parseInvoiceNumber(finalInvoiceDraft);
    if (finalNumber === null || finalNumber >= Number.MAX_SAFE_INTEGER) {
      setInvoiceError("No se puede sugerir la siguiente factura después de este número.");
      return;
    }
    const closed: Turn = { ...activeTurn, finalInvoiceNumber: String(finalNumber), closedAt: new Date().toISOString() };
    const readings: Partial<Record<PumpId, number>> = {
      1: closed.pumps.find((pump) => pump.id === 1)!.finalReading!,
      2: closed.pumps.find((pump) => pump.id === 2)!.finalReading!,
      3: closed.pumps.find((pump) => pump.id === 3)!.finalReading!,
      4: closed.pumps.find((pump) => pump.id === 4)!.finalReading!,
    };
    const prices: Partial<Record<PumpId, number>> = {
      1: closed.pumps.find((pump) => pump.id === 1)!.priceCentsPerLiter,
      2: closed.pumps.find((pump) => pump.id === 2)!.priceCentsPerLiter,
      3: closed.pumps.find((pump) => pump.id === 3)!.priceCentsPerLiter,
      4: closed.pumps.find((pump) => pump.id === 4)!.priceCentsPerLiter,
    };
    updateTurns((current) => [
      ...current.map((turn) => (turn.id === closed.id ? closed : turn)),
      createEmptyTurn(readings, prices, String(finalNumber + 1)),
    ]);
    setShowCloseDialog(false);
    setInvoiceError("");
    setTab("bombas");
  };

  const generateReport = async (turn: Turn) => {
    try {
      const { createTurnReportPdf } = await import("./report");
      const file = createTurnReportPdf(turn);
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ title: "Reporte de arqueo", files: [file] });
        return;
      }
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("Reporte PDF descargado.");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      console.error("No se pudo generar o compartir el reporte PDF.", error);
      setMessage("No se pudo generar el PDF. Intenta de nuevo.");
    }
  };

  const isMissingInitial = Boolean(activeTurn && parseInvoiceNumber(activeTurn.initialInvoiceNumber) === null);

  return (
    <div className={darkMode ? "dark" : ""}>
      <div className="app-shell min-h-screen bg-stone-50 text-ink dark:bg-slate-950 dark:text-slate-100">
        <header className="fixed inset-x-0 top-0 z-30 border-b border-black/5 bg-white/95 backdrop-blur dark:border-white/10 dark:bg-slate-900/95">
          <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.17em] text-leaf dark:text-lime">Arqueo de turno</p>
              <h1 className="truncate text-lg font-extrabold leading-tight">{activeTurn ? "Estación · Nicaragua" : "Turno cerrado"}</h1>
            </div>
            <button className="icon-button" onClick={() => setDarkMode(!darkMode)} aria-label={darkMode ? "Activar modo claro" : "Activar modo oscuro"}>
              {darkMode ? <Sun size={21} /> : <Moon size={21} />}
            </button>
          </div>
          {activeTurn && totals && (
            <div className="mx-auto flex max-w-xl items-center justify-between bg-ink px-4 py-3 text-white dark:bg-lime dark:text-ink">
              <div><p className="text-xs font-semibold uppercase tracking-wider opacity-75">Efectivo esperado</p><p className="text-2xl font-black tabular-nums">{formatCordobas(totals.cashExpectedCents)}</p></div>
              <div className="rounded-full bg-white/10 p-3 dark:bg-ink/10"><Banknote size={23} /></div>
            </div>
          )}
        </header>

        <main className="mx-auto max-w-xl px-4 pb-28 pt-36">
          {message && (
            <div className="mb-4 flex items-center justify-between rounded-2xl bg-leaf p-3 text-sm font-semibold text-white" role="status">
              {message}<button onClick={() => setMessage("")} aria-label="Cerrar aviso"><X size={18} /></button>
            </div>
          )}

          {!activeTurn ? (
            <form className="panel space-y-3" onSubmit={acceptInitialInvoice}>
              <p className="font-bold">Inicia el turno con el número de la primera factura.</p>
              <TextField label="Factura inicial" value={initialInvoiceDraft} onChange={setInitialInvoiceDraft} required />
              {invoiceError && <p className="text-sm font-semibold text-red-600" role="alert">{invoiceError}</p>}
              <button className="primary-button w-full" type="submit">Iniciar turno</button>
            </form>
          ) : (
            <>
              {tab === "bombas" && (
                <section className="space-y-4">
                  <div className="page-heading"><div><p className="eyebrow">Lecturas de medidor</p><h2>Bombas</h2></div><span className="pill">Litros × precio</span></div>
                  {activeTurn.pumps.map((pump) => <PumpCard key={pump.id} pump={pump} onChange={(updated) => updatePump(pump.id, () => updated)} />)}
                  <div className="panel flex items-center justify-between"><span className="font-bold">Venta total de bombas</span><strong className="text-xl tabular-nums">{formatCordobas(totals!.pumpSalesCents)}</strong></div>
                  <button className="primary-button w-full" onClick={() => setTab("registros")}>Continuar a registros <ArrowDownToLine size={18} /></button>
                </section>
              )}
              {tab === "registros" && (
                <RecordsView
                  turn={activeTurn}
                  onSaveRecords={saveRecords}
                  onSaveDiscounts={(discounts) => updateActive((turn) => ({ ...turn, discounts }))}
                  onSaveAdvances={(advances) => updateActive((turn) => ({ ...turn, advances }))}
                />
              )}
              {tab === "cuadre" && (
                <Reconciliation
                  turn={activeTurn}
                  totals={totals!}
                  onCountChange={(cashCounts, coinsRemainderCents) => updateActive((turn) => ({ ...turn, cashCounts, coinsRemainderCents, cashCountedCents: 0 }))}
                  onClose={() => {
                    const readingError = validatePumpReadings(activeTurn);
                    if (readingError) { setMessage(readingError); return; }
                    setFinalInvoiceDraft("");
                    setInvoiceError("");
                    setShowCloseDialog(true);
                  }}
                  onGenerateReport={() => void generateReport(activeTurn)}
                />
              )}
              {tab === "historial" && <HistoryView turns={turns.filter((turn) => turn.closedAt)} onGenerateReport={(turn) => void generateReport(turn)} />}
            </>
          )}
        </main>

        <nav className="bottom-nav" aria-label="Navegación principal">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${tab === id ? "nav-item-active" : ""}`} onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined}>
              <Icon size={21} strokeWidth={tab === id ? 2.5 : 2} /><span>{label}</span>
            </button>
          ))}
        </nav>

        {isMissingInitial && activeTurn && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="initial-invoice-title">
            <form className="panel w-full max-w-sm space-y-4" onSubmit={acceptInitialInvoice}>
              <div><p className="eyebrow">Dato obligatorio</p><h2 id="initial-invoice-title" className="text-xl font-black">Factura inicial del turno</h2><p className="mt-2 text-sm text-stone-500">Este turno ya estaba abierto. Ingresa el número inicial para continuar.</p></div>
              <TextField label="Número de factura inicial" value={initialInvoiceDraft} onChange={setInitialInvoiceDraft} required />
              {invoiceError && <p className="text-sm font-semibold text-red-600" role="alert">{invoiceError}</p>}
              <button className="primary-button w-full" type="submit">Guardar y continuar</button>
            </form>
          </div>
        )}

        {showCloseDialog && activeTurn && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="final-invoice-title">
            <form className="panel w-full max-w-sm space-y-4" onSubmit={closeTurn}>
              <div><p className="eyebrow">Cerrar turno</p><h2 id="final-invoice-title" className="text-xl font-black">Factura final</h2><p className="mt-2 text-sm text-stone-500">El rango de facturas quedará guardado en el historial.</p></div>
              <TextField label="Número de factura final" value={finalInvoiceDraft} onChange={setFinalInvoiceDraft} required />
              {invoiceError && <p className="text-sm font-semibold text-red-600" role="alert">{invoiceError}</p>}
              <div className="flex gap-2"><button className="primary-button flex-1" type="submit">Confirmar cierre</button><button className="secondary-button" type="button" onClick={() => setShowCloseDialog(false)}>Cancelar</button></div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

function PumpCard({ pump, onChange }: { pump: Pump; onChange: (pump: Pump) => void }) {
  const [showFinalError, setShowFinalError] = useState(false);
  const [priceInput, setPriceInput] = useState((pump.priceCentsPerLiter / 100).toFixed(2));
  const updateReading = (field: "initialReading" | "finalReading", value: string) => {
    if (value === "") {
      onChange({ ...pump, [field]: field === "finalReading" ? null : 0 });
      return;
    }
    const parsed = Number(value.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    onChange({ ...pump, [field]: parsed });
  };
  const updatePrice = (value: string) => {
    const cents = moneyToCents(value);
    if (value !== "" && cents < 0) return;
    setPriceInput(value);
    if (value !== "" && cents >= 0) onChange({ ...pump, priceCentsPerLiter: cents });
  };
  const liters = litersSold(pump);
  const invalidFinal = pump.finalReading !== null && pump.finalReading < pump.initialReading;

  return (
    <article className="panel">
      <div className="mb-4 flex items-start justify-between"><div><p className="eyebrow">{pump.fuel}</p><h3 className="text-xl font-extrabold">Bomba {pump.id}</h3></div><div className="rounded-2xl bg-lime/40 p-3 text-leaf dark:bg-lime/15 dark:text-lime"><Fuel size={22} /></div></div>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Lectura inicial" value={pump.initialReading} step="0.001" onChange={(value) => updateReading("initialReading", value)} />
        <NumberField label="Lectura final" value={pump.finalReading} step="0.001" onChange={(value) => updateReading("finalReading", value)} onBlur={() => setShowFinalError(true)} />
      </div>
      {showFinalError && invalidFinal && <p className="mt-2 text-sm font-semibold text-red-600" role="alert">La lectura final no puede ser menor que la inicial</p>}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <MoneyField label="Precio por litro" value={priceInput} onChange={updatePrice} />
        <div className="rounded-xl bg-stone-100 px-3 py-2 dark:bg-slate-800">
          <span className="field-label">Venta</span>
          {pump.finalReading === null ? <p className="pt-1 text-sm font-semibold text-amber-700 dark:text-amber-300">Lectura final pendiente</p> : invalidFinal ? <p className="pt-1 text-sm font-semibold text-red-600">Venta no disponible</p> : <p className="pt-1 text-lg font-extrabold tabular-nums">{formatCordobas(pumpSalesCents(pump))}</p>}
          {liters !== null && <p className="text-xs text-stone-500">{liters.toLocaleString("es-NI")} litros</p>}
        </div>
      </div>
    </article>
  );
}

function NumberField({ label, value, step, onChange, onBlur }: { label: string; value: number | null; step: string; onChange: (value: string) => void; onBlur?: () => void }) {
  return (
    <label className="field-wrap">
      <span className="field-label">{label}</span>
      <input className="field-input" type="number" inputMode="decimal" min="0" step={step} value={value ?? ""} onChange={(event) => onChange(event.target.value)} onBlur={onBlur} />
    </label>
  );
}

function MoneyField({ label, value, onChange, required = false }: { label: string; value: string; onChange: (value: string) => void; required?: boolean }) {
  return (
    <label className="field-wrap">
      <span className="field-label">{label}</span>
      <div className="flex min-h-12 overflow-hidden rounded-xl border border-stone-200 bg-stone-50 focus-within:border-leaf focus-within:ring-2 focus-within:ring-leaf/15 dark:border-slate-700 dark:bg-slate-800 dark:focus-within:border-lime">
        <span className="flex shrink-0 items-center border-r border-stone-200 px-3 font-semibold text-stone-500 dark:border-slate-700">C$</span>
        <input className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base font-semibold tabular-nums text-ink outline-none dark:text-white" type="number" inputMode="decimal" min="0" step="0.01" value={value} onChange={(event) => onChange(event.target.value)} required={required} aria-label={label} />
      </div>
    </label>
  );
}

function TextField({ label, value, onChange, required = false }: { label: string; value: string; onChange: (value: string) => void; required?: boolean }) {
  return (
    <label className="field-wrap">
      <span className="field-label">{label}</span>
      <input className="field-input" type="text" inputMode={label.toLowerCase().includes("factura") ? "numeric" : undefined} value={value} onChange={(event) => onChange(event.target.value)} required={required} />
    </label>
  );
}

function RecordsView({
  turn,
  onSaveRecords,
  onSaveDiscounts,
  onSaveAdvances,
}: {
  turn: Turn;
  onSaveRecords: (key: RecordKey, records: ReceiptRecord[]) => void;
  onSaveDiscounts: (discounts: Discount[]) => void;
  onSaveAdvances: (advances: Advance[]) => void;
}) {
  const [selected, setSelected] = useState<RecordKey | "discounts" | "advances">("regularCredits");
  const section = recordSections.find((item) => item.key === selected);
  return (
    <section className="space-y-4">
      <div className="page-heading"><div><p className="eyebrow">Facturas, cobros y salidas</p><h2>Registros</h2></div></div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {recordSections.map(({ key, title }) => <button key={key} className={`chip shrink-0 ${selected === key ? "chip-active" : ""}`} onClick={() => setSelected(key)}>{title.replace("Alcaldía de ", "")}</button>)}
        <button className={`chip shrink-0 ${selected === "discounts" ? "chip-active" : ""}`} onClick={() => setSelected("discounts")}>Descuentos</button>
        <button className={`chip shrink-0 ${selected === "advances" ? "chip-active" : ""}`} onClick={() => setSelected("advances")}>Anticipos</button>
      </div>
      {section && (
        <ReceiptEditor
          key={section.key}
          title={section.title}
          caption={section.caption}
          invoice={section.invoice}
          incident={Boolean(section.incident)}
          detailRequired={Boolean(section.detailRequired)}
          amountOnly={Boolean(section.amountOnly)}
          records={turn[section.key] as ReceiptRecord[]}
          turn={turn}
          onSave={(records) => onSaveRecords(section.key, records)}
        />
      )}
      {selected === "discounts" && <DiscountEditor turn={turn} discounts={turn.discounts} onSave={onSaveDiscounts} />}
      {selected === "advances" && <AdvanceEditor advances={turn.advances} onSave={onSaveAdvances} />}
    </section>
  );
}

function ReceiptEditor({
  title,
  caption,
  invoice,
  incident,
  detailRequired,
  amountOnly,
  records,
  turn,
  onSave,
}: {
  title: string;
  caption: string;
  invoice?: RecordSection;
  incident: boolean;
  detailRequired: boolean;
  amountOnly: boolean;
  records: ReceiptRecord[];
  turn: Turn;
  onSave: (records: ReceiptRecord[]) => void;
}) {
  const [number, setNumber] = useState("");
  const [detail, setDetail] = useState("");
  const [amount, setAmount] = useState("");
  const [requestedBy, setRequestedBy] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const total = records.reduce((sum, record) => sum + record.amountCents, 0);

  const reset = () => { setNumber(""); setDetail(""); setAmount(""); setRequestedBy(""); setEditingId(null); setError(""); };
  const save = (event: FormEvent) => {
    event.preventDefault();
    const cents = moneyToCents(amount);
    if (amount.trim() === "" || cents < 0 || (invoice && !number.trim()) || (detailRequired && !detail.trim()) || (incident && !requestedBy.trim())) {
      setError("Completa los campos requeridos con un monto válido.");
      return;
    }
    if (invoice) {
      const invoiceError = validateInvoiceNumber(turn, number, invoice, editingId ?? undefined);
      if (invoiceError) { setError(invoiceError); return; }
    }
    const record = {
      id: editingId ?? crypto.randomUUID(),
      number: invoice || incident ? number.trim() : "",
      detail: amountOnly ? "" : detail.trim(),
      amountCents: cents,
      ...(incident ? { requestedBy: requestedBy.trim() } : {}),
    } as ReceiptRecord;
    onSave(editingId ? records.map((item) => (item.id === editingId ? record : item)) : [...records, record]);
    reset();
  };
  const edit = (record: ReceiptRecord) => {
    setEditingId(record.id);
    setNumber(record.number ?? "");
    setDetail(record.detail ?? "");
    setAmount((record.amountCents / 100).toFixed(2));
    setRequestedBy("requestedBy" in record ? record.requestedBy : "");
    setError("");
    document.getElementById("record-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const remove = (id: string) => onSave(records.filter((item) => item.id !== id));

  return (
    <div className="space-y-4">
      <div className="panel">
        <div className="mb-3"><p className="eyebrow">{caption}</p><h3 className="text-lg font-extrabold">{title}</h3><p className="mt-1 text-sm text-stone-500 dark:text-slate-400">Total de la sección: <strong className="text-ink dark:text-white">{formatCordobas(total)}</strong></p></div>
        <div className="space-y-2">
          {records.length === 0 && <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-500 dark:bg-slate-800 dark:text-slate-400">Todavía no hay registros.</p>}
          {records.map((record) => (
            <div key={record.id} className="flex items-center gap-2 rounded-xl border border-stone-200 p-3 dark:border-slate-700">
              <div className="min-w-0 flex-1">
                {amountOnly ? <p className="text-sm text-stone-500">Monto del voucher POS</p> : <><p className="truncate font-bold">{record.detail || "Sin detalle"}</p><p className="text-xs text-stone-500 dark:text-slate-400">{record.number ? `Factura ${record.number}` : "Comprobante sin número"}{"requestedBy" in record ? ` · Solicitó: ${record.requestedBy}` : ""}</p></>}
              </div>
              {amountOnly && <strong className="shrink-0 tabular-nums">{formatCordobas(record.amountCents)}</strong>}
              {!amountOnly && <strong className="shrink-0 tabular-nums">{formatCordobas(record.amountCents)}</strong>}
              <button className="mini-button" onClick={() => edit(record)} aria-label={`Editar ${record.detail || title}`}><span className="text-xs font-bold">Editar</span></button>
              <button className="mini-button text-red-600" onClick={() => remove(record.id)} aria-label={`Borrar ${record.detail || title}`}><Trash2 size={17} /></button>
            </div>
          ))}
        </div>
      </div>
      <form id="record-form" className="panel space-y-3" onSubmit={save}>
        <h3 className="flex items-center gap-2 font-extrabold">{editingId ? <><Check size={18} /> Editar registro</> : <><Plus size={18} /> Agregar registro</>}</h3>
        {invoice && <TextField label="Número de factura" value={number} onChange={setNumber} required />}
        {incident && <TextField label="Número de comprobante (opcional)" value={number} onChange={setNumber} />}
        {!amountOnly && !incident && <TextField label={detailRequired ? "Cliente o detalle" : "Detalle (opcional)"} value={detail} onChange={setDetail} required={detailRequired} />}
        {incident && <TextField label="Concepto / detalle" value={detail} onChange={setDetail} required />}
        {incident && <TextField label="Quién lo pidió" value={requestedBy} onChange={setRequestedBy} required />}
        <MoneyField label="Monto" value={amount} onChange={setAmount} required />
        {error && <p className="text-sm font-semibold text-red-600" role="alert">{error}</p>}
        <div className="flex gap-2"><button className="primary-button flex-1" type="submit">{editingId ? "Guardar cambios" : "Agregar"}</button>{editingId && <button className="secondary-button" type="button" onClick={reset}>Cancelar</button>}</div>
      </form>
    </div>
  );
}

function DiscountEditor({ turn, discounts, onSave }: { turn: Turn; discounts: Discount[]; onSave: (discounts: Discount[]) => void }) {
  const [number, setNumber] = useState("");
  const [gross, setGross] = useState("");
  const [payment, setPayment] = useState<Discount["payment"]>("Tarjeta");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const total = discounts.reduce((sum, item) => sum + discountCents(item), 0);
  const save = (event: FormEvent) => {
    event.preventDefault();
    const amount = moneyToCents(gross);
    if (!number.trim() || gross.trim() === "" || amount <= 0) { setError("Ingresa una factura válida y un monto bruto mayor que cero."); return; }
    const invoiceError = validateInvoiceNumber(turn, number, "discounts", editingId ?? undefined);
    if (invoiceError) { setError(invoiceError); return; }
    const discount: Discount = { id: editingId ?? crypto.randomUUID(), number: number.trim(), grossCents: amount, payment };
    onSave(editingId ? discounts.map((item) => (item.id === editingId ? discount : item)) : [...discounts, discount]);
    setNumber(""); setGross(""); setEditingId(null); setError("");
  };
  const edit = (item: Discount) => { setEditingId(item.id); setNumber(item.number ?? ""); setGross((item.grossCents / 100).toFixed(2)); setPayment(item.payment); setError(""); };
  const preview: Discount = { id: "preview", number: "", grossCents: moneyToCents(gross), payment };

  return (
    <div className="space-y-4">
      <div className="panel">
        <p className="eyebrow">Solo ventas de contado</p><h3 className="text-lg font-extrabold">Descuentos</h3>
        <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">1% tarjeta · 2% efectivo · Descuento total: <strong className="text-ink dark:text-white">{formatCordobas(total)}</strong></p>
        <div className="mt-3 space-y-2">
          {discounts.map((item) => (
            <div key={item.id} className="flex items-center gap-2 rounded-xl border border-stone-200 p-3 dark:border-slate-700">
              <div className="flex-1"><p className="font-bold">Factura {item.number || "—"} · {item.payment} · bruto {formatCordobas(item.grossCents)}</p><p className="text-xs text-stone-500">Descuento {item.payment === "Tarjeta" ? "1%" : "2%"}</p></div>
              <strong>{formatCordobas(discountCents(item))}</strong>
              <button className="mini-button" onClick={() => edit(item)} aria-label="Editar descuento"><span className="text-xs font-bold">Editar</span></button>
              <button className="mini-button text-red-600" onClick={() => onSave(discounts.filter((value) => value.id !== item.id))} aria-label="Borrar descuento"><Trash2 size={17} /></button>
            </div>
          ))}
        </div>
      </div>
      <form className="panel space-y-3" onSubmit={save}>
        <h3 className="font-extrabold">{editingId ? "Editar descuento" : "Calcular descuento"}</h3>
        <TextField label="Número de factura" value={number} onChange={setNumber} required />
        <MoneyField label="Monto bruto de contado" value={gross} onChange={setGross} required />
        <label className="field-wrap"><span className="field-label">Forma de pago</span><select className="field-input" value={payment} onChange={(event) => setPayment(event.target.value as Discount["payment"])}><option>Tarjeta</option><option>Efectivo</option></select></label>
        {gross && preview.grossCents > 0 && <p className="rounded-xl bg-lime/30 p-3 text-sm font-semibold dark:bg-lime/10">Descuento: {formatCordobas(discountCents(preview))} · Neto: {formatCordobas(preview.grossCents - discountCents(preview))}</p>}
        {error && <p className="text-sm font-semibold text-red-600" role="alert">{error}</p>}
        <div className="flex gap-2"><button className="primary-button flex-1" type="submit">{editingId ? "Guardar cambios" : "Agregar descuento"}</button>{editingId && <button className="secondary-button" type="button" onClick={() => { setEditingId(null); setNumber(""); setGross(""); setError(""); }}>Cancelar</button>}</div>
      </form>
      <div className="panel flex gap-3 text-sm"><CreditCard className="shrink-0 text-leaf dark:text-lime" size={20} /><p>Registra en “Vouchers POS” el monto neto que realmente cobró el POS. No apliques descuentos a créditos ni a las alcaldías.</p></div>
    </div>
  );
}

function AdvanceEditor({ advances, onSave }: { advances: Advance[]; onSave: (advances: Advance[]) => void }) {
  const [amount, setAmount] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const total = advances.reduce((sum, item) => sum + item.amountCents, 0);
  const save = (event: FormEvent) => {
    event.preventDefault();
    const cents = moneyToCents(amount);
    if (amount.trim() === "" || cents <= 0) { setError("Ingresa un monto mayor que cero."); return; }
    const advance: Advance = { id: editingId ?? crypto.randomUUID(), amountCents: cents };
    onSave(editingId ? advances.map((item) => item.id === editingId ? advance : item) : [...advances, advance]);
    setAmount(""); setEditingId(null); setError("");
  };
  return (
    <div className="space-y-4">
      <div className="panel"><p className="eyebrow">Efectivo entregado a administración</p><h3 className="text-lg font-extrabold">Anticipos</h3><p className="mt-1 text-sm text-stone-500">Total: <strong>{formatCordobas(total)}</strong></p>
        <div className="mt-3 space-y-2">{advances.map((item, index) => <div key={item.id} className="flex items-center gap-2 rounded-xl border border-stone-200 p-3 dark:border-slate-700"><span className="flex-1 font-bold">Anticipo {index + 1}</span><strong>{formatCordobas(item.amountCents)}</strong><button className="mini-button" onClick={() => { setEditingId(item.id); setAmount((item.amountCents / 100).toFixed(2)); }} aria-label={`Editar Anticipo ${index + 1}`}>Editar</button><button className="mini-button text-red-600" onClick={() => onSave(advances.filter((value) => value.id !== item.id))} aria-label={`Borrar Anticipo ${index + 1}`}><Trash2 size={17} /></button></div>)}</div>
      </div>
      <form className="panel space-y-3" onSubmit={save}><h3 className="font-extrabold">{editingId ? "Editar anticipo" : "Agregar anticipo"}</h3><MoneyField label="Monto entregado" value={amount} onChange={setAmount} required />{error && <p className="text-sm font-semibold text-red-600">{error}</p>}<div className="flex gap-2"><button className="primary-button flex-1" type="submit">{editingId ? "Guardar cambios" : "Agregar anticipo"}</button>{editingId && <button className="secondary-button" type="button" onClick={() => { setEditingId(null); setAmount(""); }}>Cancelar</button>}</div></form>
    </div>
  );
}

function Reconciliation({
  turn,
  totals,
  onCountChange,
  onClose,
  onGenerateReport,
}: {
  turn: Turn;
  totals: ReturnType<typeof totalsForTurn>;
  onCountChange: (counts: CashCounts, coinsRemainderCents: number) => void;
  onClose: () => void;
  onGenerateReport: () => void;
}) {
  const difference = totals.differenceCents;
  const status = difference === 0 ? "Cuadrado" : difference > 0 ? `Sobra ${formatCordobas(difference)}` : `Falta ${formatCordobas(Math.abs(difference))}`;
  const [coinsInput, setCoinsInput] = useState((turn.coinsRemainderCents / 100).toFixed(2));
  const updateCount = (denomination: (typeof CASH_DENOMINATIONS_CENTS)[number], value: string) => {
    if (value !== "" && (!/^\d+$/.test(value) || Number(value) < 0)) return;
    const cashCounts = { ...turn.cashCounts, [denomination]: value === "" ? 0 : Number(value) };
    onCountChange(cashCounts, turn.coinsRemainderCents);
  };
  const updateCoins = (value: string) => {
    setCoinsInput(value);
    const cents = moneyToCents(value);
    if (value !== "" && cents >= 0) onCountChange(turn.cashCounts, cents);
    if (value === "") onCountChange(turn.cashCounts, 0);
  };
  const deductions: Array<[string, number]> = [
    ["Créditos regulares", totals.regularCreditsCents],
    ["Alcaldía de Nagarote", totals.nagaroteCents],
    ["Alcaldía de La Paz Centro", totals.laPazCentroCents],
    ["Descuentos", totals.discountsCents],
    ["Vouchers POS", totals.posVouchersCents],
  ];

  return (
    <section className="space-y-4">
      <div className="page-heading"><div><p className="eyebrow">Efectivo en caja</p><h2>Cuadre</h2></div></div>
      <div className={`rounded-3xl p-5 text-white shadow-soft ${difference === 0 ? "bg-leaf" : difference > 0 ? "bg-amber-600" : "bg-red-700"}`} role="status">
        <p className="text-sm font-bold uppercase tracking-wider text-white/75">Resultado</p><p className="mt-1 text-3xl font-black">{status}</p>
        <p className="mt-4 text-sm text-white/75">Efectivo esperado</p><p className="text-2xl font-extrabold tabular-nums">{formatCordobas(totals.cashExpectedCents)}</p>
      </div>
      <div className="panel">
        <h3 className="mb-3 font-extrabold">Conteo de billetes y monedas</h3>
        <div className="grid grid-cols-3 gap-2">
          {CASH_DENOMINATIONS_CENTS.map((denomination) => (
            <label key={denomination} className="rounded-xl bg-stone-50 p-2 dark:bg-slate-800">
              <span className="field-label">{formatCordobas(denomination)} ×</span>
              <input className="field-input min-h-11 px-2 text-center" type="number" inputMode="numeric" min="0" step="1" value={turn.cashCounts[denomination] ?? ""} onChange={(event) => updateCount(denomination, event.target.value)} aria-label={`Cantidad de ${formatCordobas(denomination)}`} />
              <span className="mt-1 block text-right text-xs font-semibold tabular-nums">{formatCordobas(denomination * (turn.cashCounts[denomination] ?? 0))}</span>
            </label>
          ))}
        </div>
        <div className="mt-3"><MoneyField label="Centavos / monedas menores (opcional)" value={coinsInput} onChange={updateCoins} /></div>
        <div className="mt-3 flex justify-between border-t border-stone-200 pt-3 font-extrabold dark:border-slate-700"><span>Total contado</span><span>{formatCordobas(cashCountedCents(turn))}</span></div>
        <p className="mt-2 text-sm text-stone-500 dark:text-slate-400">Diferencia = contado − esperado: {formatCordobas(difference)}</p>
      </div>
      <div className="panel">
        <h3 className="mb-3 font-extrabold">Detalle del cálculo</h3>
        <div className="flex justify-between border-b border-stone-100 pb-2 font-bold dark:border-slate-700"><span>Venta de bombas</span><span>{formatCordobas(totals.pumpSalesCents)}</span></div>
        {deductions.map(([label, amount]) => <div key={label} className="flex justify-between gap-2 py-2 text-sm"><span>{label}</span><span className="font-semibold tabular-nums">− {formatCordobas(amount)}</span></div>)}
        {turn.incidents.map((incident) => <div key={incident.id} className="flex justify-between gap-2 py-2 text-sm"><span className="min-w-0 truncate">{incident.detail}</span><span className="shrink-0 font-semibold tabular-nums">− {formatCordobas(incident.amountCents)}</span></div>)}
        {turn.advances.map((advance, index) => <div key={advance.id} className="flex justify-between gap-2 py-2 text-sm"><span>Anticipo {index + 1}</span><span className="font-semibold tabular-nums">− {formatCordobas(advance.amountCents)}</span></div>)}
        <div className="mt-2 flex justify-between border-t border-stone-200 pt-3 font-extrabold dark:border-slate-700"><span>Efectivo esperado</span><span>{formatCordobas(totals.cashExpectedCents)}</span></div>
      </div>
      <button className="secondary-button w-full" onClick={onGenerateReport}><Download size={18} /> Generar reporte PDF</button>
      <button className="primary-button w-full !bg-red-700 hover:!bg-red-800" onClick={onClose}>Cerrar turno</button>
    </section>
  );
}

function HistoryView({ turns, onGenerateReport }: { turns: Turn[]; onGenerateReport: (turn: Turn) => void }) {
  return (
    <section className="space-y-4">
      <div className="page-heading"><div><p className="eyebrow">Guardado en este dispositivo</p><h2>Historial</h2></div><Archive size={23} /></div>
      {turns.length === 0 && <div className="panel text-center text-stone-500">Los turnos cerrados aparecerán aquí.</div>}
      {[...turns].reverse().map((turn) => {
        const totals = totalsForTurn(turn);
        return (
          <details key={turn.id} className="panel group">
            <summary className="cursor-pointer list-none"><div className="flex items-center justify-between gap-2"><div><p className="font-extrabold">{new Date(turn.startedAt).toLocaleDateString("es-NI", { dateStyle: "medium" })}</p><p className="text-xs text-stone-500">Facturas {turn.initialInvoiceNumber || "—"}–{turn.finalInvoiceNumber || "—"} · Cerrado {turn.closedAt ? new Date(turn.closedAt).toLocaleTimeString("es-NI", { hour: "2-digit", minute: "2-digit" }) : ""}</p></div><div className="text-right"><p className="font-extrabold">{formatCordobas(totals.cashExpectedCents)}</p><p className="text-xs text-stone-500">Esperado</p></div></div></summary>
            <div className="mt-4 border-t border-stone-100 pt-3 dark:border-slate-700"><ReportDetails turn={turn} /><button className="secondary-button mt-3 w-full" onClick={() => onGenerateReport(turn)}><Download size={17} /> Generar reporte PDF</button></div>
          </details>
        );
      })}
    </section>
  );
}

function ReportDetails({ turn }: { turn: Turn }) {
  const totals = totalsForTurn(turn);
  return (
    <div className="space-y-1 text-sm">
      <div className="flex justify-between"><span>Venta de bombas</span><strong>{formatCordobas(totals.pumpSalesCents)}</strong></div>
      <div className="flex justify-between"><span>Créditos regulares</span><strong>{formatCordobas(totals.regularCreditsCents)}</strong></div>
      <div className="flex justify-between"><span>Nagarote</span><strong>{formatCordobas(totals.nagaroteCents)}</strong></div>
      <div className="flex justify-between"><span>La Paz Centro</span><strong>{formatCordobas(totals.laPazCentroCents)}</strong></div>
      <div className="flex justify-between"><span>Descuentos</span><strong>{formatCordobas(totals.discountsCents)}</strong></div>
      <div className="flex justify-between"><span>Vouchers POS</span><strong>{formatCordobas(totals.posVouchersCents)}</strong></div>
      {turn.incidents.map((item) => <div key={item.id} className="flex justify-between"><span>{item.detail}</span><strong>{formatCordobas(item.amountCents)}</strong></div>)}
      {turn.advances.map((item, index) => <div key={item.id} className="flex justify-between"><span>Anticipo {index + 1}</span><strong>{formatCordobas(item.amountCents)}</strong></div>)}
      <div className="flex justify-between border-t pt-1"><span>Efectivo esperado</span><strong>{formatCordobas(totals.cashExpectedCents)}</strong></div>
      <div className="flex justify-between"><span>Efectivo contado</span><strong>{formatCordobas(totals.cashCountedCents)}</strong></div>
      <div className="flex justify-between"><span>Diferencia</span><strong>{formatCordobas(totals.differenceCents)}</strong></div>
    </div>
  );
}

export default App;
