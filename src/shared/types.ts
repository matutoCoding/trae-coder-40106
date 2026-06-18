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
  basePriceBaseline: number;
  capPriceBaseline: number;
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

export type VarianceDetailType = 'normal' | 'voided' | 'regen_not_included' | 'amount_mismatch' | 'not_in_statement';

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
    billRent: number;
    billCommission: number;
    billNet: number;
    status: string;
    type: VarianceDetailType;
    note?: string;
  }>;
  voidedCount: number;
  regenNotIncludedCount: number;
  regenNotIncludedBills: Array<{
    billId: string;
    roomNumber: string;
    tenantName: string;
    totalAmount: number;
    commissionAmount: number;
    replacesBillId?: string;
  }>;
  itemized?: ItemizedVarianceResult;
}

export type BillMatchStatus = 'matched' | 'only_in_bills' | 'only_in_statement' | 'amount_mismatch' | 'voided_excluded';

export interface BillMatchRow {
  key: string;
  roomNumber?: string;
  tenantName?: string;
  billId?: string;
  billRent: number;
  billCommission: number;
  billNet: number;
  statementRent?: number;
  statementCommission?: number;
  statementNet?: number;
  rentDiff: number;
  commissionDiff: number;
  netDiff: number;
  status: BillMatchStatus;
  remark?: string;
}

export interface ItemizedVarianceResult {
  rows: BillMatchRow[];
  matchedCount: number;
  onlyInBillsCount: number;
  onlyInStatementCount: number;
  amountMismatchCount: number;
  voidedExcludedCount: number;
  summary: {
    billRentTotal: number;
    billCommissionTotal: number;
    billNetTotal: number;
    statementRentTotal: number;
    statementCommissionTotal: number;
    statementNetTotal: number;
    rentDiffTotal: number;
    commissionDiffTotal: number;
    netDiffTotal: number;
  };
}

export interface StatementAttachment {
  attachmentNo: string;
  sourceFileName: string;
  uploadedAt: string;
  uploadedBy?: string;
}

export interface StatementDetailRow {
  key: string;
  roomNumber?: string;
  tenantName?: string;
  statementRent: number;
  statementCommission: number;
  statementNet: number;
  remark?: string;
}

export interface ReconciliationAdjustment {
  id: string;
  type: 'add_bill' | 'remove_bill' | 'statement_correction';
  description: string;
  rentChange: number;
  commissionChange: number;
  netChange: number;
  billId?: string;
  createdAt: string;
  operator?: string;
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
  statementRent?: number;
  statementCommission?: number;
  statementNet?: number;
  statementRemark?: string;
  statementEnteredAt?: string;
  adjustments?: ReconciliationAdjustment[];
  isStatementEntered?: boolean;
  statementAttachment?: StatementAttachment;
  settlementId?: string;
  statementDetailRows?: StatementDetailRow[];
}

export interface Settlement {
  id: string;
  reconciliationId: string;
  period: string;
  channelId: string;
  channelName: string;
  statementRent: number;
  statementCommission: number;
  statementNet: number;
  billsRent: number;
  billsCommission: number;
  billsNet: number;
  adjustmentsRent: number;
  adjustmentsCommission: number;
  adjustmentsNet: number;
  finalRent: number;
  finalCommission: number;
  finalNet: number;
  finalSettleAmount: number;
  billCount: number;
  validBillCount: number;
  adjustmentCount: number;
  status: 'generated' | 'settled';
  createdAt: string;
  settledAt?: string;
  remark?: string;
  statementAttachment?: StatementAttachment;
}

export interface AppData {
  billingRules: BillingRule[];
  channels: Channel[];
  contracts: Contract[];
  bills: Bill[];
  reconciliations: Reconciliation[];
  settlements: Settlement[];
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
