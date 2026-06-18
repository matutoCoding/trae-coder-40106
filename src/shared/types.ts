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
  status: 'pending' | 'paid' | 'overdue';
  dueDate: string;
  paidDate?: string;
  createdAt: string;
  remark?: string;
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
