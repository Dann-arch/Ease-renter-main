import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const BRAND = "EASE RENTER";
const BRAND_COLOR: [number, number, number] = [34, 87, 122]; // teal-ish

interface PdfOptions {
  title: string;
  subtitle?: string;
  filename: string;
  headers: string[];
  rows: (string | number)[][];
  summaryCards?: { label: string; value: string }[];
}

export function generatePdf({ title, subtitle, filename, headers, rows, summaryCards }: PdfOptions) {
  const doc = new jsPDF({ orientation: rows[0]?.length > 6 ? "landscape" : "portrait" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header bar
  doc.setFillColor(...BRAND_COLOR);
  doc.rect(0, 0, pageWidth, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text(BRAND, 14, 14);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(title, 14, 22);

  // Date
  doc.setTextColor(200, 220, 230);
  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toLocaleDateString("en-KE", { dateStyle: "long" })}`, pageWidth - 14, 14, { align: "right" });
  if (subtitle) {
    doc.text(subtitle, pageWidth - 14, 22, { align: "right" });
  }

  let startY = 36;

  // Summary cards
  if (summaryCards && summaryCards.length > 0) {
    const cardWidth = (pageWidth - 28 - (summaryCards.length - 1) * 6) / summaryCards.length;
    summaryCards.forEach((card, i) => {
      const x = 14 + i * (cardWidth + 6);
      doc.setFillColor(245, 247, 250);
      doc.roundedRect(x, startY, cardWidth, 20, 3, 3, "F");
      doc.setTextColor(100, 100, 100);
      doc.setFontSize(8);
      doc.text(card.label, x + 6, startY + 8);
      doc.setTextColor(30, 30, 30);
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text(card.value, x + 6, startY + 16);
      doc.setFont("helvetica", "normal");
    });
    startY += 28;
  }

  // Table
  autoTable(doc, {
    startY,
    head: [headers],
    body: rows.map((row) => row.map(String)),
    theme: "striped",
    headStyles: {
      fillColor: BRAND_COLOR,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 9,
    },
    bodyStyles: { fontSize: 8, textColor: [40, 40, 40] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    styles: { cellPadding: 4, overflow: "linebreak" },
    margin: { left: 14, right: 14 },
  });

  // Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageH = doc.internal.pageSize.getHeight();
    doc.setFontSize(7);
    doc.setTextColor(150, 150, 150);
    doc.text(`${BRAND} — Confidential`, 14, pageH - 8);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 14, pageH - 8, { align: "right" });
  }

  doc.save(`${filename}.pdf`);
}

// Convenience: format KES
export const fmtKES = (v: number) => `KES ${v.toLocaleString()}`;
