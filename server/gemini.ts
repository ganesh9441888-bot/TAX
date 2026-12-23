import { GoogleGenAI } from '@google/genai';
import type { FullTaxComparison } from '../src/lib/taxEngine.ts';
import { formatINR } from '../src/lib/formatters.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function buildTaxContextSummary(comp: FullTaxComparison, fullName: string): string {
  const topOpps = comp.opportunities
    .slice(0, 5)
    .map(
      (o) =>
        `- ${o.section} (${o.regimeScope}): current ${formatINR(o.currentAmount)}, cap ${o.maxEligibleAmount > 0 ? formatINR(o.maxEligibleAmount) : 'No fixed cap'}, unused ${formatINR(o.unusedHeadroom)}, potential tax saving Old ${formatINR(o.estimatedTaxSavingsOld)} / New ${formatINR(o.estimatedTaxSavingsNew)}`
    )
    .join('\n');

  return `
Taxpayer Name: ${fullName}
Financial Year: FY ${comp.financialYear} (${comp.assessmentYearLabel})
Legislation: ${comp.legislation}
Age Category: ${comp.profile.ageCategory}
Employment Type: ${comp.profile.employmentType}
Resident Status: ${comp.profile.isResident ? 'Resident' : 'Non-Resident'}

Income Summary:
- Gross Annual Salary (incl. allowances): ${formatINR(comp.newRegime.grossSalary)}
- Business / Freelance Income: ${formatINR(comp.newRegime.businessIncome)}
- Rental Income (Gross): ${formatINR(comp.income.rentalIncome)}
- Interest & Other Income: ${formatINR(comp.newRegime.interestAndOtherIncome)}
- Gross Income Before Exemptions: ${formatINR(comp.newRegime.grossIncomeBeforeExemptions)}

Old Tax Regime Result:
- HRA Exemption: ${formatINR(comp.oldRegime.hraExemption)}
- Standard Deduction: ${formatINR(comp.oldRegime.standardDeduction)}
- Net House Property Income: ${formatINR(comp.oldRegime.netHousePropertyIncome)}
- Gross Total Income: ${formatINR(comp.oldRegime.grossTotalIncome)}
- Chapter VI-A Deductions: ${formatINR(comp.oldRegime.totalChapterVIADeductions)}
- Taxable Income: ${formatINR(comp.oldRegime.taxableIncome)}
- Section 87A Rebate: ${formatINR(comp.oldRegime.rebate87A)}
- Surcharge: ${formatINR(comp.oldRegime.surcharge)}
- Health & Education Cess (4%): ${formatINR(comp.oldRegime.healthEducationCess)}
- Final Estimated Tax: ${formatINR(comp.oldRegime.totalTax)} (Effective Rate: ${comp.oldRegime.effectiveTaxRatePercent}%)

New Tax Regime Result (Default):
- Standard Deduction: ${formatINR(comp.newRegime.standardDeduction)}
- Employer NPS 80CCD(2): ${formatINR(comp.deductions.section80CCD2)}
- Gross Total Income: ${formatINR(comp.newRegime.grossTotalIncome)}
- Taxable Income: ${formatINR(comp.newRegime.taxableIncome)}
- Section 87A Rebate + Marginal Relief: ${formatINR(comp.newRegime.rebate87A + comp.newRegime.marginalRelief87A)}
- Surcharge: ${formatINR(comp.newRegime.surcharge)}
- Health & Education Cess (4%): ${formatINR(comp.newRegime.healthEducationCess)}
- Final Estimated Tax: ${formatINR(comp.newRegime.totalTax)} (Effective Rate: ${comp.newRegime.effectiveTaxRatePercent}%)

Recommended Regime: ${comp.recommendedRegime.toUpperCase()} Regime
Estimated Annual Savings: ${formatINR(comp.annualSavings)} (${formatINR(comp.monthlySavings)}/month)
Additional Deductions Needed for Old to Match New: ${comp.breakEvenDeductionsForOld !== null ? formatINR(comp.breakEvenDeductionsForOld) : 'N/A'}

Top Unused Optimization Opportunities:
${topOpps || 'All tracked deductions are fully utilized.'}
`.trim();
}

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  message: string;
}

export async function generateTaxAssistantReply(
  userMessage: string,
  history: ChatTurnInput[],
  comparison: FullTaxComparison,
  fullName: string
): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Please add your Gemini API key in Settings > Secrets to enable the AI Tax Assistant.'
    );
  }

  const taxContext = buildTaxContextSummary(comparison, fullName);

  const systemInstruction = `You are the AI Tax Assistant inside AI Smart Tax Planner & Optimizer, specializing in Indian individual income tax planning (Income Tax Department guidelines, Finance Acts, and the Income Tax Act, 2025).

RULES:
1. Always ground your calculations and comparisons strictly in the taxpayer's exact numbers provided below. Never invent slabs, rebate thresholds, or deduction caps.
2. Distinguish clearly between deductions valid under the Old Tax Regime (80C, 80CCD(1B), 80D, 80E, 80G, HRA, Section 24(b), 80TTA/80TTB) vs those valid under the New Tax Regime (Standard Deduction ₹75,000 and Employer NPS Section 80CCD(2) up to 14% of Basic + DA).
3. Use clear Indian Rupee formatting (₹1,50,000 / lakhs).
4. Write concise, structured, beginner-friendly explanations with clean bullet points or short headings. Avoid dense legal jargon unless explaining it simply.
5. Do not give definitive filing warranties; end every substantive answer with a brief 1-sentence disclaimer noting that this is educational tax-planning guidance and recommending verification with a qualified Chartered Accountant or official Income Tax Department portal.

CURRENT TAXPAYER SNAPSHOT:
${taxContext}`;

  // Build stateless multi-turn step replay (store: false so user financial queries are not retained server-side)
  const trimmedHistory = history.slice(-10);
  const inputSteps = [
    ...trimmedHistory.map((turn) =>
      turn.role === 'user'
        ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: turn.message }] }
        : { type: 'model_output' as const, content: [{ type: 'text' as const, text: turn.message }] }
    ),
    { type: 'user_input' as const, content: [{ type: 'text' as const, text: userMessage }] },
  ];

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: inputSteps,
    system_instruction: systemInstruction,
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The AI Tax Assistant returned an empty response. Please try asking again.');
  }
  return text;
}
