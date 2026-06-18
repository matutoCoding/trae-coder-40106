import { BillingRule, Contract, Channel, Bill, Reconciliation, BillBreakdown, ReconciliationVariance } from './types';
import dayjs from 'dayjs';

export interface TrialCalcResult {
  canGenerate: boolean;
  reason?: string;
  breakdown?: BillBreakdown;
  baseRent: number;
  waterFee: number;
  electricFee: number;
  totalAmount: number;
  commissionRate: number;
  commissionAmount: number;
  netIncome: number;
  daysInPeriod: number;
  isShortTerm: boolean;
  waterUsage: number;
  electricUsage: number;
  waterStart: number;
  electricStart: number;
}

export function isContractInMonth(contract: Contract, billingMonth: string): boolean {
  const monthStart = dayjs(billingMonth + '-01');
  const monthEnd = monthStart.endOf('month');
  const contractStart = dayjs(contract.startDate);
  const contractEnd = dayjs(contract.endDate);

  return !(contractEnd.isBefore(monthStart) || contractStart.isAfter(monthEnd));
}

export function calculateDaysInPeriod(contract: Contract, billingMonth: string): number {
  const monthStart = dayjs(billingMonth + '-01');
  const monthEnd = monthStart.endOf('month');
  const contractStart = dayjs(contract.startDate);
  const contractEnd = dayjs(contract.endDate);

  const actualStart = contractStart.isAfter(monthStart) ? contractStart : monthStart;
  const actualEnd = contractEnd.isBefore(monthEnd) ? contractEnd : monthEnd;

  if (actualStart.isAfter(actualEnd)) return 0;

  return actualEnd.diff(actualStart, 'day') + 1;
}

export function calculateBaseRentWithBreakdown(
  rule: BillingRule,
  contract: Contract,
  billingMonth: string
): {
    rent: number;
    isShortTerm: boolean;
    dailyCalculated: number;
    monthlyCalculated: number;
    basePriceProtection: number;
    capPriceIntercept: number;
    effectiveDays: number;
    prorateFactor: number;
    contractTotalDays: number;
    periodDays: number;
    isShortTermByContract: boolean;
    basePriceBaseline: number;
    capPriceBaseline: number;
  } {
  const periodDays = calculateDaysInPeriod(contract, billingMonth);
  const contractTotalDays = contract.rentalDays;

  const isShortTermByContract = contractTotalDays <= rule.shortTermDays;
  const monthStart = dayjs(billingMonth + '-01');
  const daysInMonth = monthStart.daysInMonth();

  const prorateFactor = daysInMonth > 0 ? periodDays / daysInMonth : 0;
  const basePriceBaseline = Math.round(rule.basePrice * prorateFactor * 100) / 100;
  const capPriceBaseline = Math.round(rule.capPrice * prorateFactor * 100) / 100;

  if (periodDays <= 0) {
    return {
      rent: 0,
      isShortTerm: isShortTermByContract,
      dailyCalculated: 0,
      monthlyCalculated: 0,
      basePriceProtection: 0,
      capPriceIntercept: 0,
      effectiveDays: 0,
      prorateFactor: 0,
      contractTotalDays,
      periodDays: 0,
      isShortTermByContract,
      basePriceBaseline: 0,
      capPriceBaseline: 0
    };
  }

  let finalRent = 0;
  let dailyCalculated = 0;
  let monthlyCalculated = 0;
  let basePriceProtection = 0;
  let capPriceIntercept = 0;

  if (isShortTermByContract) {
    dailyCalculated = periodDays * rule.dailyRate;
    finalRent = Math.max(dailyCalculated, basePriceBaseline);
    basePriceProtection = Math.max(0, finalRent - dailyCalculated);
  } else {
    monthlyCalculated = rule.basePrice * prorateFactor;
    finalRent = Math.min(monthlyCalculated, capPriceBaseline);
    capPriceIntercept = Math.max(0, monthlyCalculated - finalRent);
  }

  return {
    rent: Math.round(finalRent * 100) / 100,
    isShortTerm: isShortTermByContract,
    dailyCalculated: Math.round(dailyCalculated * 100) / 100,
    monthlyCalculated: Math.round(monthlyCalculated * 100) / 100,
    basePriceProtection: Math.round(basePriceProtection * 100) / 100,
    capPriceIntercept: Math.round(capPriceIntercept * 100) / 100,
    effectiveDays: periodDays,
    prorateFactor: Math.round(prorateFactor * 10000) / 10000,
    contractTotalDays,
    periodDays,
    isShortTermByContract,
    basePriceBaseline,
    capPriceBaseline
  };
}

