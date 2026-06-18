import { create } from 'zustand';
import { AppData, BillingRule, Channel, Contract, Bill, Reconciliation, ReconciliationAdjustment, Settlement, StatementAttachment, StatementDetailRow } from '@/shared/types';
import { generateId, calculateReconciliationVariance, generateSettlement, calculateItemizedVariance } from '@/shared/billingService';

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
  refreshAllReconciliationsVariances: () => void;
  enterReconciliationStatement: (id: string, statement: {
    statementRent: number;
    statementCommission: number;
    statementNet: number;
    statementRemark?: string;
    statementAttachment?: StatementAttachment;
    statementDetailRows?: StatementDetailRow[];
  }) => void;
  addReconciliationAdjustment: (id: string, adjustment: Omit<ReconciliationAdjustment, 'id' | 'createdAt'>) => void;
  includeBillInReconciliation: (reconciliationId: string, billId: string) => void;
  addSettlement: (reconciliationId: string) => Settlement | null;
  updateSettlement: (id: string, updates: Partial<Settlement>) => void;
  markSettlementDone: (id: string) => void;
  getSettlementByReconciliation: (reconciliationId: string) => Settlement | undefined;
}

const initialData: AppData = {
  billingRules: [],
  channels: [],
  contracts: [],
  bills: [],
  reconciliations: [],
  settlements: []
};

export const useAppStore = create<AppState>((set, get) => ({
  data: initialData,
  loaded: false,

  loadData: async () => {
    if (window.rentalAPI && window.rentalAPI.readData) {
      const data = await window.rentalAPI.readData();
      const normalized: AppData = {
        ...data,
        settlements: data.settlements || []
      };
      set({ data: normalized, loaded: true });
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
    const variance = calculateReconciliationVariance(rec, state.data.bills);
    set((s) => ({
      data: {
        ...s.data,
        reconciliations: s.data.reconciliations.map(r =>
          r.id === id ? { ...r, variance } : r
        )
      }
    }));
    get().saveData();
  },

  addReconciliationAdjustment: (id, adjustment) => {
    const state = get();
    const rec = state.data.reconciliations.find(r => r.id === id);
    if (!rec) return;
    const newAdjustment: ReconciliationAdjustment = {
      ...adjustment,
      id: generateId('adj'),
      createdAt: new Date().toISOString()
    };
    const currentAdjustments = rec.adjustments || [];
    set((s) => ({
      data: {
        ...s.data,
        reconciliations: s.data.reconciliations.map(r =>
          r.id === id ? { ...r, adjustments: [...currentAdjustments, newAdjustment] } : r
        )
      }
    }));
    get().saveData();
  },

  includeBillInReconciliation: (reconciliationId, billId) => {
    const state = get();
    const rec = state.data.reconciliations.find(r => r.id === reconciliationId);
    const bill = state.data.bills.find(b => b.id === billId);
    if (!rec || !bill) return;
    if (rec.bills.includes(billId)) return;
    const newBills = [...rec.bills, billId];
    const newTotalRent = newBills
      .map(bid => state.data.bills.find(b => b.id === bid))
      .filter(b => b && b.status !== 'voided')
      .reduce((s, b) => s + b!.totalAmount, 0);
    const newCommission = newBills
      .map(bid => state.data.bills.find(b => b.id === bid))
      .filter(b => b && b.status !== 'voided')
      .reduce((s, b) => s + b!.commissionAmount, 0);
    const newNet = newBills
      .map(bid => state.data.bills.find(b => b.id === bid))
      .filter(b => b && b.status !== 'voided')
      .reduce((s, b) => s + b!.netIncome, 0);
    const updated = {
      ...rec,
      bills: newBills,
      totalRent: Math.round(newTotalRent * 100) / 100,
      commissionAmount: Math.round(newCommission * 100) / 100,
      netIncome: Math.round(newNet * 100) / 100
    };
    const variance = calculateReconciliationVariance(updated, state.data.bills);
    set((s) => ({
      data: {
        ...s.data,
        reconciliations: s.data.reconciliations.map(r =>
          r.id === reconciliationId ? { ...updated, variance } : r
        )
      }
    }));
    get().saveData();
  },

  refreshAllReconciliationsVariances: () => {
    const state = get();
    const updatedRecs = state.data.reconciliations.map(rec => {
      const variance = calculateReconciliationVariance(rec, state.data.bills);
      const itemized = calculateItemizedVariance(rec, state.data.bills);
      return { ...rec, variance: { ...variance, itemized } };
    });
    set((s) => ({
      data: { ...s.data, reconciliations: updatedRecs }
    }));
    get().saveData();
  },

  enterReconciliationStatement: (id, statement) => {
    const state = get();
    const rec = state.data.reconciliations.find(r => r.id === id);
    if (!rec) return;
    const updated = {
      ...rec,
      statementRent: statement.statementRent,
      statementCommission: statement.statementCommission,
      statementNet: statement.statementNet,
      statementRemark: statement.statementRemark,
      statementEnteredAt: new Date().toISOString(),
      isStatementEntered: true,
      statementAttachment: statement.statementAttachment,
      statementDetailRows: statement.statementDetailRows
    };
    const variance = calculateReconciliationVariance(updated, state.data.bills);
    const itemized = calculateItemizedVariance(updated, state.data.bills);
    set((s) => ({
      data: {
        ...s.data,
        reconciliations: s.data.reconciliations.map(r =>
          r.id === id ? { ...updated, variance: { ...variance, itemized } } : r
        )
      }
    }));
    get().saveData();
  },

  addSettlement: (reconciliationId) => {
    const state = get();
    const rec = state.data.reconciliations.find(r => r.id === reconciliationId);
    if (!rec) return null;
    if (rec.status === 'draft') return null;
    const settlement = generateSettlement(rec, state.data.bills);
    set((s) => ({
      data: {
        ...s.data,
        settlements: [...s.data.settlements, settlement],
        reconciliations: s.data.reconciliations.map(r =>
          r.id === reconciliationId
            ? { ...r, status: 'settled' as const, settlementId: settlement.id, settledAt: new Date().toISOString() }
            : r
        )
      }
    }));
    get().saveData();
    return settlement;
  },

  updateSettlement: (id, updates) => {
    set((s) => ({
      data: {
        ...s.data,
        settlements: s.data.settlements.map(settlement =>
          settlement.id === id ? { ...settlement, ...updates } : settlement
        )
      }
    }));
    get().saveData();
  },

  markSettlementDone: (id) => {
    set((s) => ({
      data: {
        ...s.data,
        settlements: s.data.settlements.map(settlement =>
          settlement.id === id
            ? { ...settlement, status: 'settled' as const, settledAt: new Date().toISOString() }
            : settlement
        )
      }
    }));
    get().saveData();
  },

  getSettlementByReconciliation: (reconciliationId) => {
    return get().data.settlements.find(s => s.reconciliationId === reconciliationId);
  }
}));
