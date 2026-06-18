import { app, BrowserWindow, ipcMain } from 'electron';
import * as path from 'path';
import * as fs from 'fs';

const isDev = process.env.NODE_ENV === 'development';

const DATA_DIR = path.join(app.getPath('userData'), 'rental-data');
const DATA_FILE = path.join(DATA_DIR, 'data.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const defaultData = {
      billingRules: [],
      bills: [],
      channels: [],
      reconciliations: [],
      contracts: []
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2), 'utf-8');
  }
}

function readData(): any {
  ensureDataDir();
  const content = fs.readFileSync(DATA_FILE, 'utf-8');
  return JSON.parse(content);
}

function writeData(data: any): void {
  ensureDataDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    title: '长租公寓收租系统'
  });

  if (isDev) {
    win.loadURL('http://localhost:8080');
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(() => {
  ensureDataDir();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('data:read', () => {
  return readData();
});

ipcMain.handle('data:write', (_event, data) => {
  writeData(data);
  return true;
});

ipcMain.handle('data:initSample', () => {
  const sampleData = {
    billingRules: [
      {
        id: 'rule-001',
        name: '标准公寓计费规则',
        description: '适用于标准户型的月租计费',
        basePrice: 1500,
        capPrice: 8000,
        shortTermDays: 30,
        dailyRate: 80,
        waterUnitPrice: 5.5,
        electricUnitPrice: 1.2,
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z'
      },
      {
        id: 'rule-002',
        name: '豪华公寓计费规则',
        description: '适用于豪华户型的月租计费',
        basePrice: 3000,
        capPrice: 15000,
        shortTermDays: 30,
        dailyRate: 150,
        waterUnitPrice: 5.5,
        electricUnitPrice: 1.2,
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z'
      }
    ],
    channels: [
      {
        id: 'channel-001',
        name: '贝壳找房',
        contact: '张先生',
        phone: '13800138001',
        tierRules: [
          { minContracts: 0, maxContracts: 5, commissionRate: 0.05 },
          { minContracts: 6, maxContracts: 15, commissionRate: 0.08 },
          { minContracts: 16, maxContracts: 9999, commissionRate: 0.12 }
        ],
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z'
      },
      {
        id: 'channel-002',
        name: '安居客',
        contact: '李女士',
        phone: '13900139002',
        tierRules: [
          { minContracts: 0, maxContracts: 3, commissionRate: 0.04 },
          { minContracts: 4, maxContracts: 10, commissionRate: 0.07 },
          { minContracts: 11, maxContracts: 9999, commissionRate: 0.10 }
        ],
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z'
      },
      {
        id: 'channel-003',
        name: '自有渠道',
        contact: '运营部',
        phone: '400-800-8888',
        tierRules: [
          { minContracts: 0, maxContracts: 9999, commissionRate: 0.0 }
        ],
        isActive: true,
        createdAt: '2025-01-01T00:00:00Z'
      }
    ],
    contracts: [
      {
        id: 'contract-001',
        tenantName: '王小明',
        tenantPhone: '13700137001',
        roomNumber: 'A-101',
        ruleId: 'rule-001',
        channelId: 'channel-001',
        startDate: '2026-06-01',
        endDate: '2026-12-01',
        rentalDays: 184,
        waterStart: 120,
        electricStart: 850,
        status: 'active',
        signDate: '2026-05-28',
        createdAt: '2026-05-28T10:00:00Z'
      },
      {
        id: 'contract-002',
        tenantName: '李小红',
        tenantPhone: '13600136002',
        roomNumber: 'A-203',
        ruleId: 'rule-001',
        channelId: 'channel-002',
        startDate: '2026-06-10',
        endDate: '2026-06-20',
        rentalDays: 10,
        waterStart: 50,
        electricStart: 320,
        status: 'active',
        signDate: '2026-06-08',
        createdAt: '2026-06-08T14:30:00Z'
      },
      {
        id: 'contract-003',
        tenantName: '张大伟',
        tenantPhone: '13500135003',
        roomNumber: 'B-305',
        ruleId: 'rule-002',
        channelId: 'channel-003',
        startDate: '2026-06-15',
        endDate: '2027-06-15',
        rentalDays: 366,
        waterStart: 200,
        electricStart: 1200,
        status: 'active',
        signDate: '2026-06-12',
        createdAt: '2026-06-12T09:15:00Z'
      }
    ],
    bills: [],
    reconciliations: []
  };
  writeData(sampleData);
  return sampleData;
});