export function calculateWaterFee(rule: BillingRule, usage: number): number {
  return Math.round(Math.max(0, usage) * rule.waterUnitPrice * 100) / 100;
}

export function calculateElectricFee(rule: BillingRule, usage: number): number {
  return Math.round(Math.max(0, usage) * rule.electricUnitPrice * 100) / 100;
}

export function calculateCommissionRate(channel: Channel, totalContracts: number): {
  rate: number;
  matchedTier: string;
} {
  const sorted = [...channel.tierRules].sort((a, b) => a.minContracts - b.minContracts);
  for (const tier of sorted) {
    if (totalContracts >= tier.minContracts && totalContracts <= tier.maxContracts) {
      return {
        rate: tier.commissionRate,
        matchedTier: `${tier.minContracts}~${tier.maxContracts === 9999 ? '∞' : tier.maxContracts}单`
      };
    }
  }
  if (sorted.length > 0) {
    const last = sorted[sorted.length - 1];
    return {
      rate: last.commissionRate,
      matchedTier: `${last.minContracts}~${last.maxContracts === 9999 ? '∞' : last.maxContracts}单`
    };
  }
  return { rate: 0, matchedTier: '无阶梯' };
}

export function countMonthlyContracts(contracts: Contract[], channelId: string, month: string): number {
  return contracts.filter(c => {
    if (c.channelId !== channelId) return false;
    const signMonth = dayjs(c.signDate).format('YYYY-MM');
    return signMonth === month;
  }).length;
}

export function trialCalculate(params: {
  contract: Contract;
  rule: BillingRule;
  channel: Channel;
  monthlyContracts: number;
  billingMonth: string;
  waterEnd: number;
  electricEnd: number;
  prevBill?: Bill;
}): TrialCalcResult {
  const { contract, rule, channel, monthlyContracts, billingMonth, waterEnd, electricEnd, prevBill } = params;

  if (!isContractInMonth(contract, billingMonth)) {
    const effectiveDays = calculateDaysInPeriod(contract, billingMonth);
    return {
      canGenerate: false,
      reason: `账期 ${billingMonth} 不在合同租期内（${contract.startDate} ~ ${contract.endDate}），有效天数为 ${effectiveDays} 天`,
      baseRent: 0,
      waterFee: 0,
      electricFee: 0,
      totalAmount: 0,
      commissionRate: 0,
      commissionAmount: 0,
      netIncome: 0,
      daysInPeriod: 0,
      isShortTerm: contract.rentalDays <= rule.shortTermDays,
      waterUsage: 0,
      electricUsage: 0,
      waterStart: prevBill ? prevBill.waterEnd : contract.waterStart,
      electricStart: prevBill ? prevBill.electricEnd : contract.electricStart
    };
  }

  const rentCalc = calculateBaseRentWithBreakdown(rule, contract, billingMonth);
  const waterStart = prevBill ? prevBill.waterEnd : contract.waterStart;
  const electricStart = prevBill ? prevBill.electricEnd : contract.electricStart;
  const waterUsage = Math.max(0, waterEnd - waterStart);
  const electricUsage = Math.max(0, electricEnd - electricStart);

  const waterFee = calculateWaterFee(rule, waterUsage);
  const electricFee = calculateElectricFee(rule, electricUsage);
  const totalBeforeCommission = rentCalc.rent + waterFee + electricFee;

  const { rate: commissionRate, matchedTier } = calculateCommissionRate(channel, monthlyContracts);
  const commissionAmount = Math.round(totalBeforeCommission * commissionRate * 100) / 100;
  const netIncome = Math.round((totalBeforeCommission - commissionAmount) * 100) / 100;

  const breakdown: BillBreakdown = {
    dailyCalculated: rentCalc.dailyCalculated,
    monthlyCalculated: rentCalc.monthlyCalculated,
    basePriceProtection: rentCalc.basePriceProtection,
    capPriceIntercept: rentCalc.capPriceIntercept,
    finalBaseRent: rentCalc.rent,
    basePriceBaseline: rentCalc.basePriceBaseline,
    capPriceBaseline: rentCalc.capPriceBaseline,
    isShortTermByContract: rentCalc.isShortTermByContract,
    isInRentalPeriod: true,
    tierMatched: matchedTier,
    contractTotalDays: rentCalc.contractTotalDays,
    periodDays: dayjs(billingMonth + '-01').daysInMonth(),
    effectiveDaysInPeriod: rentCalc.effectiveDays,
    prorateFactor: rentCalc.prorateFactor,
    waterStartReading: waterStart,
    waterEndReading: waterEnd,
    waterUsage,
    waterFee,
    electricStartReading: electricStart,
    electricEndReading: electricEnd,
    electricUsage,
    electricFee,
    totalBeforeCommission: Math.round(totalBeforeCommission * 100) / 100,
    commissionRate,
    commissionAmount,
    finalNetIncome: netIncome
  };

  return {
    canGenerate: true,
    breakdown,
    baseRent: rentCalc.rent,
    waterFee,
    electricFee,
    totalAmount: breakdown.totalBeforeCommission,
    commissionRate,
    commissionAmount,
    netIncome,
    daysInPeriod: rentCalc.effectiveDays,
    isShortTerm: rentCalc.isShortTerm,
    waterUsage,
    electricUsage,
    waterStart,
    electricStart
  };
}

