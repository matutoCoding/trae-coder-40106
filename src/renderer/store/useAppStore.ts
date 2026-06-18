import { create } from 'zustand';
import { AppData, BillingRule, Channel, Contract, Bill, Reconciliation } from '@/shared/types';
import { generateId } from '@/shared/billingService';

interface AppState {
  data: AppData;
  loaded: boolean;
  loadData: () => Promise<void>;
  saveData: () => Promise<void>;
  initSample: () => Promise<void>;
  addBillingRule: (rule: Omit<BillingRule, 'id' | 'createdAt'>) => void;
  updateBillingRule: (id: string, rule: Partial<BillingRule>) => void;
  deleteBillingRule: (id: string) => void;
  addChannel: (channel: Omit<Channel, 'id' | 'createdAt'>) => void;
  updateChannel: (id: string, channel: Partial<Channel>) => void;
  deleteChannel: (id: string) => void;
  addContract: (contract: Omit<Contract, 'id' | 'createdAt'>) => void;
  updateContract: (id: string, contract: Partial<Contract>) => void;
  deleteContract: (id: string) => void;
  addBill: (bill: Omit<Bill, 'id' | 'createdAt'>) => void;
  updateBill: (id: string, bill: Partial<Bill>) => void;
  deleteBill: (id: string) => void;
  addReconciliation: (rec: Omit<Reconciliation, 'id' | 'createdAt'>) => void;
  updateReconciliation: (id: string, rec: Partial<Reconciliation>) => void;
  deleteReconciliation: (id: string) => void;
  addBills: (bills: Omit<Bill, 'id' | 'createdAt'>[]) => void;
  addReconciliations: (recs: Omit<Reconciliation, 'id' | 'createdAt'>[]) => void;
  voidBill: (id: string, reason: string, newBillId?: string) => void;
  voidAndRegenerateBill: (oldBillId: string, reason: string, newBill: Omit<Bill, 'id' | 'createdAt'>) => string;
  refreshReconciliationVariance: (id: string) => void;
}

const initialData: AppData = {
  billingRules: [],
  channels: [],
  contracts: [],
  bills: [],
  reconciliations: []
};

