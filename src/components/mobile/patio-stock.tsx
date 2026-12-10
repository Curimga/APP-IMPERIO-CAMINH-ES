import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Package, Search, Truck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { EmptyState, MobileCard, SkeletonRows } from "@/components/mobile/ui";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type StockItem = { id: string; name: string; quantity: number; unit: string | null; internal_code: string | null; storage_location: string | null };
type Destination = { id: string; plate: string | null; brand: string; model: string };

const control = "min-h-12 w-full rounded-xl border bg-background px-3 text-base";
const action = "min-h-12 w-full rounded-xl bg-gold px-4 font-bold text-gold-foreground disabled:opacity-50";
const amount = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const lookup = { refetchInterval: 20_000, refetchIntervalInBackground: false, retry: false } as const;

export function PatioStock() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("");
  const stock = useQuery({
    ...lookup,
    queryKey: ["yard-stock", user?.id, filter],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_yard_stock", { p_search: filter });
      if (error) throw error;
      return data;
    },
  });
  const selected = stock.data?.find((row) => row.id === selectedId);

  return (
    <>
      <div>
        <h1 className="text-xl font-bold tracking-tight">Estoque</h1>
        <p className="mt-1 text-sm text-muted-foreground">Consulte a peça e registre a saída para um caminhão.</p>
      </div>
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setFilter(search.trim()); setSelectedId(null); }}>
        <input aria-label="Buscar peça por nome ou código" placeholder="Nome ou código da peça" className={control} value={search} onChange={(event) => setSearch(event.target.value)} />
        <button aria-label="Buscar peça" className="rounded-xl bg-gold px-4 text-gold-foreground"><Search className="h-5 w-5" /></button>
      </form>
      <p role="status" className="text-sm font-medium">{notice}</p>
      {stock.isLoading ? <SkeletonRows rows={4} height={58} /> : stock.isError ? (
        <EmptyState title="Não foi possível carregar o estoque" hint="Verifique a conexão ou confirme se o acesso do Pátio foi ativado." />
      ) : !stock.data?.length ? (
        <EmptyState title="Nenhuma peça encontrada" hint="Busque por outro nome ou código." />
      ) : (
        <MobileCard className="divide-y">
          {stock.data.map((item) => (
            <button type="button" key={item.id} disabled={item.quantity <= 0} onClick={() => { setNotice(""); setSelectedId(item.id); }} className="flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left disabled:opacity-60">
              <Package className="h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
              <span className="min-w-0 flex-1 font-semibold">
                {item.name}
                <span className="block text-sm font-normal text-muted-foreground">{[item.internal_code, item.storage_location].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="shrink-0 text-sm font-bold">{amount.format(item.quantity)} {item.unit ?? "un"}</span>
            </button>
          ))}
        </MobileCard>
      )}
      {selected && <AssignSheet key={selected.id} item={selected} close={() => setSelectedId(null)} done={() => {
        setSelectedId(null);
        setNotice("Saída registrada para o caminhão.");
      }} />}
    </>
  );
}

