import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/kpi-card";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useStore, type DeliveryNote, type DeliveryItem } from "@/lib/store";
import { DocumentDialog, PrintDeliveryNote } from "@/components/print-docs";
import { ItemsEditor } from "@/components/delivery-items-editor";
import { Plus, Pencil, Trash2, Eye, Truck } from "lucide-react";
import { toast } from "sonner";

type Search = { view?: string; fromPo?: string; fromInvoice?: string };

export const Route = createFileRoute("/delivery-notes")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    view: typeof s["view"] === "string" ? s["view"] : undefined,
    fromPo: typeof s["fromPo"] === "string" ? s["fromPo"] : undefined,
    fromInvoice: typeof s["fromInvoice"] === "string" ? s["fromInvoice"] : undefined,
  }),
  head: () => ({ meta: [
    { title: "Delivery Notes | Meridian Fabrications" },
    { name: "description", content: "Create printable delivery notes linked to client purchase orders and invoices." },
  ] }),
  component: DeliveryNotes,
});

const NONE = "__none";

function DeliveryNotes() {
  const { deliveryNotes, clients, invoices, deleteDeliveryNote } = useStore();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/delivery-notes" });
  const [editing, setEditing] = useState<DeliveryNote | null | undefined>(undefined);
  const viewNote = deliveryNotes.find((d) => d.id === search.view) ?? null;

  useEffect(() => {
    if (search.fromPo || search.fromInvoice) setEditing(null);
  }, [search.fromPo, search.fromInvoice]);

  const closeEditor = () => { setEditing(undefined); navigate({ to: ".", search: {} }); };

  return (
    <div>
      <PageHeader title="Delivery Notes" description="Delivery notes linked to client purchase orders and invoices.">
        <Button onClick={() => setEditing(null)}><Plus className="h-4 w-4" /> New Delivery Note</Button>
      </PageHeader>
      <Card><CardContent className="p-0"><div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground"><tr>
            <th className="px-4 py-3 text-left">D/N No</th><th className="px-4 py-3 text-left">Date</th>
            <th className="px-4 py-3 text-left">Client / Project</th><th className="px-4 py-3 text-left">Location</th>
            <th className="px-4 py-3 text-left">PO / LPO</th><th className="px-4 py-3 text-left">Invoice</th><th className="px-4 py-3 text-right">Actions</th>
          </tr></thead>
          <tbody className="divide-y divide-border">
            {deliveryNotes.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">No delivery notes yet.</td></tr>}
            {deliveryNotes.map((d) => {
              const c = clients.find((x) => x.id === d.clientId);
              const inv = invoices.find((i) => i.id === d.invoiceId);
              return (
                <tr key={d.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono text-xs">{d.no}</td>
                  <td className="px-4 py-3">{d.date}</td>
                  <td className="px-4 py-3"><div className="font-medium">{c?.name}</div><div className="text-xs text-muted-foreground">{d.projectName}</div></td>
                  <td className="px-4 py-3 text-xs">{d.projectLocation || "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs">{d.poNo || "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs">{inv ? <Link to="/invoices" className="text-primary hover:underline">{inv.no}</Link> : "—"}</td>
                  <td className="px-4 py-3"><div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" title="Preview" onClick={() => navigate({ to: ".", search: { view: d.id } })}><Eye className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Edit" onClick={() => setEditing(d)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Delete" className="text-destructive" onClick={() => { deleteDeliveryNote(d.id); toast.success("Delivery note deleted"); }}><Trash2 className="h-4 w-4" /></Button>
                  </div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div></CardContent></Card>

      {editing !== undefined && <DnDialog note={editing} fromPo={search.fromPo} fromInvoice={search.fromInvoice} onClose={closeEditor} />}
      <DocumentDialog open={!!viewNote} onClose={() => navigate({ to: ".", search: {} })} initialLetterhead={viewNote?.prePrintedLetterhead}>
        {viewNote && <PrintDeliveryNote note={viewNote} />}
      </DocumentDialog>
    </div>
  );
}

function DnDialog({ note, fromPo, fromInvoice, onClose }: { note: DeliveryNote | null; fromPo?: string; fromInvoice?: string; onClose: () => void }) {
  const { clients, purchaseOrders, invoices, settings, saveDeliveryNote } = useStore();
  const srcInv = !note ? invoices.find((i) => i.id === fromInvoice) : undefined;
  const srcPo = !note ? (purchaseOrders.find((p) => p.id === fromPo) ?? (srcInv && purchaseOrders.find((p) => p.poNo === srcInv.lpoNo))) : undefined;
  const firstClient = clients.find((c) => c.id === (srcInv?.clientId ?? srcPo?.clientId)) ?? clients[0];

  const [clientId, setClientId] = useState(note?.clientId ?? firstClient?.id ?? "");
  const [contactPerson, setContactPerson] = useState(note?.contactPerson ?? srcInv?.contactPerson ?? firstClient?.contact ?? "");
  const [trnNo, setTrnNo] = useState(note?.trnNo ?? srcInv?.trnNo ?? firstClient?.trnNo ?? "");
  const [projectName, setProjectName] = useState(note?.projectName ?? srcInv?.projectName ?? srcPo?.projectName ?? "");
  const [projectLocation, setProjectLocation] = useState(note?.projectLocation ?? srcPo?.projectLocation ?? firstClient?.address ?? "");
  const [date, setDate] = useState(note?.date ?? new Date().toISOString().slice(0, 10));
  const [purchaseOrderId, setPurchaseOrderId] = useState(note?.purchaseOrderId ?? srcPo?.id ?? "");
  const [poNo, setPoNo] = useState(note?.poNo ?? srcPo?.poNo ?? srcInv?.lpoNo ?? "");
  const [poDate, setPoDate] = useState(note?.poDate ?? srcPo?.date ?? "");
  const [poValue, setPoValue] = useState(note?.poValue ?? srcPo?.value ?? srcInv?.lpoValue ?? 0);
  const [invoiceId, setInvoiceId] = useState(note?.invoiceId ?? srcInv?.id ?? "");
  const [notes, setNotes] = useState(note?.notes ?? "");
  const [prePrintedLetterhead, setPrePrintedLetterhead] = useState(note?.prePrintedLetterhead ?? false);
  const [items, setItems] = useState<DeliveryItem[]>(note?.items
    ?? srcInv?.items.map((i) => ({ description: i.description, qty: i.qty, unit: i.unit }))
    ?? srcPo?.items.map((i) => ({ ...i }))
    ?? [{ description: "", qty: 1, unit: "Pcs" }]);

  const pickClient = (id: string) => {
    setClientId(id);
    const c = clients.find((x) => x.id === id);
    if (c) { setContactPerson(c.contact); setTrnNo(c.trnNo); }
  };
  const pickPo = (id: string) => {
    if (id === NONE) { setPurchaseOrderId(""); return; }
    const po = purchaseOrders.find((p) => p.id === id);
    if (!po) return;
    setPurchaseOrderId(po.id); setPoNo(po.poNo); setPoDate(po.date); setPoValue(po.value);
    if (po.clientId !== clientId) pickClient(po.clientId);
    if (po.projectName) setProjectName(po.projectName);
    if (po.projectLocation) setProjectLocation(po.projectLocation);
    if (po.items.length && !items.some((i) => i.description.trim())) setItems(po.items.map((i) => ({ ...i })));
  };
  const pickInvoice = (id: string) => {
    if (id === NONE) { setInvoiceId(""); return; }
    const inv = invoices.find((i) => i.id === id);
    if (!inv) return;
    setInvoiceId(inv.id);
    if (inv.clientId !== clientId) pickClient(inv.clientId);
    if (!projectName) setProjectName(inv.projectName);
    if (!poNo && inv.lpoNo) { setPoNo(inv.lpoNo); setPoValue(inv.lpoValue); }
    if (!items.some((i) => i.description.trim())) setItems(inv.items.map((i) => ({ description: i.description, qty: i.qty, unit: i.unit })));
  };

  const save = () => {
    if (!clientId) { toast.error("Select a client"); return; }
    const clean = items.filter((i) => i.description.trim());
    if (!clean.length) { toast.error("Add at least one delivered item"); return; }
    saveDeliveryNote({
      clientId, contactPerson, trnNo, projectName, projectLocation, date, poNo, poDate, poValue,
      purchaseOrderId: purchaseOrderId || undefined, invoiceId: invoiceId || undefined,
      notes, prePrintedLetterhead, items: clean,
    }, note?.id);
    toast.success(note ? "Delivery note updated" : "Delivery note created");
    onClose();
  };

  const clientPos = purchaseOrders.filter((p) => p.clientId === clientId);
  const clientInvs = invoices.filter((i) => i.clientId === clientId);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Truck className="h-5 w-5 text-primary" />{note ? "Edit Delivery Note" : "New Delivery Note"}</DialogTitle>
          <DialogDescription>Client, purchase order and project details auto-fill and stay editable.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Client Name</Label>
            <Select value={clientId} onValueChange={pickClient}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1.5"><Label>Delivery Note Number</Label><Input readOnly className="bg-muted font-mono" value={note?.no ?? settings.nextDeliveryNoteNo ?? "DN-0001"} /></div>
          <div className="space-y-1.5"><Label>Contact Person</Label><Input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>TRN No</Label><Input value={trnNo} maxLength={16} onChange={(e) => setTrnNo(e.target.value.replace(/\D/g, ""))} /></div>
          <div className="space-y-1.5"><Label>Project Name</Label><Input value={projectName} onChange={(e) => setProjectName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Project Location</Label><Input value={projectLocation} onChange={(e) => setProjectLocation(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Linked Purchase Order</Label>
            <Select value={purchaseOrderId || NONE} onValueChange={pickPo}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value={NONE}>— None —</SelectItem>{clientPos.map((p) => <SelectItem key={p.id} value={p.id}>{p.poNo}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1.5"><Label>PO / LPO Number</Label><Input value={poNo} onChange={(e) => setPoNo(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>PO Date</Label><Input type="date" value={poDate} onChange={(e) => setPoDate(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>PO Value ({settings.currency})</Label><Input type="number" min={0} value={poValue} onChange={(e) => setPoValue(+e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Linked Invoice</Label>
            <Select value={invoiceId || NONE} onValueChange={pickInvoice}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value={NONE}>— None —</SelectItem>{clientInvs.map((i) => <SelectItem key={i.id} value={i.id}>{i.no} · {i.projectName}</SelectItem>)}</SelectContent></Select></div>
        </div>
        <ItemsEditor items={items} setItems={setItems} />
        <div className="space-y-1.5"><Label>Notes / Remarks</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium"><Checkbox checked={prePrintedLetterhead} onCheckedChange={(v) => setPrePrintedLetterhead(v === true)} />Print on pre-printed company letterhead</label>
        <DialogFooter><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save}>{note ? "Save Changes" : "Save Delivery Note"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
