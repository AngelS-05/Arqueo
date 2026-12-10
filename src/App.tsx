import { useMemo, useState, type FormEvent } from "react";
import {
  Archive,
  ArrowDownToLine,
  Banknote,
  Check,
  Clipboard,
  CreditCard,
  Fuel,
  History,
  Moon,
  Plus,
  ReceiptText,
  Share2,
  Sun,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  createEmptyTurn,
  discountCents,
  formatCordobas,
  litersSold,
  moneyToCents,
  pumpSalesCents,
  totalsForTurn,
  type Discount,
  type Incident,
  type Pump,
  type PumpId,
  type Receipt,
  type Turn,
} from "./domain";
import { useLocalStorage } from "./useLocalStorage";

type Tab = "bombas" | "registros" | "cuadre" | "historial";
type RecordKey = "regularCredits" | "nagarote" | "laPazCentro" | "posVouchers" | "incidents";
type ReceiptRecord = Receipt | Incident;

const recordSections: { key: RecordKey; title: string; caption: string; incident?: boolean }[] = [
  { key: "regularCredits", title: "Créditos regulares", caption: "Facturas fiadas" },
  { key: "nagarote", title: "Alcaldía de Nagarote", caption: "Crédito · facturas del día" },
  { key: "laPazCentro", title: "Alcaldía de La Paz Centro", caption: "Contado pagado por administración" },
  { key: "posVouchers", title: "Vouchers POS", caption: "Cobros con tarjeta · monto neto" },
  { key: "incidents", title: "Imprevistos", caption: "Efectivo entregado por orden", incident: true },
];

const tabs: { id: Tab; label: string; icon: typeof Fuel }[] = [
  { id: "bombas", label: "Bombas", icon: Fuel },
  { id: "registros", label: "Registros", icon: ReceiptText },
  { id: "cuadre", label: "Cuadre", icon: Wallet },
  { id: "historial", label: "Historial", icon: History },
];

