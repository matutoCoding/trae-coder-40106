import { BillingRule, Contract, Channel, Bill, Reconciliation } from './types';
import dayjs from 'dayjs';

export function calculateBaseRent(rule: BillingRule, days: number): { rent: number; isShortTerm: boolean } {
  if (days <= 0) return { rent: 0, isShortTerm: false };

  if (days <= rule.shortTermDays) {
    const calculated = days * rule.dailyRate;
    return {
      rent: Math.max(calculated, rule.basePrice),
      isShortTerm: true
    };
  }

  const months = days / 30;
  const calculated = months * rule.basePrice;
  return {
    rent: Math.min(calculated, rule.capPrice),
    isShortTerm: false
  };
}

export function calculateWaterFee(rule: BillingRule, usage: number): number {
  return Math.max(0, usage) * rule.waterUnitPrice;
}

export function calculateElectricFee(rule: BillingRule, usage: number): number {
  return Math.max(0, usage) * rule.electricUnitPrice;
}

export function calculateCommissionRate(channel: Channel, totalContracts: number): number {
  const sorted = [...channel.tierRules].sort((a, b) => a.minContracts - b.minContracts);
  for (const tier of sorted) {
    if (totalContracts >= tier.minContracts && totalContracts <= tier.maxContracts) {
      return tier.commissionRate;
    }
  }
  return sorted.length > 0 ? sorted[sorted.length - 1].commissionRate : 0;
}

export function countMonthlyContracts(contracts: Contract[], channelId: string, month: string): number {
  return contracts.filter(c => {
    if (c.channelId !== channelId) return false;
    const signMonth = dayjs(c.signDate).format('YYYY-MM');
    return signMonth === month;
  }).length;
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

export interface GenerateBillParams {
  contract: Contract;
  rule: BillingRule;
  channel: Channel;
  monthlyContracts: number;
  billingMonth: string;
  waterEnd: number;
  electricEnd: number;
  prevBill?: Bill;
}

export function generateBill(params: GenerateBillParams): Bill {
  const { contract, rule, channel, monthlyContracts, billingMonth, waterEnd, electricEnd, prevBill } = params;

  const daysInPeriod = calculateDaysInPeriod(contract, billingMonth);
  const { rent: baseRent, isShortTerm } = calculateBaseRent(rule, daysInPeriod);

  const waterStart = prevBill ? prevBill.waterEnd : contract.waterStart;
  const electricStart = prevBill ? prevBill.electricEnd : contract.electricStart;
  const waterUsage = Math.max(0, waterEnd - waterStart);
  const electricUsage = Math.max(0, electricEnd - electricStart);

  const waterFee = calculateWaterFee(rule, waterUsage);
  const electricFee = calculateElectricFee(rule, electricUsage);
  const totalAmount = baseRent + waterFee + electricFee;

  const commissionRate = calculateCommissionRate(channel, monthlyContracts);
  const commissionAmount = totalAmount * commissionRate;
  const netIncome = totalAmount - commissionAmount;

  const dueDate = dayjs(billingMonth + '-01').add(10, 'day').format('YYYY-MM-DD');

  return {
    id: 'bill-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6),
    contractId: contract.id,
    tenantName: contract.tenantName,
    roomNumber: contract.roomNumber,
    billingMonth,
    baseRent: Math.round(baseRent * 100) / 100,
    waterFee: Math.round(waterFee * 100) / 100,
    electricFee: Math.round(electricFee * 100) / 100,
    totalAmount: Math.round(totalAmount * 100) / 100,
    commissionRate,
    commissionAmount: Math.round(commissionAmount * 100) / 100,
    netIncome: Math.round(netIncome * 100) / 100,
    waterUsage,
    electricUsage,
    waterEnd,
    electricEnd,
    daysInPeriod,
    isShortTerm,
    status: 'pending',
    dueDate,
    createdAt: new Date().toISOString()
  };
}

export function generateReconciliation(
  period: string,
  channel: Channel,
  bills: Bill[],
  contracts: Contract[]
): Reconciliation {
  const totalContracts = countMonthlyContracts(contracts, channel.id, period);
  const commissionRate = calculateCommissionRate(channel, totalContracts);

  const channelBills = bills.filter(b => b.billingMonth === period);
  const totalRent = channelBills.reduce((sum, b) => sum + b.totalAmount, 0);
  const commissionAmount = totalRent * commissionRate;
  const netIncome = totalRent - commissionAmount;

  return {
    id: 'rec-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6),
    period,
    channelId: channel.id,
    channelName: channel.name,
    totalContracts,
    totalRent: Math.round(totalRent * 100) / 100,
    commissionRate,
    commissionAmount: Math.round(commissionAmount * 100) / 100,
    netIncome: Math.round(netIncome * 100) / 100,
    bills: channelBills.map(b => b.id),
    status: 'draft',
    createdAt: new Date().toISOString()
  };
}

export function generateId(prefix: string): string {
  return prefix + '-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6);
}
