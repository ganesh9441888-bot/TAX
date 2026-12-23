import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { FullTaxComparison } from './taxEngine.ts';
import { formatDateTime } from './formatters.ts';

function inrAscii(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${new Intl.NumberFormat('en-IN').format(safe)}`;
}

export function downloadTaxReportPdf(
  comparison: FullTaxComparison,
  taxpayerName: string,
  reportTitle?: string,
  panMasked?: string
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const title = reportTitle || `Income Tax Report — FY ${comparison.financialYear}`;

  // Top Header Banner (Blue)
  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('AI Smart Tax Planner & Optimizer', 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`${title}  |  ${comparison.assessmentYearLabel}`, 14, 23);
  doc.setFontSize(8.5);
  doc.text(`Generated: ${formatDateTime(new Date().toISOString())}`, 14, 29);

  // Taxpayer Details
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Taxpayer Profile', 14, 45);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const ageMap: Record<string, string> = {
    below_60: 'Individual (Below 60 yrs)',
    senior_60_79: 'Senior Citizen (60–79 yrs)',
    super_senior_80_plus: 'Super Senior Citizen (80+ yrs)',
  };
  const empMap: Record<string, string> = {
    salaried_private: 'Salaried (Private Sector)',
    salaried_govt: 'Salaried (Government)',
    self_employed: 'Self-Employed / Business',
    pensioner: 'Pensioner',
  };

  autoTable(doc, {
    startY: 48,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 3, textColor: [30, 41, 59] },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    body: [
      ['Name', taxpayerName || 'Taxpayer', 'Financial Year', `FY ${comparison.financialYear}`],
      ['Category', ageMap[comparison.profile.ageCategory] || comparison.profile.ageCategory, 'Legislation', comparison.legislation],
      ['Employment', empMap[comparison.profile.employmentType] || comparison.profile.employmentType, 'PAN (Masked)', panMasked || 'Not provided'],
    ],
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 30 },
      2: { fontStyle: 'bold', cellWidth: 32 },
    },
    margin: { left: 14, right: 14 },
  });

  // Recommendation Highlight Box
  const afterProfileY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.roundedRect(14, afterProfileY, pageWidth - 28, 22, 2, 2, 'FD');
  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(
    `Recommended: ${comparison.recommendedRegime === 'new' ? 'New Tax Regime' : 'Old Tax Regime'}  —  Estimated Annual Savings: ${inrAscii(comparison.annualSavings)}`,
    18,
    afterProfileY + 8
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const splitExplanation = doc.splitTextToSize(comparison.explanation, pageWidth - 36);
  doc.text(splitExplanation.slice(0, 2), 18, afterProfileY + 14);

  // Side-by-Side Regime Comparison Table
  const compStartY = afterProfileY + 30;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Old vs New Tax Regime Comparison', 14, compStartY);

  autoTable(doc, {
    startY: compStartY + 3,
    theme: 'striped',
    head: [['Component', 'Old Tax Regime', 'New Tax Regime (Default)']],
    body: [
      ['Gross Annual Income (before exemptions)', inrAscii(comparison.oldRegime.grossIncomeBeforeExemptions), inrAscii(comparison.newRegime.grossIncomeBeforeExemptions)],
      ['HRA Exemption (u/s 10(13A))', inrAscii(comparison.oldRegime.hraExemption), inrAscii(0)],
      ['Standard Deduction', inrAscii(comparison.oldRegime.standardDeduction), inrAscii(comparison.newRegime.standardDeduction)],
      ['Net House Property Income / (Loss)', inrAscii(comparison.oldRegime.netHousePropertyIncome), inrAscii(comparison.newRegime.netHousePropertyIncome)],
      ['Gross Total Income', inrAscii(comparison.oldRegime.grossTotalIncome), inrAscii(comparison.newRegime.grossTotalIncome)],
      ['Chapter VI-A Deductions', inrAscii(comparison.oldRegime.totalChapterVIADeductions), inrAscii(comparison.newRegime.totalChapterVIADeductions)],
      ['Net Taxable Income (rounded u/s 288A)', inrAscii(comparison.oldRegime.taxableIncome), inrAscii(comparison.newRegime.taxableIncome)],
      ['Base Slab Tax', inrAscii(comparison.oldRegime.baseTax), inrAscii(comparison.newRegime.baseTax)],
      ['Less: Section 87A Rebate & Marginal Relief', inrAscii(comparison.oldRegime.rebate87A + comparison.oldRegime.marginalRelief87A), inrAscii(comparison.newRegime.rebate87A + comparison.newRegime.marginalRelief87A)],
      ['Surcharge (after marginal relief)', inrAscii(comparison.oldRegime.surcharge), inrAscii(comparison.newRegime.surcharge)],
      ['Health & Education Cess (4%)', inrAscii(comparison.oldRegime.healthEducationCess), inrAscii(comparison.newRegime.healthEducationCess)],
      ['Final Estimated Tax Liability (u/s 288B)', inrAscii(comparison.oldRegime.totalTax), inrAscii(comparison.newRegime.totalTax)],
      ['Effective Tax Rate', `${comparison.oldRegime.effectiveTaxRatePercent}%`, `${comparison.newRegime.effectiveTaxRatePercent}%`],
      ['Estimated Monthly TDS', inrAscii(comparison.oldRegime.monthlyTaxEstimate), inrAscii(comparison.newRegime.monthlyTaxEstimate)],
    ],
    headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontSize: 9 },
    styles: { fontSize: 8.8, cellPadding: 2.6, textColor: [30, 41, 59] },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.row.index === 11) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [219, 234, 254];
      }
    },
    margin: { left: 14, right: 14 },
  });

  // Page 2: Deductions & Optimization Recommendations
  doc.addPage();
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Deduction Breakdown & Tax Optimization — FY ${comparison.financialYear}`, 14, 11.5);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Deduction Utilization Summary', 14, 29);

  autoTable(doc, {
    startY: 32,
    theme: 'grid',
    head: [['Section', 'Description', 'Claimed', 'Old Eligible', 'New Eligible']],
    body: comparison.oldRegime.deductionItems.map((item) => {
      const newItem = comparison.newRegime.deductionItems.find((n) => n.code === item.code);
      return [
        item.code,
        item.title,
        inrAscii(item.claimed),
        inrAscii(item.eligible),
        inrAscii(newItem?.eligible ?? 0),
      ];
    }),
    headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: [30, 41, 59] },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  const optStartY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Personalized Tax-Saving Opportunities', 14, optStartY);

  autoTable(doc, {
    startY: optStartY + 3,
    theme: 'striped',
    head: [['Section', 'Regime Scope', 'Unused Headroom', 'Est. Saving (Old)', 'Est. Saving (New)']],
    body: comparison.opportunities.slice(0, 8).map((o) => [
      o.section,
      o.regimeScope,
      o.maxEligibleAmount > 0 ? inrAscii(o.unusedHeadroom) : 'Variable',
      inrAscii(o.estimatedTaxSavingsOld),
      inrAscii(o.estimatedTaxSavingsNew),
    ]),
    headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: [30, 41, 59] },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  // Slab Breakdown Side-by-Side (New Regime)
  const slabStartY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('New Tax Regime Slab-by-Slab Breakdown', 14, slabStartY);

  autoTable(doc, {
    startY: slabStartY + 3,
    theme: 'grid',
    head: [['Income Slab', 'Tax Rate', 'Taxable Amount in Slab', 'Tax in Slab']],
    body: comparison.newRegime.slabBreakup.map((s) => [
      s.label.replace('₹', 'Rs. '),
      `${s.ratePercent}%`,
      inrAscii(s.taxableAmount),
      inrAscii(s.taxAmount),
    ]),
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 2.6, textColor: [30, 41, 59] },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
    },
    margin: { left: 14, right: 14 },
  });

  // Disclaimer Footer on both pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Disclaimer: This estimate is for informational tax-planning purposes based on official Income Tax Department rules. Consult a qualified Chartered Accountant before filing ITR.',
      14,
      286,
      { maxWidth: pageWidth - 40 }
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 14, 288, { align: 'right' });
  }

  const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  doc.save(`${safeName || 'tax-report'}.pdf`);
}
