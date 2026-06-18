export interface BillingRule {
  id: string;
  name: string;
  description: string;
  basePrice: number;
  capPrice: number;
  shortTermDays: number;
  dailyRate: number;
  waterUnitPrice: number;
  electricUnitPrice: number;
  isActive: boolean;
  createdAt: string;
}

export interface TierRule {
  minContracts: number;
  maxContracts: number;
  commissionRate: number;
}

export interface Channel {
  id: string;
  name: string;
  contact: string;
  phone: string;
  tierRules: TierRule[];
  isActive: boolean;
  createdAt: string;
}

export interface Contract {
  id: string;
  tenantName: string;
  tenantPhone: string;
  roomNumber: string;
  ruleId: string;
  channelId: string;
  startDate: string;
  endDate: string;
  rentalDays: number;
  waterStart: number;
  electricStart: number;
  status: 'active' | 'ended' | 'terminated';
  signDate: string;
  createdAt: string;
}

export interface BillBreakdown {
  dailyCalculated: number;
  monthlyCalculated: number;
  basePriceProtection: number;
  capPriceIntercept: number;
  finalBaseRent: number;
  isShortTermByContract: boolean;
  isInRentalPeriod: boolean;
  tierMatched: string;
  contractTotalDays: number;
  periodDays: number;
  effectiveDaysInPeriod: number;
  prorateFactor: number;
  waterStartReading: number;
  waterEndReading: number;
  waterUsage: number;
  waterFee: number;
  electricStartReading: number;
  electricEndReading: number;
  electricUsage: number;
  electricFee: number;
  totalBeforeCommission: number;
  commissionRate: number;
  commissionAmount: number;
  finalNetIncome: number;
}

export interface Bill {
  id: string;
  contractId: string;
  tenantName: string;
  roomNumber: string;
  billingMonth: string;
  baseRent: number;
  waterFee: number;
  electricFee: number;
  totalAmount: number;
  commissionRate: number;
  commissionAmount: number;
  netIncome: number;
  waterUsage: number;
  electricUsage: number;
  waterEnd: number;
  electricEnd: number;
  daysInPeriod: number;
  isShortTerm: boolean;
  status: 'pending' | 'paid' | 'overdue' | 'voided';
  dueDate: string;
  paidDate?: string;
  createdAt: string;
  remark?: string;
  breakdown: BillBreakdown;
  voidedAt?: string;
  voidedReason?: string;
  replacedByBillId?: string;
  replacesBillId?: string;
  isRegenerated?: boolean;
}

export interface ReconciliationVariance {
  billsTotalRent: number;
  billsTotalCommission: number;
  billsTotalNet: number;
  billsBillCount: number;
  rentVariance: number;
  commissionVariance: number;
  netVariance: number;
  hasVariance: boolean;
  detail: Array<{
    billId: string;
    roomNumber: string;
    tenantName: string;
    billCommission: number;
    billNet: number;
    status: string;
  }>;
}

export interface Reconciliation {
  id: string;
  period: string;
  channelId: string;
  channelName: string;
  totalContracts: number;
  totalRent: number;
  commissionRate: number;
  commissionAmount: number;
  netIncome: number;
  bills: string[];
  status: 'draft' | 'confirmed' | 'settled';
  createdAt: string;
  confirmedAt?: string;
  settledAt?: string;
  variance?: ReconciliationVariance;
}

export interface AppData {
  billingRules: BillingRule[];
  channels: Channel[];
  contracts: Contract[];
  bills: Bill[];
  reconciliations: Reconciliation[];
}

export interface Window {
  rentalAPI: {
    readData: () => Promise<AppData>;
    writeData: (data: AppData) => Promise<boolean>;
    initSampleData: () => Promise<AppData>;
  };
}

declare global {
  interface Window {
    rentalAPI: {
      readData: () => Promise<AppData>;
      writeData: (data: AppData) => Promise<boolean>;
      initSampleData: () => Promise<AppData>;
    };
  }
}