function App() {
  const [turns, setTurns] = useLocalStorage<Turn[]>("arqueo-turnos-v1", () => [createEmptyTurn()]);
  const [tab, setTab] = useState<Tab>("bombas");
  const [darkMode, setDarkMode] = useLocalStorage<boolean>("arqueo-modo-oscuro", false);
  const [message, setMessage] = useState("");
  const activeTurn = turns.find((turn) => !turn.closedAt);
  const totals = useMemo(() => (activeTurn ? totalsForTurn(activeTurn) : null), [activeTurn]);

  const updateActive = (updater: (turn: Turn) => Turn) => {
    if (!activeTurn) return;
    setTurns((current) => current.map((turn) => (turn.id === activeTurn.id ? updater(turn) : turn)));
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

  const closeTurn = () => {
    if (!activeTurn) return;
    if (!window.confirm("¿Cerrar este turno? Se guardará en el historial y las lecturas finales iniciarán el siguiente.")) return;
    const closed: Turn = { ...activeTurn, closedAt: new Date().toISOString() };
    const readings = Object.fromEntries(closed.pumps.map((pump) => [pump.id, pump.finalReading]));
    const prices = Object.fromEntries(closed.pumps.map((pump) => [pump.id, pump.priceCentsPerLiter]));
    setTurns((current) => [...current.map((turn) => (turn.id === closed.id ? closed : turn)), createEmptyTurn(readings, prices)]);
    setTab("bombas");
  };

  const shareText = async (turn: Turn) => {
    const report = makeReport(turn);
    try {
      if (navigator.share) {
        await navigator.share({ title: "Reporte de arqueo", text: report });
      } else {
        await navigator.clipboard.writeText(report);
        setMessage("Reporte copiado. Ya puedes pegarlo en WhatsApp.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      console.error("No se pudo compartir el reporte.", error);
      setMessage("No se pudo compartir. Revisa los permisos del navegador.");
    }
  };

  const copyText = async (turn: Turn) => {
    try {
      await navigator.clipboard.writeText(makeReport(turn));
      setMessage("Reporte copiado. Ya puedes pegarlo en WhatsApp.");
    } catch (error) {
      console.error("No se pudo copiar el reporte.", error);
      setMessage("No se pudo copiar. Revisa los permisos del navegador.");
    }
  };

  return (
    <div className={darkMode ? "dark" : ""}>
      <div className="app-shell min-h-screen bg-stone-50 text-ink dark:bg-slate-950 dark:text-slate-100">
        <header className="fixed inset-x-0 top-0 z-30 border-b border-black/5 bg-white/95 backdrop-blur dark:border-white/10 dark:bg-slate-900/95">
          <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.17em] text-leaf dark:text-lime">Arqueo de turno</p>
              <h1 className="truncate text-lg font-extrabold leading-tight">{activeTurn ? "Estación · Nicaragua" : "Turno cerrado"}</h1>
            </div>
            <button
              className="icon-button"
              onClick={() => setDarkMode(!darkMode)}
              aria-label={darkMode ? "Activar modo claro" : "Activar modo oscuro"}
            >
              {darkMode ? <Sun size={21} /> : <Moon size={21} />}
            </button>
          </div>
          {activeTurn && totals && (
            <div className="mx-auto flex max-w-xl items-center justify-between bg-ink px-4 py-3 text-white dark:bg-lime dark:text-ink">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider opacity-75">Efectivo esperado</p>
                <p className="text-2xl font-black tabular-nums">{formatCordobas(totals.cashExpectedCents)}</p>
              </div>
              <div className="rounded-full bg-white/10 p-3 dark:bg-ink/10">
                <Banknote size={23} />
              </div>
            </div>
          )}
        </header>

        <main className="mx-auto max-w-xl px-4 pb-28 pt-36">
          {message && (
            <div className="mb-4 flex items-center justify-between rounded-2xl bg-leaf p-3 text-sm font-semibold text-white" role="status">
              {message}
              <button onClick={() => setMessage("")} aria-label="Cerrar aviso"><X size={18} /></button>
            </div>
          )}

          {!activeTurn ? (
            <div className="panel text-center">
              <p className="mb-4">No hay un turno abierto.</p>
              <button className="primary-button" onClick={() => setTurns([createEmptyTurn()])}>Iniciar turno</button>
            </div>
          ) : (
            <>
              {tab === "bombas" && (
                <section className="space-y-4">
                  <div className="page-heading">
                    <div><p className="eyebrow">Lecturas de medidor</p><h2>Bombas</h2></div>
                    <span className="pill">Litros × precio</span>
                  </div>
                  {activeTurn.pumps.map((pump) => (
                    <PumpCard key={pump.id} pump={pump} onChange={(updated) => updatePump(pump.id, () => updated)} />
                  ))}
                  <div className="panel flex items-center justify-between">
                    <span className="font-bold">Venta total de bombas</span>
                    <strong className="text-xl tabular-nums">{formatCordobas(totals!.pumpSalesCents)}</strong>
                  </div>
                  <button className="primary-button w-full" onClick={() => setTab("registros")}>
                    Continuar a registros <ArrowDownToLine size={18} />
                  </button>
                </section>
              )}
              {tab === "registros" && (
                <RecordsView turn={activeTurn} onSaveRecords={saveRecords} onSaveDiscounts={(discounts) => updateActive((turn) => ({ ...turn, discounts }))} />
              )}
              {tab === "cuadre" && (
                <Reconciliation
                  turn={activeTurn}
                  totals={totals!}
                  onCountChange={(cents) => updateActive((turn) => ({ ...turn, cashCountedCents: cents }))}
                  onClose={closeTurn}
                  onCopy={() => copyText(activeTurn)}
                  onShare={() => void shareText(activeTurn)}
                />
              )}
              {tab === "historial" && <HistoryView turns={turns.filter((turn) => turn.closedAt)} onShare={shareText} onCopy={copyText} />}
            </>
          )}
        </main>

        <nav className="bottom-nav" aria-label="Navegación principal">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${tab === id ? "nav-item-active" : ""}`} onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined}>
              <Icon size={21} strokeWidth={tab === id ? 2.5 : 2} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

function PumpCard({ pump, onChange }: { pump: Pump; onChange: (pump: Pump) => void }) {
  const [error, setError] = useState("");
  const [priceInput, setPriceInput] = useState((pump.priceCentsPerLiter / 100).toFixed(2));
  const updateReading = (field: "initialReading" | "finalReading", value: string) => {
    const parsed = Number(value.replace(",", "."));
    if (value === "" || !Number.isFinite(parsed) || parsed < 0) return;
    const next = { ...pump, [field]: parsed };
    if (field === "initialReading" && next.finalReading < next.initialReading) {
      next.finalReading = next.initialReading;
    }
    if (next.finalReading < next.initialReading) {
      setError("La lectura final no puede ser menor que la inicial.");
      return;
    }
    setError("");
    onChange(next);
  };
  const updatePrice = (value: string) => {
    const cents = moneyToCents(value);
    if (value !== "" && cents < 0) return;
    setPriceInput(value);
    if (value !== "" && cents >= 0) onChange({ ...pump, priceCentsPerLiter: cents });
  };

  return (
    <article className="panel">
      <div className="mb-4 flex items-start justify-between">
        <div><p className="eyebrow">{pump.fuel}</p><h3 className="text-xl font-extrabold">Bomba {pump.id}</h3></div>
        <div className="rounded-2xl bg-lime/40 p-3 text-leaf dark:bg-lime/15 dark:text-lime"><Fuel size={22} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Lectura inicial" value={pump.initialReading} step="0.001" onChange={(value) => updateReading("initialReading", value)} />
        <NumberField label="Lectura final" value={pump.finalReading} step="0.001" min={pump.initialReading} onChange={(value) => updateReading("finalReading", value)} />
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-red-600" role="alert">{error}</p>}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <MoneyField label="Precio por litro" value={priceInput} onChange={updatePrice} />
        <div className="rounded-xl bg-stone-100 px-3 py-2 dark:bg-slate-800">
          <span className="field-label">Venta</span>
          <p className="pt-1 text-lg font-extrabold tabular-nums">{formatCordobas(pumpSalesCents(pump))}</p>
          <p className="text-xs text-stone-500">{litersSold(pump).toLocaleString("es-NI")} litros</p>
        </div>
      </div>
    </article>
  );
}

function NumberField({ label, value, step, min, onChange }: { label: string; value: number; step: string; min?: number; onChange: (value: string) => void }) {
  return (
    <label className="field-wrap">
      <span className="field-label">{label}</span>
      <input className="field-input" type="number" inputMode="decimal" min={min ?? 0} step={step} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function MoneyField({ label, value, onChange, required = false }: { label: string; value: string; onChange: (value: string) => void; required?: boolean }) {
  return (
    <label className="field-wrap">
      <span className="field-label">{label}</span>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 font-semibold text-stone-500">C$</span>
        <input className="field-input pl-10 tabular-nums" type="number" inputMode="decimal" min="0" step="0.01" value={value} onChange={(event) => onChange(event.target.value)} required={required} />
      </div>
    </label>
  );
}

function RecordsView({
  turn,
  onSaveRecords,
  onSaveDiscounts,
}: {
  turn: Turn;
  onSaveRecords: (key: RecordKey, records: ReceiptRecord[]) => void;
  onSaveDiscounts: (discounts: Discount[]) => void;
}) {
  const [selected, setSelected] = useState<RecordKey | "discounts">("regularCredits");
  const section = recordSections.find((item) => item.key === selected);
  return (
    <section className="space-y-4">
      <div className="page-heading"><div><p className="eyebrow">Créditos, cobros y salidas</p><h2>Registros</h2></div></div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {recordSections.map(({ key, title }) => (
          <button key={key} className={`chip shrink-0 ${selected === key ? "chip-active" : ""}`} onClick={() => setSelected(key)}>{title.replace("Alcaldía de ", "")}</button>
        ))}
        <button className={`chip shrink-0 ${selected === "discounts" ? "chip-active" : ""}`} onClick={() => setSelected("discounts")}>Descuentos</button>
      </div>
      {section && (
        <ReceiptEditor
          title={section.title}
          caption={section.caption}
          incident={Boolean(section.incident)}
          records={turn[section.key] as ReceiptRecord[]}
          onSave={(records) => onSaveRecords(section.key, records)}
        />
      )}
      {selected === "discounts" && <DiscountEditor discounts={turn.discounts} onSave={onSaveDiscounts} />}
    </section>
  );
}

function ReceiptEditor({ title, caption, incident, records, onSave }: { title: string; caption: string; incident: boolean; records: ReceiptRecord[]; onSave: (records: ReceiptRecord[]) => void }) {
  const [number, setNumber] = useState("");
  const [detail, setDetail] = useState("");
  const [amount, setAmount] = useState("");
  const [requestedBy, setRequestedBy] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const total = records.reduce((sum, record) => sum + record.amountCents, 0);

  const reset = () => {
    setNumber(""); setDetail(""); setAmount(""); setRequestedBy(""); setEditingId(null); setError("");
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    const cents = moneyToCents(amount);
    if (!number.trim() || !detail.trim() || amount.trim() === "" || cents < 0 || (incident && !requestedBy.trim())) {
      setError("Completa los campos requeridos con un monto válido.");
      return;
    }
    const record = {
      id: editingId ?? crypto.randomUUID(),
      number: number.trim(),
      detail: detail.trim(),
      amountCents: cents,
      ...(incident ? { requestedBy: requestedBy.trim() } : {}),
    } as ReceiptRecord;
    onSave(editingId ? records.map((item) => item.id === editingId ? record : item) : [...records, record]);
    reset();
  };
  const edit = (record: ReceiptRecord) => {
    setEditingId(record.id); setNumber(record.number); setDetail(record.detail); setAmount((record.amountCents / 100).toFixed(2));
    setRequestedBy("requestedBy" in record ? record.requestedBy : ""); setError("");
    document.getElementById("record-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="space-y-4">
      <div className="panel">
        <div className="mb-3">
          <p className="eyebrow">{caption}</p><h3 className="text-lg font-extrabold">{title}</h3>
          <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">Total de la sección: <strong className="text-ink dark:text-white">{formatCordobas(total)}</strong></p>
        </div>
        <div className="space-y-2">
          {records.length === 0 && <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-500 dark:bg-slate-800 dark:text-slate-400">Todavía no hay registros.</p>}
          {records.map((record) => (
            <div key={record.id} className="flex items-center gap-2 rounded-xl border border-stone-200 p-3 dark:border-slate-700">
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{record.detail}</p>
                <p className="text-xs text-stone-500 dark:text-slate-400">Factura {record.number}{("requestedBy" in record) ? ` · Solicitó: ${record.requestedBy}` : ""}</p>
              </div>
              <strong className="shrink-0 tabular-nums">{formatCordobas(record.amountCents)}</strong>
              <button className="mini-button" onClick={() => edit(record)} aria-label={`Editar ${record.detail}`}><span className="text-xs font-bold">Editar</span></button>
              <button className="mini-button text-red-600" onClick={() => onSave(records.filter((item) => item.id !== record.id))} aria-label={`Borrar ${record.detail}`}><Trash2 size={17} /></button>
            </div>
          ))}
        </div>
      </div>
      <form id="record-form" className="panel space-y-3" onSubmit={save}>
        <h3 className="flex items-center gap-2 font-extrabold">{editingId ? <><Check size={18} /> Editar registro</> : <><Plus size={18} /> Agregar registro</>}</h3>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Número de factura" value={number} onChange={setNumber} required />
          <MoneyField label="Monto" value={amount} onChange={setAmount} required />
        </div>
        <TextField label={incident ? "Concepto / detalle" : "Cliente o detalle"} value={detail} onChange={setDetail} required />
        {incident && <TextField label="Quién lo pidió" value={requestedBy} onChange={setRequestedBy} required />}
        {error && <p className="text-sm font-semibold text-red-600" role="alert">{error}</p>}
        <div className="flex gap-2">
          <button className="primary-button flex-1" type="submit">{editingId ? "Guardar cambios" : "Agregar"}</button>
          {editingId && <button className="secondary-button" type="button" onClick={reset}>Cancelar</button>}
        </div>
      </form>
    </div>
  );
}

function TextField({ label, value, onChange, required = false }: { label: string; value: string; onChange: (value: string) => void; required?: boolean }) {
  return (
    <label className="field-wrap">
      <span className="field-label">{label}</span>
      <input className="field-input" type="text" value={value} onChange={(event) => onChange(event.target.value)} required={required} />
    </label>
  );
}

function DiscountEditor({ discounts, onSave }: { discounts: Discount[]; onSave: (discounts: Discount[]) => void }) {
  const [number, setNumber] = useState("");
  const [gross, setGross] = useState("");
  const [payment, setPayment] = useState<Discount["payment"]>("Tarjeta");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const total = discounts.reduce((sum, item) => sum + discountCents(item), 0);
  const add = (event: FormEvent) => {
    event.preventDefault();
    const amount = moneyToCents(gross);
    if (!number.trim() || gross.trim() === "" || amount <= 0) { setError("Ingresa el número de factura y un monto bruto mayor que cero."); return; }
    const discount: Discount = { id: editingId ?? crypto.randomUUID(), number: number.trim(), grossCents: amount, payment };
    onSave(editingId ? discounts.map((item) => item.id === editingId ? discount : item) : [...discounts, discount]);
    setNumber(""); setGross(""); setEditingId(null); setError("");
  };
  const edit = (item: Discount) => { setEditingId(item.id); setNumber(item.number ?? ""); setGross((item.grossCents / 100).toFixed(2)); setPayment(item.payment); setError(""); };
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
      <form className="panel space-y-3" onSubmit={add}>
        <h3 className="font-extrabold">{editingId ? "Editar descuento" : "Calcular descuento"}</h3>
        <TextField label="Número de factura" value={number} onChange={setNumber} required />
        <MoneyField label="Monto bruto de contado" value={gross} onChange={setGross} required />
        <label className="field-wrap">
          <span className="field-label">Forma de pago</span>
          <select className="field-input" value={payment} onChange={(event) => setPayment(event.target.value as Discount["payment"])}>
            <option>Tarjeta</option><option>Efectivo</option>
          </select>
        </label>
        {gross && moneyToCents(gross) > 0 && <p className="rounded-xl bg-lime/30 p-3 text-sm font-semibold dark:bg-lime/10">Descuento: {formatCordobas(discountCents({ id: "preview", number: "", grossCents: moneyToCents(gross), payment }))} · Neto: {formatCordobas(moneyToCents(gross) - discountCents({ id: "preview", number: "", grossCents: moneyToCents(gross), payment }))}</p>}
        {error && <p className="text-sm font-semibold text-red-600" role="alert">{error}</p>}
        <div className="flex gap-2"><button className="primary-button flex-1" type="submit">{editingId ? "Guardar cambios" : "Agregar descuento"}</button>{editingId && <button className="secondary-button" type="button" onClick={() => { setEditingId(null); setNumber(""); setGross(""); setError(""); }}>Cancelar</button>}</div>
      </form>
      <div className="panel flex gap-3 text-sm"><CreditCard className="shrink-0 text-leaf dark:text-lime" size={20} /><p>Registra en “Vouchers POS” el monto neto que realmente cobró el POS. No apliques descuentos a créditos ni a alcaldías.</p></div>
    </div>
  );
}

function Reconciliation({ turn, totals, onCountChange, onClose, onCopy, onShare }: { turn: Turn; totals: ReturnType<typeof totalsForTurn>; onCountChange: (cents: number) => void; onClose: () => void; onCopy: () => void; onShare: () => void }) {
  const [countedInput, setCountedInput] = useState((turn.cashCountedCents / 100).toFixed(2));
  const difference = totals.differenceCents;
  const status = difference === 0 ? "Cuadrado" : difference > 0 ? `Sobra ${formatCordobas(difference)}` : `Falta ${formatCordobas(Math.abs(difference))}`;
  const deductions = [
    ["Créditos regulares", totals.regularCreditsCents],
    ["Alcaldía de Nagarote", totals.nagaroteCents],
    ["Alcaldía de La Paz Centro", totals.laPazCentroCents],
    ["Descuentos (valor descontado)", totals.discountsCents],
    ["Vouchers POS", totals.posVouchersCents],
    ["Imprevistos", totals.incidentsCents],
  ] as const;
  return (
    <section className="space-y-4">
      <div className="page-heading"><div><p className="eyebrow">Efectivo en caja</p><h2>Cuadre</h2></div></div>
      <div className={`rounded-3xl p-5 text-white shadow-soft ${difference === 0 ? "bg-leaf" : difference > 0 ? "bg-amber-600" : "bg-red-700"}`}>
        <p className="text-sm font-bold uppercase tracking-wider text-white/75">Resultado</p>
        <p className="mt-1 text-3xl font-black">{status}</p>
        <p className="mt-4 text-sm text-white/75">Efectivo esperado</p><p className="text-2xl font-extrabold tabular-nums">{formatCordobas(totals.cashExpectedCents)}</p>
      </div>
      <div className="panel space-y-3">
        <MoneyField label="Efectivo contado en caja" value={countedInput} onChange={(value) => {
          const cents = moneyToCents(value);
          if (cents >= 0) {
            setCountedInput(value);
            onCountChange(cents);
          }
        }} />
        <p className="text-sm text-stone-500 dark:text-slate-400">Diferencia = contado − esperado</p>
      </div>
      <div className="panel">
        <h3 className="mb-3 font-extrabold">Detalle del cálculo</h3>
        <div className="flex justify-between border-b border-stone-100 pb-2 font-bold dark:border-slate-700"><span>Venta de bombas</span><span>{formatCordobas(totals.pumpSalesCents)}</span></div>
        {deductions.map(([label, amount]) => <div key={label} className="flex justify-between gap-2 py-2 text-sm"><span>{label}</span><span className="font-semibold tabular-nums">− {formatCordobas(amount)}</span></div>)}
        <div className="mt-2 flex justify-between border-t border-stone-200 pt-3 font-extrabold dark:border-slate-700"><span>Efectivo esperado</span><span>{formatCordobas(totals.cashExpectedCents)}</span></div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button className="secondary-button" onClick={onCopy}><Clipboard size={18} /> Copiar reporte</button>
        <button className="secondary-button" onClick={onShare}><Share2 size={18} /> Compartir</button>
      </div>
      <button className="primary-button w-full !bg-red-700 hover:!bg-red-800" onClick={onClose}>Cerrar turno</button>
    </section>
  );
}

function HistoryView({ turns, onShare, onCopy }: { turns: Turn[]; onShare: (turn: Turn) => void; onCopy: (turn: Turn) => void }) {
  return (
    <section className="space-y-4">
      <div className="page-heading"><div><p className="eyebrow">Guardado en este dispositivo</p><h2>Historial</h2></div><Archive size={23} /></div>
      {turns.length === 0 && <div className="panel text-center text-stone-500">Los turnos cerrados aparecerán aquí.</div>}
      {[...turns].reverse().map((turn) => {
        const totals = totalsForTurn(turn);
        return (
          <details key={turn.id} className="panel group">
            <summary className="cursor-pointer list-none">
              <div className="flex items-center justify-between gap-2">
                <div><p className="font-extrabold">{new Date(turn.startedAt).toLocaleDateString("es-NI", { dateStyle: "medium" })}</p><p className="text-xs text-stone-500">Cerrado {turn.closedAt ? new Date(turn.closedAt).toLocaleTimeString("es-NI", { hour: "2-digit", minute: "2-digit" }) : ""}</p></div>
                <div className="text-right"><p className="font-extrabold">{formatCordobas(totals.cashExpectedCents)}</p><p className="text-xs text-stone-500">Esperado</p></div>
              </div>
            </summary>
            <div className="mt-4 border-t border-stone-100 pt-3 dark:border-slate-700">
              <ReportDetails turn={turn} />
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className="secondary-button" onClick={() => onCopy(turn)}><Clipboard size={17} /> Copiar</button>
                <button className="secondary-button" onClick={() => void onShare(turn)}><Share2 size={17} /> Compartir</button>
              </div>
            </div>
          </details>
        );
      })}
    </section>
  );
}

function ReportDetails({ turn }: { turn: Turn }) {
  const totals = totalsForTurn(turn);
  const details: [string, string][] = [
    ["Venta de bombas", formatCordobas(totals.pumpSalesCents)],
    ["Créditos regulares", formatCordobas(totals.regularCreditsCents)],
    ["Nagarote", formatCordobas(totals.nagaroteCents)],
    ["La Paz Centro", formatCordobas(totals.laPazCentroCents)],
    ["Descuentos", formatCordobas(totals.discountsCents)],
    ["Vouchers POS", formatCordobas(totals.posVouchersCents)],
    ["Imprevistos", formatCordobas(totals.incidentsCents)],
    ["Efectivo esperado", formatCordobas(totals.cashExpectedCents)],
    ["Efectivo contado", formatCordobas(turn.cashCountedCents)],
  ];
  return <div className="space-y-1 text-sm">{details.map(([label, value]) => <div key={label} className="flex justify-between"><span>{label}</span><strong>{value}</strong></div>)}</div>;
}

function makeReport(turn: Turn): string {
  const totals = totalsForTurn(turn);
  const result = totals.differenceCents === 0 ? "Cuadrado" : totals.differenceCents > 0 ? `Sobra ${formatCordobas(totals.differenceCents)}` : `Falta ${formatCordobas(Math.abs(totals.differenceCents))}`;
  const lines = [
    "REPORTE DE ARQUEO DE TURNO",
    `Fecha: ${new Date(turn.startedAt).toLocaleString("es-NI")}`,
    "",
    "BOMBAS:",
    ...turn.pumps.map((pump) => `Bomba ${pump.id} (${pump.fuel}): ${pump.initialReading} → ${pump.finalReading} L · ${litersSold(pump)} L · ${formatCordobas(pumpSalesCents(pump))} · precio ${formatCordobas(pump.priceCentsPerLiter)}/L`),
    `Venta total: ${formatCordobas(totals.pumpSalesCents)}`,
    "",
    `Créditos regulares: ${formatCordobas(totals.regularCreditsCents)}`,
    ...turn.regularCredits.map((item) => `  Factura ${item.number} · ${item.detail}: ${formatCordobas(item.amountCents)}`),
    `Alcaldía de Nagarote: ${formatCordobas(totals.nagaroteCents)}`,
    ...turn.nagarote.map((item) => `  Factura ${item.number} · ${item.detail}: ${formatCordobas(item.amountCents)}`),
    `Alcaldía de La Paz Centro: ${formatCordobas(totals.laPazCentroCents)}`,
    ...turn.laPazCentro.map((item) => `  Factura ${item.number} · ${item.detail}: ${formatCordobas(item.amountCents)}`),
    `Descuentos (valor descontado): ${formatCordobas(totals.discountsCents)}`,
    ...turn.discounts.map((item) => `  Factura ${item.number || "—"} · ${item.payment} · bruto ${formatCordobas(item.grossCents)} · descuento ${formatCordobas(discountCents(item))} · neto ${formatCordobas(item.grossCents - discountCents(item))}`),
    `Vouchers POS: ${formatCordobas(totals.posVouchersCents)}`,
    ...turn.posVouchers.map((item) => `  Factura ${item.number} · ${item.detail}: ${formatCordobas(item.amountCents)}`),
    `Imprevistos: ${formatCordobas(totals.incidentsCents)}`,
    ...turn.incidents.map((item) => `  Factura ${item.number} · ${item.detail} · pidió ${item.requestedBy}: ${formatCordobas(item.amountCents)}`),
    "",
    `Efectivo esperado: ${formatCordobas(totals.cashExpectedCents)}`,
    `Efectivo contado: ${formatCordobas(turn.cashCountedCents)}`,
    `Resultado: ${result}`,
  ];
  return lines.join("\n");
}

export default App;
