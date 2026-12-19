import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { invoiceSubtotal, invoiceTax, invoiceTotal, invoicePaid, invoiceOutstanding, type Invoice, type Settings } from "./store";
import { invoiceYearSummary, recordChunks, type InvoiceExportClients } from "./invoice-year-export";
import type { PdfTheme } from "./yearly-pdf";
import { chunkDocumentRows, visibleDocumentColumns } from "./typography-layout";

const amount = (value: number) => new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0);
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function generateInvoiceYearPdf(
  year: string,
  invoices: Invoice[],
  clients: InvoiceExportClients,
  settings: Settings,
  theme: PdfTheme,
  onProgress: (done: number, total: number) => void,
) {
  if (!invoices.length) throw new Error(`No invoices exist for ${year}.`);
  const summary = invoiceYearSummary(invoices);
  const names = new Map(clients.map((client) => [client.id, client]));
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  pdf.setProperties({ title: `Invoices ${year}`, author: settings.companyName, subject: `Combined invoice copy for ${year}` });
  onProgress(0, invoices.length);

  const companyHeader = (subtitle: string) => {
    pdf.setTextColor(theme.header);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(17);
    pdf.text(settings.companyName, 105, 15, { align: "center", maxWidth: 180 });
    pdf.setTextColor(theme.ink);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.text(settings.companyTagline, 105, 21, { align: "center", maxWidth: 180 });
    pdf.text(settings.companyAddress, 105, 26, { align: "center", maxWidth: 180 });
    pdf.text(`Phone: ${settings.companyPhone}  |  Email: ${settings.companyEmail}`, 105, 31, { align: "center", maxWidth: 180 });
    pdf.setFillColor(theme.banner);
    pdf.rect(12, 36, 186, 10, "F");
    pdf.setTextColor(theme.paper);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text(subtitle, 105, 42.5, { align: "center", maxWidth: 180 });
    pdf.setTextColor(theme.ink);
  };

  companyHeader(`INVOICE YEAR SUMMARY — ${year}`);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(`01 Jan – 31 Dec ${year}  |  Currency: ${settings.currency}  |  ${summary.count} invoices`, 12, 54);
  autoTable(pdf, {
    startY: 60,
    theme: "grid",
    head: [["YEAR SUMMARY", `AMOUNT (${settings.currency})`]],
    body: [
      ["Invoice count", String(summary.count)],
      ["Subtotal (excluding VAT)", amount(summary.subtotal)],
      ["Output VAT", amount(summary.vat)],
      ["Grand total (including VAT)", amount(summary.total)],
      ["Payments recorded on these invoices", amount(summary.paid)],
      ["Outstanding balance", amount(summary.outstanding)],
    ],
    styles: { font: "helvetica", fontSize: 10, cellPadding: 3, textColor: theme.ink, lineColor: theme.border },
    headStyles: { fillColor: theme.header, textColor: theme.paper, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 125 }, 1: { halign: "right" } },
    margin: { left: 12, right: 12 },
  });
  pdf.setFontSize(8);
  pdf.text("Each invoice follows on a new page. Payments are grouped by their invoice dates, not payment dates.", 12, 153, { maxWidth: 186 });
  await pause();

  let done = 0;
  for (const chunk of recordChunks(invoices, 10)) {
    for (const invoice of chunk) {
      const client = names.get(invoice.clientId);
      pdf.addPage();
      const subtitle = `TAX INVOICE — ${invoice.no}`;
      companyHeader(subtitle);

      autoTable(pdf, {
        startY: 51,
        theme: "plain",
        body: [
          ["Client Name:", client?.name ?? invoice.clientId, "Invoice No:", invoice.no],
          ["Contact Person:", invoice.contactPerson ?? client?.contact ?? "—", "Invoice Date:", invoice.date],
          ["TRN No:", invoice.trnNo ?? client?.trnNo ?? "—", "Due Date:", invoice.dueDate || "—"],
          ["Project Name:", invoice.projectName, "LPO Number:", invoice.lpoNo || "—"],
          ["LPO Value:", invoice.lpoValue ? amount(invoice.lpoValue) : "—", "", ""],
        ],
        styles: { font: "helvetica", fontSize: settings.documentLayout.fontSize * 0.75, cellPadding: 1.2, textColor: theme.ink, overflow: "linebreak" },
        columnStyles: {
          0: { cellWidth: 28, fontStyle: "bold", textColor: theme.header },
          1: { cellWidth: 70 },
          2: { cellWidth: 28, fontStyle: "bold", textColor: theme.header },
          3: { cellWidth: 60 },
        },
        margin: { left: 12, right: 12, top: 51, bottom: 18 },
        didDrawPage: () => companyHeader(subtitle),
      });
      const detailsTable = (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;

      const layout = settings.documentLayout;
      const columns = visibleDocumentColumns(layout, "invoice");
      const itemPages = chunkDocumentRows(invoice.items, layout.rowsPerPage);
      for (const [pageIndex, pageItems] of itemPages.entries()) {
        if (pageIndex > 0) pdf.addPage();
        if (columns.length) autoTable(pdf, {
          startY: pageIndex === 0 ? (detailsTable?.finalY ?? 82) + 4 : 53,
          theme: "grid",
          head: [columns.map((column) => column.label.toUpperCase())],
          body: pageItems.map((item, index) => columns.map((column) => {
            if (column.id === "itemNo") return String(pageIndex * layout.rowsPerPage + index + 1);
            if (column.id === "description") return item.description;
            if (column.id === "quantity") return String(item.qty);
            if (column.id === "unitPrice") return amount(item.unitPrice);
            if (column.id === "vatPercent") return `${invoice.taxRate}%`;
            if (column.id === "totalAmount") return amount(item.qty * item.unitPrice);
            return column.defaultValue || "—";
          })),
          styles: { font: "helvetica", fontSize: layout.fontSize * 0.75, cellPadding: { top: layout.rowDensity === "compact" ? 0.8 : layout.rowDensity === "relaxed" ? 2.6 : 1.6, bottom: layout.rowDensity === "compact" ? 0.8 : layout.rowDensity === "relaxed" ? 2.6 : 1.6, left: 2, right: 2 }, textColor: theme.ink, lineColor: theme.border, overflow: "linebreak" },
          headStyles: { fillColor: theme.header, textColor: theme.paper, fontStyle: "bold", fontSize: layout.fontSize * 0.75 * 0.85 },
          margin: { left: 12, right: 12, top: 51, bottom: 18 },
          rowPageBreak: "avoid",
          didDrawPage: () => companyHeader(subtitle),
        });
      }
      autoTable(pdf, {
        startY: ((pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 90) + 2,
        theme: "grid",
        body: [
          ["Subtotal:", amount(invoiceSubtotal(invoice))],
          [`VAT (${invoice.taxRate}%):`, amount(invoiceTax(invoice))],
          ["GRAND TOTAL:", amount(invoiceTotal(invoice))],
        ],
        styles: { font: "helvetica", fontSize: layout.fontSize * 0.75, cellPadding: 2, textColor: theme.ink, lineColor: theme.border },
        columnStyles: { 0: { fontStyle: "bold" }, 1: { halign: "right" } },
        margin: { left: 110, right: 12, top: 51, bottom: 18 },
        didDrawPage: () => companyHeader(subtitle),
      });

      let y = ((pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 90) + 7;
      const ensureSpace = (needed: number) => {
        if (y + needed <= 276) return;
        pdf.addPage();
        companyHeader(subtitle);
        y = 53;
      };
      if (invoice.notes) {
        const lines = pdf.splitTextToSize(invoice.notes, 180) as string[];
        ensureSpace(10 + lines.length * 4);
        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(theme.header);
        pdf.setFontSize(8);
        pdf.text("NOTES / REMARKS", 12, y);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(theme.ink);
        pdf.text(lines, 12, y + 5, { lineHeightFactor: 1.35 });
        y += 8 + lines.length * 4;
      }
      const bankLines = pdf.splitTextToSize(`${settings.bankDetails}\nTerms: Payment is due within 14 days of invoice date unless specified otherwise by contract.`, 180) as string[];
      ensureSpace(12 + bankLines.length * 4);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(theme.header);
      pdf.setFontSize(8);
      pdf.text("BANK PAYMENT DETAILS", 12, y);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(theme.ink);
      pdf.text(bankLines, 12, y + 5, { lineHeightFactor: 1.35 });
      y += 12 + bankLines.length * 4;
      ensureSpace(16);
      pdf.setDrawColor(theme.ink);
      pdf.line(24, y + 7, 82, y + 7);
      pdf.line(128, y + 7, 186, y + 7);
      pdf.setFontSize(7.5);
      pdf.text("Prepared By (Signature & Stamp)", 53, y + 11, { align: "center" });
      pdf.text("Received By (Name & Signature)", 157, y + 11, { align: "center" });
      pdf.text(`Paid: ${amount(invoicePaid(invoice))}  |  Outstanding: ${amount(invoiceOutstanding(invoice))}`, 12, 284, { maxWidth: 186 });

      done += 1;
      onProgress(done, invoices.length);
      await pause();
    }
  }

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(theme.ink);
    pdf.text(`${settings.companyName} | Invoices ${year} | ${settings.currency}`, 12, 291);
    pdf.text(`Page ${page} of ${pages}`, 198, 291, { align: "right" });
    if (page % 50 === 0) await pause();
  }
  await pause();
  return pdf.output("blob");
}