export interface GenerateBillParams {
  contract: Contract;
  rule: BillingRule;
  channel: Channel;
  monthlyContracts: number;
  billingMonth: string;
  waterEnd: number;
  electricEnd: number;
  prevBill?: Bill;
  replacesBillId?: string;
  isRegenerated?: boolean;
}

export function generateBill(params: GenerateBillParams): Bill | null {
  const trial = trialCalculate({
    contract: params.contract,
    rule: params.rule,
    channel: params.channel,
    monthlyContracts: params.monthlyContracts,
    billingMonth: params.billingMonth,
    waterEnd: params.waterEnd,
    electricEnd: params.electricEnd,
    prevBill: params.prevBill
  });

  if (!trial.canGenerate || !trial.breakdown) {
    return null;
  }

  const dueDate = dayjs(params.billingMonth + '-01').add(10, 'day').format('YYYY-MM-DD');

  return {
    id: generateId('bill'),
    contractId: params.contract.id,
    tenantName: params.contract.tenantName,
    roomNumber: params.contract.roomNumber,
    billingMonth: params.billingMonth,
    baseRent: trial.baseRent,
    waterFee: trial.waterFee,
    electricFee: trial.electricFee,
    totalAmount: trial.totalAmount,
    commissionRate: trial.commissionRate,
    commissionAmount: trial.commissionAmount,
    netIncome: trial.netIncome,
    waterUsage: trial.waterUsage,
    electricUsage: trial.electricUsage,
    waterEnd: params.waterEnd,
    electricEnd: params.electricEnd,
    daysInPeriod: trial.daysInPeriod,
    isShortTerm: trial.isShortTerm,
    status: 'pending',
    dueDate,
    createdAt: new Date().toISOString(),
    breakdown: trial.breakdown,
    replacesBillId: params.replacesBillId,
    isRegenerated: params.isRegenerated || false
  };
}