export const useAppStore = create<AppState>((set, get) => ({
  data: initialData,
  loaded: false,

  loadData: async () => {
    if (window.rentalAPI && window.rentalAPI.readData) {
      const data = await window.rentalAPI.readData();
      set({ data, loaded: true });
    } else {
      set({ loaded: true });
    }
  },

  saveData: async () => {
    if (window.rentalAPI && window.rentalAPI.writeData) {
      await window.rentalAPI.writeData(get().data);
    }
  },

  initSample: async () => {
    if (window.rentalAPI && window.rentalAPI.initSampleData) {
      const data = await window.rentalAPI.initSampleData();
      set({ data });
    }
  },

  addBillingRule: (rule) => {
    const newRule: BillingRule = {
      ...rule,
      id: generateId('rule'),
      createdAt: new Date().toISOString()
    };
    set((state) => ({
      data: {
        ...state.data,
        billingRules: [...state.data.billingRules, newRule]
      }
    }));
    get().saveData();
  },

  updateBillingRule: (id, rule) => {
    set((state) => ({
      data: {
        ...state.data,
        billingRules: state.data.billingRules.map((r) =>
          r.id === id ? { ...r, ...rule } : r
        )
      }
    }));
    get().saveData();
  },

  deleteBillingRule: (id) => {
    set((state) => ({
      data: {
        ...state.data,
        billingRules: state.data.billingRules.filter((r) => r.id !== id)
      }
    }));
    get().saveData();
  },

  addChannel: (channel) => {
    const newChannel: Channel = {
      ...channel,
      id: generateId('channel'),
      createdAt: new Date().toISOString()
    };
    set((state) => ({
      data: {
        ...state.data,
        channels: [...state.data.channels, newChannel]
      }
    }));
    get().saveData();
  },

  updateChannel: (id, channel) => {
    set((state) => ({
      data: {
        ...state.data,
        channels: state.data.channels.map((c) =>
          c.id === id ? { ...c, ...channel } : c
        )
      }
    }));
    get().saveData();
  },

  deleteChannel: (id) => {
    set((state) => ({
      data: {
        ...state.data,
        channels: state.data.channels.filter((c) => c.id !== id)
      }
    }));
    get().saveData();
  },

  addContract: (contract) => {
    const newContract: Contract = {
      ...contract,
      id: generateId('contract'),
      createdAt: new Date().toISOString()
    };
    set((state) => ({
      data: {
        ...state.data,
        contracts: [...state.data.contracts, newContract]
      }
    }));
    get().saveData();
  },

  updateContract: (id, contract) => {
    set((state) => ({
      data: {
        ...state.data,
        contracts: state.data.contracts.map((c) =>
          c.id === id ? { ...c, ...contract } : c
        )
      }
    }));
    get().saveData();
  },

  deleteContract: (id) => {
    set((state) => ({
      data: {
        ...state.data,
        contracts: state.data.contracts.filter((c) => c.id !== id)
      }
    }));
    get().saveData();
  },

  addBill: (bill) => {
    const newBill: Bill = {
      ...bill,
      id: generateId('bill'),
      createdAt: new Date().toISOString()
    };
    set((state) => ({
      data: {
        ...state.data,
        bills: [...state.data.bills, newBill]
      }
    }));
    get().saveData();
  },

  addBills: (bills) => {
    const newBills: Bill[] = bills.map((b) => ({
      ...b,
      id: generateId('bill'),
      createdAt: new Date().toISOString()
    }));
    set((state) => ({
      data: {
        ...state.data,
        bills: [...state.data.bills, ...newBills]
      }
    }));
    get().saveData();
  },

  updateBill: (id, bill) => {
    set((state) => ({
      data: {
        ...state.data,
        bills: state.data.bills.map((b) =>
          b.id === id ? { ...b, ...bill } : b
        )
      }
    }));
    get().saveData();
  },

  deleteBill: (id) => {
    set((state) => ({
      data: {
        ...state.data,
        bills: state.data.bills.filter((b) => b.id !== id)
      }
    }));
    get().saveData();
  },

  addReconciliation: (rec) => {
    const newRec: Reconciliation = {
      ...rec,
      id: generateId('rec'),
      createdAt: new Date().toISOString()
    };
    set((state) => ({
      data: {
        ...state.data,
        reconciliations: [...state.data.reconciliations, newRec]
      }
    }));
    get().saveData();
  },

  addReconciliations: (recs) => {
    const newRecs: Reconciliation[] = recs.map((r) => ({
      ...r,
      id: generateId('rec'),
      createdAt: new Date().toISOString()
    }));
    set((state) => ({
      data: {
        ...state.data,
        reconciliations: [...state.data.reconciliations, ...newRecs]
      }
    }));
    get().saveData();
  },

  updateReconciliation: (id, rec) => {
    set((state) => ({
      data: {
        ...state.data,
        reconciliations: state.data.reconciliations.map((r) =>
          r.id === id ? { ...r, ...rec } : r
        )
      }
    }));
    get().saveData();
  },

  deleteReconciliation: (id) => {
    set((state) => ({
      data: {
        ...state.data,
        reconciliations: state.data.reconciliations.filter((r) => r.id !== id)
      }
    }));
    get().saveData();
  },

  voidBill: (id, reason, newBillId) => {
    set((state) => ({
      data: {
        ...state.data,
        bills: state.data.bills.map((b) =>
          b.id === id
            ? {
                ...b,
                status: 'voided' as const,
                voidedAt: new Date().toISOString(),
                voidedReason: reason,
                replacedByBillId: newBillId
              }
            : b
        )
      }
    }));
    get().saveData();
  },

  voidAndRegenerateBill: (oldBillId, reason, newBill) => {
    const newBillId = generateId('bill');
    const newBillWithId: Bill = {
      ...newBill,
      id: newBillId,
      createdAt: new Date().toISOString(),
      replacesBillId: oldBillId
    };
    set((state) => ({
      data: {
        ...state.data,
        bills: [
          ...state.data.bills.map((b) =>
            b.id === oldBillId
              ? {
                  ...b,
                  status: 'voided' as const,
                  voidedAt: new Date().toISOString(),
                  voidedReason: reason,
                  replacedByBillId: newBillId
                }
              : b
          ),
          newBillWithId
        ]
      }
    }));
    get().saveData();
    return newBillId;
  },

  refreshReconciliationVariance: (id) => {
    const state = get();
    const rec = state.data.reconciliations.find(r => r.id === id);
    if (!rec) return;
    const relatedBills = state.data.bills.filter(b => rec.bills.includes(b.id));
    const billsTotalRent = relatedBills.filter(b => b.status !== 'voided').reduce((s, b) => s + b.totalAmount, 0);
    const billsTotalCommission = relatedBills.filter(b => b.status !== 'voided').reduce((s, b) => s + b.commissionAmount, 0);
    const billsTotalNet = relatedBills.filter(b => b.status !== 'voided').reduce((s, b) => s + b.netIncome, 0);
    const validCount = relatedBills.filter(b => b.status !== 'voided').length;
    const rentVariance = Math.round((rec.totalRent - billsTotalRent) * 100) / 100;
    const commissionVariance = Math.round((rec.commissionAmount - billsTotalCommission) * 100) / 100;
    const netVariance = Math.round((rec.netIncome - billsTotalNet) * 100) / 100;
    set((s) => ({
      data: {
        ...s.data,
        reconciliations: s.data.reconciliations.map(r =>
          r.id === id
            ? {
                ...r,
                variance: {
                  billsTotalRent: Math.round(billsTotalRent * 100) / 100,
                  billsTotalCommission: Math.round(billsTotalCommission * 100) / 100,
                  billsTotalNet: Math.round(billsTotalNet * 100) / 100,
                  billsBillCount: validCount,
                  rentVariance,
                  commissionVariance,
                  netVariance,
                  hasVariance: Math.abs(rentVariance) > 0.01 || Math.abs(commissionVariance) > 0.01 || Math.abs(netVariance) > 0.01,
                  detail: relatedBills.filter(b => b.status !== 'voided').map(b => ({
                    billId: b.id,
                    roomNumber: b.roomNumber,
                    tenantName: b.tenantName,
                    billCommission: b.commissionAmount,
                    billNet: b.netIncome,
                    status: b.status
                  }))
                }
              }
            : r
        )
      }
    }));
    get().saveData();
  }
}));