function AssignSheet({ item, close, done }: { item: StockItem; close: () => void; done: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const inFlight = useRef(false);
  const [plate, setPlate] = useState("");
  const [truckSearch, setTruckSearch] = useState("");
  const [truck, setTruck] = useState<Destination | null>(null);
  const [qty, setQty] = useState("1");
  const [draft, setDraft] = useState<{ id: string; quantity: number; destination: Destination } | null>(null);
  const [errorText, setErrorText] = useState("");
  const [saving, setSaving] = useState(false);
  const [retryOnly, setRetryOnly] = useState(false);
  const destinations = useQuery({
    ...lookup,
    queryKey: ["yard-trucks", user?.id, truckSearch],
    enabled: truckSearch.length >= 2 && !draft,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_yard_trucks", { p_search: truckSearch });
      if (error) throw error;
      return data;
    },
  });

  async function save() {
    if (!draft || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setErrorText("");
    setRetryOnly(false);
    try {
      const { data, error } = await supabase.rpc("assign_yard_stock_to_truck", {
        p_request_id: draft.id, p_item_id: item.id,
        p_truck_id: draft.destination.id, p_quantity: draft.quantity,
      });
      if (error?.code === "22023") {
        void qc.invalidateQueries({ queryKey: ["yard-stock"] });
        setDraft(null);
        setErrorText("Saída recusada. Confira o saldo disponível, o caminhão e a quantidade.");
        return;
      }
      if (error?.code === "42501") {
        setDraft(null);
        setErrorText("Seu acesso ao Estoque do Pátio não está autorizado.");
        return;
      }
      if (error || !data) throw error ?? new Error();
      void qc.invalidateQueries({ queryKey: ["yard-stock"] });
      done();
    } catch {
      setRetryOnly(true);
      setErrorText("Não foi possível confirmar. Confira a conexão e tente novamente com esta mesma movimentação.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <Sheet open onOpenChange={(open) => { if (!open && !inFlight.current && !retryOnly) close(); }}>
      <SheetContent side="bottom" className="mx-auto max-h-[85dvh] max-w-2xl overflow-y-auto rounded-t-2xl pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <SheetHeader className="mb-4 text-left">
          <SheetTitle>Destinar ao caminhão</SheetTitle>
          <SheetDescription>{item.name} · {amount.format(item.quantity)} {item.unit ?? "un"} disponíveis</SheetDescription>
        </SheetHeader>
        {draft ? (
          <div className="space-y-3">
            <p className="rounded-xl bg-muted p-3">
              <strong>{amount.format(draft.quantity)} {item.unit ?? "un"} de {item.name}</strong><br />
              Destino: {draft.destination.plate ?? "Sem placa"} · {draft.destination.brand} {draft.destination.model}
            </p>
            <button type="button" className={action} disabled={saving} onClick={() => void save()}>{saving ? "Registrando…" : "Confirmar saída"}</button>
            <button type="button" className="min-h-12 w-full rounded-xl border" disabled={saving || retryOnly} onClick={() => setDraft(null)}>Voltar</button>
          </div>
        ) : (
          <div className="space-y-3">
            <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setTruck(null); setTruckSearch(plate.trim()); setErrorText(""); }}>
              <input className={control} aria-label="Placa ou modelo" placeholder="Placa ou modelo" value={plate} onChange={(event) => setPlate(event.target.value)} />
              <button className="min-h-12 rounded-xl border px-3 text-sm font-bold" disabled={plate.trim().length < 2}>Buscar</button>
            </form>
            {destinations.isFetching && <p className="text-sm">Buscando caminhões…</p>}
            {destinations.isError && <p role="alert" className="text-sm">Não foi possível buscar os caminhões.</p>}
            {destinations.data?.length === 0 && <p className="text-sm">Nenhum caminhão encontrado.</p>}
            <div className="max-h-40 overflow-y-auto">
              {destinations.data?.map((row) => (
                <button type="button" key={row.id} aria-pressed={truck?.id === row.id} onClick={() => setTruck(row)} className="flex min-h-12 w-full items-center gap-2 rounded-lg px-2 text-left text-sm aria-pressed:bg-gold/15">
                  <Truck className="h-4 w-4 shrink-0" /> {row.plate ?? "Sem placa"} · {row.brand} {row.model}
                </button>
              ))}
            </div>
            <label className="block text-sm font-bold" htmlFor="patio-qty">Quantidade ({item.unit ?? "un"})</label>
            <input id="patio-qty" className={control} inputMode="decimal" value={qty} onChange={(event) => setQty(event.target.value)} />
            <button type="button" className={action} disabled={!truck} onClick={() => {
              const raw = qty.trim();
              const quantity = Number(raw.replace(",", "."));
              if (!/^\d+(?:[,.]\d{1,2})?$/.test(raw) || !Number.isFinite(quantity) || quantity <= 0 || quantity > item.quantity) {
                setErrorText("Informe uma quantidade maior que zero e dentro do saldo disponível.");
                return;
              }
              if (!truck) return;
              setErrorText("");
              setDraft({ id: crypto.randomUUID(), quantity, destination: truck });
            }}>Revisar saída</button>
          </div>
        )}
        {errorText && <p role="alert" className="mt-3 text-sm text-destructive">{errorText}</p>}
      </SheetContent>
    </Sheet>
  );
}