export function calculateReconciliationVariance(
  reconciliation: Reconciliation,
  allBills: Bill[]
): ReconciliationVariance {
  const allRelatedBills = allBills.filter(b => reconciliation.bills.includes(b.id));
  const validBills = allRelatedBills.filter(b => b.status !== 'voided');
  const voidedBills = allRelatedBills.filter(b => b.status === 'voided');

  const billsTotalRent = validBills.reduce((s, b) => s + b.totalAmount, 0);
  const billsTotalCommission = validBills.reduce((s, b) => s + b.commissionAmount, 0);
  const billsTotalNet = validBills.reduce((s, b) => s + b.netIncome, 0);

  const regenNotIncludedBills: Array<{
    billId: string;
    roomNumber: string;
    tenantName: string;
    totalAmount: number;
    commissionAmount: number;
    replacesBillId?: string;
  }> = [];

  for (const voided of voidedBills) {
    if (voided.replacedByBillId) {
      const replacement = allBills.find(b => b.id === voided.replacedByBillId);
      if (replacement && replacement.status !== 'voided' && !reconciliation.bills.includes(replacement.id)) {
        regenNotIncludedBills.push({
          billId: replacement.id,
          roomNumber: replacement.roomNumber,
          tenantName: replacement.tenantName,
          totalAmount: replacement.totalAmount,
          commissionAmount: replacement.commissionAmount,
          replacesBillId: replacement.replacesBillId
        });
      }
    }
  }

  const statementRent = reconciliation.isStatementEntered && reconciliation.statementRent !== undefined
    ? reconciliation.statementRent
    : reconciliation.totalRent;
  const statementCommission = reconciliation.isStatementEntered && reconciliation.statementCommission !== undefined
    ? reconciliation.statementCommission
    : reconciliation.commissionAmount;
  const statementNet = reconciliation.isStatementEntered && reconciliation.statementNet !== undefined
    ? reconciliation.statementNet
    : reconciliation.netIncome;

  const detail: ReconciliationVariance['detail'] = [
    ...validBills.map(b => ({
      billId: b.id,
      roomNumber: b.roomNumber,
      tenantName: b.tenantName,
      billRent: b.totalAmount,
      billCommission: b.commissionAmount,
      billNet: b.netIncome,
      status: b.status,
      type: 'normal' as const,
      note: b.isRegenerated ? '重算账单' : undefined
    })),
    ...voidedBills.map(b => ({
      billId: b.id,
      roomNumber: b.roomNumber,
      tenantName: b.tenantName,
      billRent: b.totalAmount,
      billCommission: b.commissionAmount,
      billNet: b.netIncome,
      status: b.status,
      type: 'voided' as const,
      note: b.voidedReason || '已作废'
    }))
  ];

  const rentVariance = Math.round((statementRent - billsTotalRent) * 100) / 100;
  const commissionVariance = Math.round((statementCommission - billsTotalCommission) * 100) / 100;
  const netVariance = Math.round((statementNet - billsTotalNet) * 100) / 100;

  return {
    billsTotalRent: Math.round(billsTotalRent * 100) / 100,
    billsTotalCommission: Math.round(billsTotalCommission * 100) / 100,
    billsTotalNet: Math.round(billsTotalNet * 100) / 100,
    billsBillCount: validBills.length,
    rentVariance,
    commissionVariance,
    netVariance,
    hasVariance: Math.abs(rentVariance) > 0.01 || Math.abs(commissionVariance) > 0.01 || Math.abs(netVariance) > 0.01 || voidedBills.length > 0 || regenNotIncludedBills.length > 0,
    detail,
    voidedCount: voidedBills.length,
    regenNotIncludedCount: regenNotIncludedBills.length,
    regenNotIncludedBills
  };
}

export function generateReconciliation(
  period: string,
  channel: Channel,
  bills: Bill[],
  contracts: Contract[],
  allBills?: Bill[]
): Reconciliation {
  const totalContracts = countMonthlyContracts(contracts, channel.id, period);
  const { rate: commissionRate } = calculateCommissionRate(channel, totalContracts);

  const channelBills = bills.filter(
    b => b.billingMonth === period && b.status !== 'voided'
  );

  const relatedContracts = contracts.filter(c => c.channelId === channel.id);
  const periodChannelBills = allBills
    ? allBills.filter(b => {
      const contract = relatedContracts.find(c => c.id === b.contractId);
      return contract && b.billingMonth === period && b.status !== 'voided';
    })
    : channelBills;

  const totalRent = periodChannelBills.reduce((sum, b) => sum + b.totalAmount, 0);
  const commissionAmount = periodChannelBills.reduce((sum, b) => sum + b.commissionAmount, 0);
  const netIncome = periodChannelBills.reduce((sum, b) => sum + b.netIncome, 0);

  const rec: Reconciliation = {
    id: generateId('rec'),
    period,
    channelId: channel.id,
    channelName: channel.name,
    totalContracts,
    totalRent: Math.round(totalRent * 100) / 100,
    commissionRate,
    commissionAmount: Math.round(commissionAmount * 100) / 100,
    netIncome: Math.round(netIncome * 100) / 100,
    bills: periodChannelBills.map(b => b.id),
    status: 'draft',
    createdAt: new Date().toISOString()
  };

  rec.variance = calculateReconciliationVariance(rec, periodChannelBills);

  return rec;
}

export function generateId(prefix: string): string {
  return prefix + '-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6);
}
