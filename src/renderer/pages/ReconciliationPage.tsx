import React, { useState, useMemo, useEffect } from 'react';
import {
  Table,
  Button,
  Modal,
  Space,
  Tag,
  Popconfirm,
  message,
  Card,
  Row,
  Col,
  DatePicker,
  Select,
  Statistic,
  Descriptions,
  Divider,
  Alert,
  Tooltip,
  Empty,
  Form,
  Input,
  InputNumber,
  Tabs,
  List,
  Typography,
  Badge,
  notification
} from 'antd';
import {
  ThunderboltOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  AuditOutlined,
  DollarOutlined,
  FileSearchOutlined,
  WarningOutlined,
  CheckCircleTwoTone,
  CloseCircleTwoTone,
  ReloadOutlined,
  RiseOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  EditOutlined,
  PlusOutlined,
  ExclamationCircleOutlined,
  HistoryOutlined,
  FileAddOutlined,
  SyncOutlined,
  InfoCircleOutlined,
  BellOutlined,
  FileTextOutlined,
  DownloadOutlined,
  PaperClipOutlined,
  FilePdfOutlined,
  ImportOutlined
} from '@ant-design/icons';
import { useAppStore } from '../store/useAppStore';
import { Reconciliation, Bill, ReconciliationVariance, VarianceDetailType, BillMatchStatus, Settlement, StatementDetailRow } from '@/shared/types';
import {
  generateReconciliation,
  countMonthlyContracts,
  calculateReconciliationVariance,
  isContractInMonth,
  exportSettlementVoucher
} from '@/shared/billingService';
import dayjs from 'dayjs';

const { Option } = Select;
const { TextArea } = Input;
const { Text, Paragraph } = Typography;

const ReconciliationPage: React.FC = () => {
  const {
    data,
    loaded,
    addReconciliations,
    updateReconciliation,
    deleteReconciliation,
    refreshReconciliationVariance,
    refreshAllReconciliationsVariances,
    enterReconciliationStatement,
    addReconciliationAdjustment,
    includeBillInReconciliation,
    addSettlement,
    getSettlementByReconciliation,
    markSettlementDone
  } = useAppStore();

  const [period, setPeriod] = useState<string>(dayjs().format('YYYY-MM'));
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [viewingRec, setViewingRec] = useState<Reconciliation | null>(null);
  const [statementModalOpen, setStatementModalOpen] = useState(false);
  const [adjustmentModalOpen, setAdjustmentModalOpen] = useState(false);
  const [settlementModalOpen, setSettlementModalOpen] = useState(false);
  const [statementForm] = Form.useForm();
  const [adjustmentForm] = Form.useForm();
  const [detailTab, setDetailTab] = useState<string>('overview');
  const [itemizedFilter, setItemizedFilter] = useState<string>('all');
  const [viewingSettlement, setViewingSettlement] = useState<Settlement | null>(null);
  const [statementModalTab, setStatementModalTab] = useState<string>('summary');
  const [statementDetailRows, setStatementDetailRows] = useState<StatementDetailRow[]>([]);

  useEffect(() => {
    if (loaded && data.reconciliations.length > 0) {
      const needsRefresh = data.reconciliations.some(r => !r.variance || !r.variance.itemized);
      if (needsRefresh) {
        refreshAllReconciliationsVariances();
      }
    }
  }, [loaded, data.reconciliations.length]);

  useEffect(() => {
    if (loaded) {
      refreshAllReconciliationsVariances();
    }
  }, [loaded, period]);

  const periodsWithBills = useMemo(() => {
    const set = new Set<string>();
    data.bills.forEach(b => set.add(b.billingMonth));
    return Array.from(set).sort((a, b) => dayjs(b).valueOf() - dayjs(a).valueOf());
  }, [data.bills]);

  const filteredRecs = useMemo(() => {
    return data.reconciliations
      .filter(r => r.period === period)
      .filter(r => filterStatus === 'all' || r.status === filterStatus);
  }, [data.reconciliations, period, filterStatus]);

  const recStats = useMemo(() => {
    const periodRecs = data.reconciliations.filter(r => r.period === period);
    const withVariance = periodRecs.filter(r => r.variance?.hasVariance).length;
    const withStatement = periodRecs.filter(r => r.isStatementEntered).length;
    const withRegen = periodRecs.filter(r => (r.variance?.regenNotIncludedCount || 0) > 0).length;
    const periodSettlements = data.settlements.filter(s => s.period === period);
    return {
      count: periodRecs.length,
      totalRent: periodRecs.reduce((s, r) => s + r.totalRent, 0),
      totalCommission: periodRecs.reduce((s, r) => s + r.commissionAmount, 0),
      totalNet: periodRecs.reduce((s, r) => s + r.netIncome, 0),
      settled: periodRecs.filter(r => r.status === 'settled').length,
      withVariance,
      withStatement,
      withRegen,
      settlementCount: periodSettlements.length,
      totalSettleAmount: periodSettlements.reduce((s, st) => s + st.finalSettleAmount, 0)
    };
  }, [data.reconciliations, data.settlements, period]);

  const pendingChannels = useMemo(() => {
    const existingChannelIds = new Set(
      data.reconciliations.filter(r => r.period === period).map(r => r.channelId)
    );
    return data.channels.filter(c => {
      if (!c.isActive) return false;
      const channelContracts = data.contracts.filter(ct => ct.channelId === c.id);
      const hasActiveInPeriod = channelContracts.some(ct =>
        ct.status === 'active' && isContractInMonth(ct, period)
      );
      const hasBills = data.bills.some(b => {
        if (b.billingMonth !== period || b.status === 'voided') return false;
        const contract = data.contracts.find(ct => ct.id === b.contractId);
        return contract?.channelId === c.id;
      });
      const hasSigns = countMonthlyContracts(data.contracts, c.id, period) > 0;
      return !existingChannelIds.has(c.id) && (hasBills || hasSigns || hasActiveInPeriod);
    });
  }, [data.channels, data.bills, data.contracts, data.reconciliations, period]);

  const hasRegenPending = useMemo(() => {
    return recStats.withRegen > 0;
  }, [recStats.withRegen]);

  const handleBatchGenerate = () => {
    if (pendingChannels.length === 0) {
      message.warning('没有需要生成对账的渠道');
      return;
    }
    Modal.confirm({
      title: '批量生成对账明细',
      content: `将为 ${pendingChannels.length} 个渠道生成 ${period} 月对账明细，是否继续？`,
      okText: '确认生成',
      onOk: () => {
        const recs = pendingChannels.map(channel => {
          return generateReconciliation(
            period,
            channel,
            data.bills,
            data.contracts,
            data.bills
          );
        });
        addReconciliations(recs.map(r => ({ ...r })));
        message.success(`成功生成 ${recs.length} 条对账明细`);
      }
    });
  };

  const handleOpenStatementModal = (rec: Reconciliation) => {
    setViewingRec(rec);
    statementForm.setFieldsValue({
      statementRent: rec.isStatementEntered ? rec.statementRent : rec.totalRent,
      statementCommission: rec.isStatementEntered ? rec.statementCommission : rec.commissionAmount,
      statementNet: rec.isStatementEntered ? rec.statementNet : rec.netIncome,
      statementRemark: rec.statementRemark || '',
      attachmentNo: rec.statementAttachment?.attachmentNo || '',
      sourceFileName: rec.statementAttachment?.sourceFileName || ''
    });
    if (rec.statementDetailRows && rec.statementDetailRows.length > 0) {
      setStatementDetailRows([...rec.statementDetailRows]);
    } else {
      setStatementDetailRows([]);
    }
    setStatementModalTab('summary');
    setStatementModalOpen(true);
  };

  const handleSaveStatement = async () => {
    try {
      const values = await statementForm.validateFields();
      if (!viewingRec) return;
      const attachment = values.attachmentNo || values.sourceFileName
        ? {
            attachmentNo: values.attachmentNo || '',
            sourceFileName: values.sourceFileName || '',
            uploadedAt: viewingRec.statementAttachment?.uploadedAt || new Date().toISOString()
          }
        : undefined;
      const validDetailRows = statementDetailRows.filter(
        r => r.statementRent > 0 || r.statementCommission > 0 || r.statementNet > 0
      );
      enterReconciliationStatement(viewingRec.id, {
        statementRent: values.statementRent,
        statementCommission: values.statementCommission,
        statementNet: values.statementNet,
        statementRemark: values.statementRemark,
        statementAttachment: attachment,
        statementDetailRows: validDetailRows.length > 0 ? validDetailRows : undefined
      });
      setTimeout(() => {
        const updated = data.reconciliations.find(r => r.id === viewingRec.id);
        if (updated) {
          setViewingRec(updated);
        }
      }, 50);
      setStatementModalOpen(false);
      message.success('对账单已录入');
      notification.info({
        message: '差异核对已更新',
        description: '请查看差异核对结果，确认是否需要调整账单或对账单'
      });
    } catch (e) {
      // 校验失败
    }
  };

  const handleConfirm = (rec: Reconciliation) => {
    const variance = calculateReconciliationVariance(
      rec,
      data.bills.filter(b => rec.bills.includes(b.id))
    );
    if (variance.hasVariance) {
      Modal.confirm({
        title: '存在差异，确认继续？',
        icon: <WarningOutlined style={{ color: '#faad14' }} />,
        content: (
          <div>
            <p>检测到对账单与实际账单汇总存在差异：</p>
            <ul style={{ paddingLeft: 20, margin: 0 }}>
              {Math.abs(variance.rentVariance) > 0.01 && (
                <li>租金差异：<span style={{ color: variance.rentVariance > 0 ? '#fa8c16' : '#52c41a', fontWeight: 600 }}>
                  {variance.rentVariance > 0 ? '+' : ''}¥{variance.rentVariance.toFixed(2)}
                </span></li>
              )}
              {Math.abs(variance.commissionVariance) > 0.01 && (
                <li>抽成差异：<span style={{ color: variance.commissionVariance > 0 ? '#fa8c16' : '#52c41a', fontWeight: 600 }}>
                  {variance.commissionVariance > 0 ? '+' : ''}¥{variance.commissionVariance.toFixed(2)}
                </span></li>
              )}
              {Math.abs(variance.netVariance) > 0.01 && (
                <li>净额差异：<span style={{ color: variance.netVariance > 0 ? '#fa8c16' : '#52c41a', fontWeight: 600 }}>
                  {variance.netVariance > 0 ? '+' : ''}¥{variance.netVariance.toFixed(2)}
                </span></li>
              )}
              {variance.voidedCount > 0 && (
                <li>作废账单：<span style={{ fontWeight: 600 }}>{variance.voidedCount} 条</span></li>
              )}
              {variance.regenNotIncludedCount > 0 && (
                <li>重算未纳入：<span style={{ color: '#722ed1', fontWeight: 600 }}>{variance.regenNotIncludedCount} 条</span></li>
              )}
            </ul>
            <p style={{ marginTop: 12 }}>建议先查明差异原因再确认。</p>
          </div>
        ),
        okText: '仍然确认',
        okType: 'danger',
        onOk: () => {
          updateReconciliation(rec.id, {
            status: 'confirmed',
            confirmedAt: new Date().toISOString(),
            variance
          });
          message.success('已确认对账');
        }
      });
    } else {
      updateReconciliation(rec.id, {
        status: 'confirmed',
        confirmedAt: new Date().toISOString(),
        variance
      });
      message.success('已确认对账');
    }
  };

  const handleSettle = (rec: Reconciliation) => {
    if (rec.settlementId) {
      const existing = data.settlements.find(s => s.id === rec.settlementId);
      if (existing) {
        setViewingSettlement(existing);
        setSettlementModalOpen(true);
        setDetailTab('settlement');
        return;
      }
    }
    const settlement = addSettlement(rec.id);
    if (settlement) {
      setViewingSettlement(settlement);
      setTimeout(() => {
        const updated = data.reconciliations.find(r => r.id === rec.id);
        if (updated) {
          setViewingRec(updated);
        }
      }, 50);
      message.success('结算单已生成');
      setDetailTab('settlement');
      setSettlementModalOpen(true);
    }
  };

  const handleExportVoucher = () => {
    if (!viewingSettlement || !viewingRec) return;
    const content = exportSettlementVoucher(viewingSettlement, viewingRec);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `结算凭证_${viewingSettlement.period}_${viewingSettlement.channelName}_${dayjs().format('YYYYMMDDHHmm')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    message.success('结算凭证已导出');
  };

  const handleMarkSettleDone = () => {
    if (!viewingSettlement) return;
    markSettlementDone(viewingSettlement.id);
    setTimeout(() => {
      const updated = data.settlements.find(s => s.id === viewingSettlement.id);
      if (updated) {
        setViewingSettlement(updated);
      }
      if (viewingRec) {
        const updatedRec = data.reconciliations.find(r => r.id === viewingRec.id);
        if (updatedRec) {
          setViewingRec(updatedRec);
        }
      }
    }, 50);
    message.success('已完成结算');
  };

  const handleIncludeRegenBill = (recId: string, billId: string) => {
    includeBillInReconciliation(recId, billId);
    const updated = data.reconciliations.find(r => r.id === recId);
    if (updated) {
      setViewingRec({ ...updated });
    }
    message.success('已将重算账单纳入对账');
  };

  const handleAddAdjustment = () => {
    setAdjustmentModalOpen(true);
  };

  const handleSaveAdjustment = async () => {
    try {
      const values = await adjustmentForm.validateFields();
      if (!viewingRec) return;
      addReconciliationAdjustment(viewingRec.id, {
        type: values.type,
        description: values.description,
        rentChange: values.rentChange || 0,
        commissionChange: values.commissionChange || 0,
        netChange: values.netChange || 0
      });
      setAdjustmentModalOpen(false);
      adjustmentForm.resetFields();
      const updated = data.reconciliations.find(r => r.id === viewingRec.id);
      if (updated) {
        setViewingRec(updated);
      }
      message.success('调整记录已添加');
    } catch (e) {
      // 校验失败
    }
  };

  const getBillsForRec = (rec: Reconciliation): Bill[] => {
    return data.bills.filter(b => rec.bills.includes(b.id));
  };

  const getValidBillsForRec = (rec: Reconciliation): Bill[] => {
    return getBillsForRec(rec).filter(b => b.status !== 'voided');
  };

  const getVoidedBillsForRec = (rec: Reconciliation): Bill[] => {
    return getBillsForRec(rec).filter(b => b.status === 'voided');
  };

  const renderVarianceTag = (rec: Reconciliation) => {
    if (!rec.variance) {
      return <Tag>未核对</Tag>;
    }
    if (rec.variance.hasVariance) {
      const parts: string[] = [];
      if (Math.abs(rec.variance.rentVariance) > 0.01) parts.push(`租金差 ¥${rec.variance.rentVariance.toFixed(2)}`);
      if (rec.variance.voidedCount > 0) parts.push(`作废 ${rec.variance.voidedCount}`);
      if (rec.variance.regenNotIncludedCount > 0) parts.push(`未纳入 ${rec.variance.regenNotIncludedCount}`);
      return (
        <Tooltip title={parts.join('\n')}>
          <Tag color="red" icon={<WarningOutlined />}>有差异</Tag>
        </Tooltip>
      );
    }
    return (
      <Tag color="green" icon={<CheckCircleTwoTone twoToneColor="#52c41a" />}>一致</Tag>
    );
  };

  const renderBillTypeTag = (type: VarianceDetailType, note?: string) => {
    switch (type) {
      case 'normal':
        return <Tag color="green">正常</Tag>;
      case 'voided':
        return <Tag color="default">已作废</Tag>;
      case 'regen_not_included':
        return <Tag color="purple">重算未纳入</Tag>;
      case 'amount_mismatch':
        return <Tag color="orange">金额不匹配</Tag>;
      default:
        return <Tag>未知</Tag>;
    }
  };

  const addStatementDetailRow = () => {
    const newRow: StatementDetailRow = {
      key: Date.now().toString(),
      roomNumber: '',
      tenantName: '',
      statementRent: 0,
      statementCommission: 0,
      statementNet: 0,
      remark: ''
    };
    setStatementDetailRows([...statementDetailRows, newRow]);
  };

  const updateStatementDetailRow = (key: string, field: keyof StatementDetailRow, value: any) => {
    setStatementDetailRows(prev =>
      prev.map(r => r.key === key ? { ...r, [field]: value } : r)
    );
  };

  const removeStatementDetailRow = (key: string) => {
    setStatementDetailRows(prev => prev.filter(r => r.key !== key));
  };

  const importBillsToStatement = () => {
    if (!viewingRec) return;
    const relatedBills = data.bills.filter(
      b => viewingRec.bills.includes(b.id) && b.status !== 'voided'
    );
    const newRows = relatedBills.map(bill => ({
      key: bill.id,
      roomNumber: bill.roomNumber,
      tenantName: bill.tenantName,
      statementRent: bill.totalAmount,
      statementCommission: bill.commissionAmount,
      statementNet: bill.netIncome,
      remark: ''
    }));
    setStatementDetailRows(newRows);
    const rentTotal = Math.round(newRows.reduce((s, r) => s + r.statementRent, 0) * 100) / 100;
    const commTotal = Math.round(newRows.reduce((s, r) => s + r.statementCommission, 0) * 100) / 100;
    const netTotal = Math.round(newRows.reduce((s, r) => s + r.statementNet, 0) * 100) / 100;
    statementForm.setFieldsValue({
      statementRent: rentTotal,
      statementCommission: commTotal,
      statementNet: netTotal
    });
    message.success(`已导入 ${newRows.length} 条账单信息`);
  };

  const statementDetailSummary = useMemo(() => {
    const rent = statementDetailRows.reduce((s, r) => s + r.statementRent, 0);
    const comm = statementDetailRows.reduce((s, r) => s + r.statementCommission, 0);
    const net = statementDetailRows.reduce((s, r) => s + r.statementNet, 0);
    return {
      rent: Math.round(rent * 100) / 100,
      comm: Math.round(comm * 100) / 100,
      net: Math.round(net * 100) / 100
    };
  }, [statementDetailRows]);

  const statementSummaryMatch = useMemo(() => {
    const summaryRent = statementForm.getFieldValue('statementRent');
    const summaryComm = statementForm.getFieldValue('statementCommission');
    const summaryNet = statementForm.getFieldValue('statementNet');
    if (statementDetailRows.length === 0) return true;
    return (
      Math.abs(statementDetailSummary.rent - summaryRent) < 0.01 &&
      Math.abs(statementDetailSummary.comm - summaryComm) < 0.01 &&
      Math.abs(statementDetailSummary.net - summaryNet) < 0.01
    );
  }, [statementDetailRows, statementDetailSummary, statementForm]);

  const renderMatchStatusTag = (status: BillMatchStatus) => {
    switch (status) {
      case 'matched':
        return <Tag color="green" icon={<CheckCircleTwoTone twoToneColor="#52c41a" />}>完全一致</Tag>;
      case 'only_in_bills':
        return <Tag color="orange" icon={<WarningOutlined />}>系统有、对账缺</Tag>;
      case 'only_in_statement':
        return <Tag color="magenta" icon={<WarningOutlined />}>对账有、系统缺</Tag>;
      case 'amount_mismatch':
        return <Tag color="red" icon={<CloseCircleTwoTone twoToneColor="#ff4d4f" />}>金额不一致</Tag>;
      case 'voided_excluded':
        return <Tag color="default" icon={<DeleteOutlined />}>作废已排除</Tag>;
      default:
        return <Tag>未知</Tag>;
    }
  };

  const columns = [
    {
      title: '账期',
      dataIndex: 'period',
      key: 'period',
      width: 90
    },
    {
      title: '渠道名称',
      dataIndex: 'channelName',
      key: 'channelName',
      width: 130
    },
    {
      title: '当月签约',
      dataIndex: 'totalContracts',
      key: 'totalContracts',
      width: 100,
      render: (v: number) => <strong style={{ color: '#1677ff' }}>{v} 单</strong>
    },
    {
      title: '抽成比例',
      dataIndex: 'commissionRate',
      key: 'commissionRate',
      width: 90,
      render: (v: number) => (
        <Tag color="orange" style={{ fontSize: 13 }}>{(v * 100).toFixed(1)}%</Tag>
      )
    },
    {
      title: '对账单',
      key: 'statement',
      width: 100,
      render: (_: any, r: Reconciliation) => (
        r.isStatementEntered
          ? <Tag color="blue" icon={<FileAddOutlined />}>已录入</Tag>
          : <Tag color="default">未录入</Tag>
      )
    },
    {
      title: '租金总额',
      dataIndex: 'totalRent',
      key: 'totalRent',
      width: 110,
      render: (v: number, r: Reconciliation) => (
        <div>
          <div>¥{v.toFixed(2)}</div>
          {r.isStatementEntered && r.statementRent !== undefined && r.statementRent !== v && (
            <Text type={r.statementRent > v ? 'danger' : 'success'} style={{ fontSize: 11 }}>
              对账单 ¥{r.statementRent.toFixed(2)}
            </Text>
          )}
        </div>
      )
    },
    {
      title: '渠道抽成',
      dataIndex: 'commissionAmount',
      key: 'commissionAmount',
      width: 110,
      render: (v: number) => <span style={{ color: '#fa8c16' }}>¥{v.toFixed(2)}</span>
    },
    {
      title: '实收净额',
      dataIndex: 'netIncome',
      key: 'netIncome',
      width: 110,
      render: (v: number) => <strong style={{ color: '#52c41a' }}>¥{v.toFixed(2)}</strong>
    },
    {
      title: '差异核对',
      key: 'variance',
      width: 100,
      render: (_: any, r: Reconciliation) => renderVarianceTag(r)
    },
    {
      title: '重算待处理',
      key: 'regen',
      width: 100,
      render: (_: any, r: Reconciliation) => (
        (r.variance?.regenNotIncludedCount || 0) > 0 ? (
          <Badge count={r.variance?.regenNotIncludedCount} size="small">
            <Tag color="purple" style={{ marginLeft: 0 }}>待纳入</Tag>
          </Badge>
        ) : (
          <Tag color="default">—</Tag>
        )
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (v: string) => {
        const map: any = { draft: 'default', confirmed: 'processing', settled: 'success' };
        const label: any = { draft: '草稿', confirmed: '已确认', settled: '已结算' };
        return <Tag color={map[v]}>{label[v]}</Tag>;
      }
    },
    {
      title: '结算单',
      key: 'settlement',
      width: 110,
      render: (_: any, r: Reconciliation) => {
        if (!r.settlementId) {
          return <Tag color="default">未生成</Tag>;
        }
        const st = data.settlements.find(s => s.id === r.settlementId);
        if (!st) return <Tag color="default">未生成</Tag>;
        return (
          <Tooltip title={`${st.status === 'settled' ? '已完成结算' : '待结算'} · 应结 ¥${st.finalSettleAmount.toFixed(2)}`}>
            <Tag color={st.status === 'settled' ? 'green' : 'blue'} icon={<FileTextOutlined />}>
              {st.status === 'settled' ? '已结算' : '待结算'}
            </Tag>
          </Tooltip>
        );
      }
    },
    {
      title: '操作',
      key: 'actions',
      width: 400,
      fixed: 'right' as const,
      render: (_: any, record: Reconciliation) => (
        <Space size="small" wrap>
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => {
            setViewingRec(record);
            setDetailTab('overview');
          }}>
            查看
          </Button>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleOpenStatementModal(record)}
          >
            录对账单
          </Button>
          <Button
            type="link"
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => refreshReconciliationVariance(record.id)}
          >
            核差异
          </Button>
          {record.status === 'draft' && (
            <Button type="link" size="small" icon={<CheckCircleOutlined />} onClick={() => handleConfirm(record)}>
              确认
            </Button>
          )}
          {record.status === 'confirmed' && (
            <Button type="link" size="small" icon={<DollarOutlined />} onClick={() => handleSettle(record)}>
              生成结算单
            </Button>
          )}
          {record.status === 'settled' && record.settlementId && (
            <Button
              type="link"
              size="small"
              icon={<FileTextOutlined />}
              onClick={() => {
                const st = data.settlements.find(s => s.id === record.settlementId);
                if (st) {
                  setViewingRec(record);
                  setViewingSettlement(st);
                  setSettlementModalOpen(true);
                }
              }}
            >
              结算单
            </Button>
          )}
          {(record.status === 'confirmed' || record.status === 'settled') && (
            <Button
              type="link"
              size="small"
              icon={<HistoryOutlined />}
              onClick={() => {
                setViewingRec(record);
                setDetailTab('adjustments');
              }}
            >
              调整记录
            </Button>
          )}
          <Popconfirm title="确定删除？" onConfirm={() => { deleteReconciliation(record.id); message.success('删除成功'); }}>
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  const renderDetailTabs = (rec: Reconciliation) => {
    const variance = rec.variance;
    const validBills = getValidBillsForRec(rec);
    const voidedBills = getVoidedBillsForRec(rec);
    const regenBills = variance?.regenNotIncludedBills || [];

    return (
      <Tabs activeKey={detailTab} onChange={setDetailTab} size="small">
        <Tabs.TabPane tab={<span><InfoCircleOutlined /> 总览与差异</span>} key="overview">
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={12}>
              <Card size="small" title="对账单信息" style={{ marginBottom: 12 }}>
                <Descriptions column={1} size="small" bordered>
                  <Descriptions.Item label="账期">{rec.period}</Descriptions.Item>
                  <Descriptions.Item label="渠道">{rec.channelName}</Descriptions.Item>
                  <Descriptions.Item label="当月签约量">
                    <strong style={{ color: '#1677ff' }}>{rec.totalContracts} 单</strong>
                  </Descriptions.Item>
                  <Descriptions.Item label="适用抽成比例">
                    <Tag color="orange">{(rec.commissionRate * 100).toFixed(1)}%</Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="状态">
                    {rec.status === 'draft' && <Tag>草稿</Tag>}
                    {rec.status === 'confirmed' && <Tag color="processing">已确认</Tag>}
                    {rec.status === 'settled' && <Tag color="success">已结算</Tag>}
                  </Descriptions.Item>
                  <Descriptions.Item label="对账单录入">
                    {rec.isStatementEntered ? (
                      <span>
                        <Tag color="blue">已录入</Tag>
                        <span style={{ fontSize: 12, color: '#999', marginLeft: 8 }}>
                          {rec.statementEnteredAt && dayjs(rec.statementEnteredAt).format('MM-DD HH:mm')}
                        </span>
                      </span>
                    ) : (
                      <Tag color="default">未录入</Tag>
                    )}
                  </Descriptions.Item>
                  {rec.statementAttachment && (
                    <>
                      <Descriptions.Item label="附件编号">
                        <Space>
                          <PaperClipOutlined style={{ color: '#1677ff' }} />
                          <Text code>{rec.statementAttachment.attachmentNo || '-'}</Text>
                        </Space>
                      </Descriptions.Item>
                      <Descriptions.Item label="来源文件">
                        <Text>{rec.statementAttachment.sourceFileName || '-'}</Text>
                      </Descriptions.Item>
                      <Descriptions.Item label="上传时间">
                        {rec.statementAttachment.uploadedAt
                          ? dayjs(rec.statementAttachment.uploadedAt).format('YYYY-MM-DD HH:mm')
                          : '-'}
                      </Descriptions.Item>
                    </>
                  )}
                  {rec.statementRemark && (
                    <Descriptions.Item label="对账单备注">
                      <Text type="secondary">{rec.statementRemark}</Text>
                    </Descriptions.Item>
                  )}
                </Descriptions>
              </Card>
            </Col>
            <Col span={12}>
              <Card size="small" title="差异核对结果" style={{ marginBottom: 12 }}>
                {variance ? (
                  variance.hasVariance ? (
                    <div>
                      <Alert
                        type="error"
                        showIcon
                        icon={<CloseCircleTwoTone twoToneColor="#ff4d4f" />}
                        message={`检测到差异 · ${variance.voidedCount > 0 ? `含${variance.voidedCount}条作废` : ''} ${variance.regenNotIncludedCount > 0 ? `${variance.regenNotIncludedCount}条未纳入` : ''}`}
                        description="对账单金额与账单汇总不一致，请核查每一笔来源"
                        style={{ marginBottom: 12 }}
                      />
                      <Descriptions column={1} size="small" bordered>
                        <Descriptions.Item label="租金（对账单 / 账单汇总）">
                          ¥{(rec.isStatementEntered && rec.statementRent !== undefined ? rec.statementRent : rec.totalRent).toFixed(2)}
                          {' / '}
                          ¥{variance.billsTotalRent.toFixed(2)}
                          {variance.rentVariance !== 0 && (
                            <Tag color={variance.rentVariance > 0 ? 'orange' : 'green'} style={{ marginLeft: 8 }}>
                              {variance.rentVariance > 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                              ¥{Math.abs(variance.rentVariance).toFixed(2)}
                            </Tag>
                          )}
                        </Descriptions.Item>
                        <Descriptions.Item label="抽成（对账单 / 账单汇总）">
                          ¥{(rec.isStatementEntered && rec.statementCommission !== undefined ? rec.statementCommission : rec.commissionAmount).toFixed(2)}
                          {' / '}
                          ¥{variance.billsTotalCommission.toFixed(2)}
                          {variance.commissionVariance !== 0 && (
                            <Tag color={variance.commissionVariance > 0 ? 'orange' : 'green'} style={{ marginLeft: 8 }}>
                              {variance.commissionVariance > 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                              ¥{Math.abs(variance.commissionVariance).toFixed(2)}
                            </Tag>
                          )}
                        </Descriptions.Item>
                        <Descriptions.Item label="净额（对账单 / 账单汇总）">
                          ¥{(rec.isStatementEntered && rec.statementNet !== undefined ? rec.statementNet : rec.netIncome).toFixed(2)}
                          {' / '}
                          ¥{variance.billsTotalNet.toFixed(2)}
                          {variance.netVariance !== 0 && (
                            <Tag color={variance.netVariance > 0 ? 'orange' : 'green'} style={{ marginLeft: 8 }}>
                              {variance.netVariance > 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                              ¥{Math.abs(variance.netVariance).toFixed(2)}
                            </Tag>
                          )}
                        </Descriptions.Item>
                        <Descriptions.Item label="有效账单数">
                          {variance.billsBillCount} 条（不含作废）
                        </Descriptions.Item>
                      </Descriptions>
                    </div>
                  ) : (
                    <div>
                      <Alert
                        type="success"
                        showIcon
                        icon={<CheckCircleTwoTone twoToneColor="#52c41a" />}
                        message="数据一致"
                        description="对账单与实际账单汇总完全匹配"
                        style={{ marginBottom: 12 }}
                      />
                      <Descriptions column={1} size="small" bordered>
                        <Descriptions.Item label="租金核对">一致 (¥{variance.billsTotalRent.toFixed(2)})</Descriptions.Item>
                        <Descriptions.Item label="抽成核对">一致 (¥{variance.billsTotalCommission.toFixed(2)})</Descriptions.Item>
                        <Descriptions.Item label="净额核对">一致 (¥{variance.billsTotalNet.toFixed(2)})</Descriptions.Item>
                        <Descriptions.Item label="有效账单数">{variance.billsBillCount} 条</Descriptions.Item>
                      </Descriptions>
                    </div>
                  )
                ) : (
                  <Empty description="未进行差异核对" />
                )}
              </Card>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={8}>
              <Card size="small" style={{ textAlign: 'center' }}>
                <div style={{ color: '#666', fontSize: 12 }}>租金总额</div>
                <div style={{ fontSize: 22, fontWeight: 600, color: '#1677ff' }}>¥{rec.totalRent.toFixed(2)}</div>
              </Card>
            </Col>
            <Col span={8}>
              <Card size="small" style={{ textAlign: 'center' }}>
                <div style={{ color: '#666', fontSize: 12 }}>渠道抽成</div>
                <div style={{ fontSize: 22, fontWeight: 600, color: '#fa8c16' }}>¥{rec.commissionAmount.toFixed(2)}</div>
              </Card>
            </Col>
            <Col span={8}>
              <Card size="small" style={{ textAlign: 'center' }}>
                <div style={{ color: '#666', fontSize: 12 }}>实收净额</div>
                <div style={{ fontSize: 22, fontWeight: 600, color: '#52c41a' }}>¥{rec.netIncome.toFixed(2)}</div>
              </Card>
            </Col>
          </Row>
        </Tabs.TabPane>

        <Tabs.TabPane tab={<span><RiseOutlined /> 正常账单 ({validBills.length})</span>} key="normal">
          {validBills.length > 0 ? (
            <Table
              size="small"
              dataSource={validBills}
              rowKey="id"
              pagination={{ pageSize: 5 }}
              scroll={{ x: 1100 }}
              columns={[
                { title: '房间', dataIndex: 'roomNumber', width: 70 },
                { title: '租户', dataIndex: 'tenantName', width: 70 },
                {
                  title: '租期',
                  dataIndex: 'isShortTerm',
                  width: 70,
                  render: (v: boolean) => v ? <Tag className="tag-short">短租</Tag> : <Tag className="tag-long">长租</Tag>
                },
                { title: '天数', dataIndex: 'daysInPeriod', width: 50 },
                {
                  title: '应收总额',
                  dataIndex: 'totalAmount',
                  width: 100,
                  render: (v: number) => <strong style={{ color: '#1677ff' }}>¥{v.toFixed(2)}</strong>
                },
                {
                  title: '抽成比例',
                  dataIndex: 'commissionRate',
                  width: 80,
                  render: (v: number) => `${(v * 100).toFixed(1)}%`
                },
                {
                  title: '抽成金额',
                  dataIndex: 'commissionAmount',
                  width: 100,
                  render: (v: number) => <span style={{ color: '#fa8c16' }}>¥{v.toFixed(2)}</span>
                },
                {
                  title: '实收净额',
                  dataIndex: 'netIncome',
                  width: 100,
                  render: (v: number) => <strong style={{ color: '#52c41a' }}>¥{v.toFixed(2)}</strong>
                },
                {
                  title: '状态',
                  dataIndex: 'status',
                  width: 80,
                  render: (v: string) => {
                    const m: any = { pending: 'orange', paid: 'green', overdue: 'red' };
                    const l: any = { pending: '待付', paid: '已付', overdue: '逾期' };
                    return <Tag color={m[v]}>{l[v]}</Tag>;
                  }
                },
                {
                  title: '备注',
                  key: 'tag',
                  width: 100,
                  render: (_: any, r: Bill) => (
                    <Space>
                      {r.isRegenerated && <Tag color="purple">重算</Tag>}
                    </Space>
                  )
                }
              ]}
            />
          ) : (
            <Empty description="暂无正常账单" />
          )}
        </Tabs.TabPane>

        <Tabs.TabPane tab={
          <span><DeleteOutlined style={{ color: '#8c8c8c' }} /> 已作废 ({voidedBills.length})</span>
        } key="voided">
          {voidedBills.length > 0 ? (
            <div>
              <Alert
                type="warning"
                showIcon
                message={`${voidedBills.length} 条作废账单已自动排除，不计入汇总`}
                style={{ marginBottom: 12 }}
              />
              <Table
                size="small"
                dataSource={voidedBills}
                rowKey="id"
                pagination={{ pageSize: 5 }}
                scroll={{ x: 1000 }}
                columns={[
                  { title: '房间', dataIndex: 'roomNumber', width: 70 },
                  { title: '租户', dataIndex: 'tenantName', width: 70 },
                  {
                    title: '应收总额',
                    dataIndex: 'totalAmount',
                    width: 100,
                    render: (v: number) => (
                      <span style={{ color: '#bfbfbf', textDecoration: 'line-through' }}>¥{v.toFixed(2)}</span>
                    )
                  },
                  {
                    title: '抽成金额',
                    dataIndex: 'commissionAmount',
                    width: 100,
                    render: (v: number) => (
                      <span style={{ color: '#bfbfbf', textDecoration: 'line-through' }}>¥{v.toFixed(2)}</span>
                    )
                  },
                  {
                    title: '作废时间',
                    dataIndex: 'voidedAt',
                    width: 140,
                    render: (v?: string) => v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '-'
                  },
                  {
                    title: '作废原因',
                    dataIndex: 'voidedReason',
                    width: 180,
                    render: (v?: string) => v || '-'
                  },
                  {
                    title: '替换状态',
                    key: 'replace',
                    width: 120,
                    render: (_: any, r: Bill) => (
                      r.replacedByBillId
                        ? <Tag color="purple">已重算替换</Tag>
                        : <Tag color="default">未重算</Tag>
                    )
                  }
                ]}
              />
            </div>
          ) : (
            <Empty description="暂无作废账单" />
          )}
        </Tabs.TabPane>

        <Tabs.TabPane tab={
          <span>
            <SyncOutlined spin={regenBills.length > 0} style={{ color: '#722ed1' }} />
            {' '}重算待纳入 ({regenBills.length})
            {regenBills.length > 0 && <Badge count={regenBills.length} size="small" style={{ marginLeft: 8 }} />}
          </span>
        } key="regen">
          {regenBills.length > 0 ? (
            <div>
              <Alert
                type="warning"
                showIcon
                icon={<BellOutlined />}
                message={`检测到 ${regenBills.length} 条重算账单尚未纳入当前对账`}
                description="这些账单是作废账单的重算版本，确认无误后可纳入对账。已确认/结算的对账建议走调整记录流程。"
                style={{ marginBottom: 12 }}
              />
              <Table
                size="small"
                dataSource={regenBills}
                rowKey="billId"
                pagination={false}
                scroll={{ x: 900 }}
                columns={[
                  { title: '房间', dataIndex: 'roomNumber', width: 70 },
                  { title: '租户', dataIndex: 'tenantName', width: 70 },
                  {
                    title: '应收金额',
                    dataIndex: 'totalAmount',
                    width: 110,
                    render: (v: number) => <strong style={{ color: '#1677ff' }}>¥{v.toFixed(2)}</strong>
                  },
                  {
                    title: '抽成金额',
                    dataIndex: 'commissionAmount',
                    width: 110,
                    render: (v: number) => <span style={{ color: '#fa8c16' }}>¥{v.toFixed(2)}</span>
                  },
                  {
                    title: '替代原账单',
                    dataIndex: 'replacesBillId',
                    width: 140,
                    render: (v?: string) => v ? <Text code style={{ fontSize: 11 }}>{v}</Text> : '-'
                  },
                  {
                    title: '操作',
                    key: 'action',
                    width: 200,
                    render: (_: any, r: any) => (
                      <Space>
                        {rec.status === 'draft' && (
                          <Button
                            type="primary"
                            size="small"
                            icon={<PlusOutlined />}
                            onClick={() => handleIncludeRegenBill(rec.id, r.billId)}
                          >
                            纳入对账
                          </Button>
                        )}
                        {rec.status !== 'draft' && (
                          <Tooltip title="已确认/已结算的对账，请使用调整记录流程">
                            <Button
                              size="small"
                              icon={<HistoryOutlined />}
                              onClick={() => setDetailTab('adjustments')}
                            >
                              发起调整
                            </Button>
                          </Tooltip>
                        )}
                      </Space>
                    )
                  }
                ]}
              />
            </div>
          ) : (
            <Empty description="暂无待纳入的重算账单" />
          )}
        </Tabs.TabPane>

        <Tabs.TabPane tab={
          <span><HistoryOutlined /> 调整记录 ({(rec.adjustments || []).length})</span>
        } key="adjustments">
          <div style={{ marginBottom: 12 }}>
            <Button
              type="primary"
              size="small"
              icon={<PlusOutlined />}
              onClick={handleAddAdjustment}
              disabled={rec.status === 'draft'}
            >
              发起调整
            </Button>
            {rec.status === 'draft' && (
              <span style={{ marginLeft: 12, color: '#999', fontSize: 12 }}>
                <InfoCircleOutlined /> 草稿状态可直接修改账单，无需发起调整
              </span>
            )}
          </div>
          {(rec.adjustments || []).length > 0 ? (
            <List
              size="small"
              bordered
              dataSource={[...(rec.adjustments || [])].reverse()}
              renderItem={(item) => (
                <List.Item key={item.id}>
                  <List.Item.Meta
                    avatar={
                      item.type === 'add_bill' ? <PlusOutlined style={{ color: '#52c41a' }} />
                        : item.type === 'remove_bill' ? <DeleteOutlined style={{ color: '#ff4d4f' }} />
                        : <EditOutlined style={{ color: '#1677ff' }} />
                    }
                    title={
                      <Space>
                        <Text strong>
                          {item.type === 'add_bill' ? '补录账单'
                            : item.type === 'remove_bill' ? '移除账单'
                            : '对账单修正'}
                        </Text>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {dayjs(item.createdAt).format('YYYY-MM-DD HH:mm')}
                        </Text>
                      </Space>
                    }
                    description={
                      <div>
                        <div style={{ marginBottom: 4 }}>{item.description}</div>
                        <Space size="middle">
                          <span>租金变化: <Text type={item.rentChange >= 0 ? 'success' : 'danger'}>
                            {item.rentChange >= 0 ? '+' : ''}¥{item.rentChange.toFixed(2)}
                          </Text></span>
                          <span>抽成变化: <Text type={item.commissionChange >= 0 ? 'success' : 'danger'}>
                            {item.commissionChange >= 0 ? '+' : ''}¥{item.commissionChange.toFixed(2)}
                          </Text></span>
                          <span>净额变化: <Text type={item.netChange >= 0 ? 'success' : 'danger'}>
                            {item.netChange >= 0 ? '+' : ''}¥{item.netChange.toFixed(2)}
                          </Text></span>
                        </Space>
                      </div>
                    }
                  />
                </List.Item>
              )}
            />
          ) : (
            <Empty description="暂无调整记录" />
          )}
        </Tabs.TabPane>

        <Tabs.TabPane tab={
          <span>
            <FileSearchOutlined style={{ color: '#fa8c16' }} /> 单据级差异核对
          </span>
        } key="itemized">
          {rec.variance?.itemized ? (() => {
            const itemized = rec.variance.itemized;
            const filteredRows = itemizedFilter === 'all'
              ? itemized.rows
              : itemized.rows.filter(r => r.status === itemizedFilter);
            return (
              <div>
                <Alert
                  type="info"
                  showIcon
                  icon={<FileSearchOutlined />}
                  message="逐笔单据核对结果"
                  description={
                    <Space size="middle" wrap>
                      <Tag color="green">完全一致 {itemized.matchedCount}</Tag>
                      <Tag color="orange">系统有、对账缺 {itemized.onlyInBillsCount}</Tag>
                      <Tag color="magenta">对账有、系统缺 {itemized.onlyInStatementCount}</Tag>
                      <Tag color="red">金额不一致 {itemized.amountMismatchCount}</Tag>
                      <Tag color="default">作废已排除 {itemized.voidedExcludedCount}</Tag>
                    </Space>
                  }
                  style={{ marginBottom: 12 }}
                />
                <div style={{ marginBottom: 12 }}>
                  <Space>
                    <span style={{ color: '#666', fontSize: 12 }}>筛选:</span>
                    <Select size="small" value={itemizedFilter} onChange={setItemizedFilter} style={{ width: 160 }}>
                      <Option value="all">全部单据 ({itemized.rows.length})</Option>
                      <Option value="matched">完全一致 ({itemized.matchedCount})</Option>
                      <Option value="only_in_bills">系统有、对账缺 ({itemized.onlyInBillsCount})</Option>
                      <Option value="only_in_statement">对账有、系统缺 ({itemized.onlyInStatementCount})</Option>
                      <Option value="amount_mismatch">金额不一致 ({itemized.amountMismatchCount})</Option>
                      <Option value="voided_excluded">作废已排除 ({itemized.voidedExcludedCount})</Option>
                    </Select>
                  </Space>
                </div>
                <Table
                  size="small"
                  dataSource={filteredRows}
                  rowKey="key"
                  pagination={{ pageSize: 8 }}
                  scroll={{ x: 1300 }}
                  columns={[
                    { title: '匹配状态', key: 'status', width: 140, render: (_: any, r: any) => renderMatchStatusTag(r.status) },
                    { title: '房间号', dataIndex: 'roomNumber', width: 80 },
                    { title: '租户', dataIndex: 'tenantName', width: 90 },
                    {
                      title: '系统账单租金',
                      dataIndex: 'billRent',
                      width: 110,
                      render: (v: number, r: any) => r.status === 'voided_excluded'
                        ? <span style={{ color: '#bfbfbf', textDecoration: 'line-through' }}>¥{v.toFixed(2)}</span>
                        : <strong>¥{v.toFixed(2)}</strong>
                    },
                    {
                      title: '系统账单抽成',
                      dataIndex: 'billCommission',
                      width: 110,
                      render: (v: number, r: any) => r.status === 'voided_excluded'
                        ? <span style={{ color: '#bfbfbf', textDecoration: 'line-through' }}>¥{v.toFixed(2)}</span>
                        : <span style={{ color: '#fa8c16' }}>¥{v.toFixed(2)}</span>
                    },
                    {
                      title: '系统账单净额',
                      dataIndex: 'billNet',
                      width: 110,
                      render: (v: number, r: any) => r.status === 'voided_excluded'
                        ? <span style={{ color: '#bfbfbf', textDecoration: 'line-through' }}>¥{v.toFixed(2)}</span>
                        : <span style={{ color: '#52c41a' }}>¥{v.toFixed(2)}</span>
                    },
                    {
                      title: '对账单租金',
                      dataIndex: 'statementRent',
                      width: 110,
                      render: (v?: number) => v !== undefined && v !== null ? `¥${v.toFixed(2)}` : '-'
                    },
                    {
                      title: '对账单抽成',
                      dataIndex: 'statementCommission',
                      width: 110,
                      render: (v?: number) => v !== undefined && v !== null ? `¥${v.toFixed(2)}` : '-'
                    },
                    {
                      title: '对账单净额',
                      dataIndex: 'statementNet',
                      width: 110,
                      render: (v?: number) => v !== undefined && v !== null ? `¥${v.toFixed(2)}` : '-'
                    },
                    {
                      title: '租金差额',
                      dataIndex: 'rentDiff',
                      width: 100,
                      render: (v: number) => Math.abs(v) < 0.01
                        ? <Tag color="green">0</Tag>
                        : <Tag color={v > 0 ? 'orange' : 'red'}>
                            {v > 0 ? '+' : ''}¥{v.toFixed(2)}
                          </Tag>
                    },
                    { title: '备注', dataIndex: 'remark', width: 160, render: (v?: string) => v || '-' }
                  ]}
                />
                <Divider style={{ margin: '16px 0 12px' }} />
                <Row gutter={16}>
                  <Col span={8}>
                    <Card size="small" title="系统账单汇总">
                      <Descriptions column={1} size="small">
                        <Descriptions.Item label="租金合计">¥{itemized.summary.billRentTotal.toFixed(2)}</Descriptions.Item>
                        <Descriptions.Item label="抽成合计">¥{itemized.summary.billCommissionTotal.toFixed(2)}</Descriptions.Item>
                        <Descriptions.Item label="净额合计">
                          <strong style={{ color: '#52c41a' }}>¥{itemized.summary.billNetTotal.toFixed(2)}</strong>
                        </Descriptions.Item>
                      </Descriptions>
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card size="small" title="渠道对账单汇总">
                      <Descriptions column={1} size="small">
                        <Descriptions.Item label="租金合计">¥{itemized.summary.statementRentTotal.toFixed(2)}</Descriptions.Item>
                        <Descriptions.Item label="抽成合计">¥{itemized.summary.statementCommissionTotal.toFixed(2)}</Descriptions.Item>
                        <Descriptions.Item label="净额合计">
                          <strong style={{ color: '#1677ff' }}>¥{itemized.summary.statementNetTotal.toFixed(2)}</strong>
                        </Descriptions.Item>
                      </Descriptions>
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card size="small" title="总差额（对账 - 系统）" style={{ borderColor: '#faad14' }}>
                      <Descriptions column={1} size="small">
                        <Descriptions.Item label="租金差额">
                          {Math.abs(itemized.summary.rentDiffTotal) < 0.01
                            ? <Tag color="green">0</Tag>
                            : <Tag color={itemized.summary.rentDiffTotal > 0 ? 'orange' : 'red'}>
                                {itemized.summary.rentDiffTotal > 0 ? '+' : ''}¥{itemized.summary.rentDiffTotal.toFixed(2)}
                              </Tag>}
                        </Descriptions.Item>
                        <Descriptions.Item label="抽成差额">
                          {Math.abs(itemized.summary.commissionDiffTotal) < 0.01
                            ? <Tag color="green">0</Tag>
                            : <Tag color={itemized.summary.commissionDiffTotal > 0 ? 'orange' : 'red'}>
                                {itemized.summary.commissionDiffTotal > 0 ? '+' : ''}¥{itemized.summary.commissionDiffTotal.toFixed(2)}
                              </Tag>}
                        </Descriptions.Item>
                        <Descriptions.Item label="净额差额">
                          {Math.abs(itemized.summary.netDiffTotal) < 0.01
                            ? <Tag color="green">0</Tag>
                            : <Tag color={itemized.summary.netDiffTotal > 0 ? 'orange' : 'red'}>
                                {itemized.summary.netDiffTotal > 0 ? '+' : ''}¥{itemized.summary.netDiffTotal.toFixed(2)}
                              </Tag>}
                        </Descriptions.Item>
                      </Descriptions>
                    </Card>
                  </Col>
                </Row>
                {!rec.isStatementEntered && (
                  <Alert
                    type="warning"
                    showIcon
                    icon={<WarningOutlined />}
                    message="尚未录入渠道对账单"
                    description="请先点击「录入对账单」填写渠道提供的逐笔金额，才能进行单据级核对。"
                    style={{ marginTop: 12 }}
                  />
                )}
              </div>
            );
          })() : (
            <Empty description="暂无单据级核对结果，点击「核差异」或录入对账单后自动生成" />
          )}
        </Tabs.TabPane>

        <Tabs.TabPane tab={
          <span>
            <FileTextOutlined style={{ color: '#13c2c2' }} /> 结算单
          </span>
        } key="settlement">
          {(() => {
            const settlement = rec.settlementId
              ? data.settlements.find(s => s.id === rec.settlementId)
              : undefined;
            if (!settlement) {
              return (
                <div>
                  <Alert
                    type="info"
                    showIcon
                    icon={<FileTextOutlined />}
                    message="尚未生成结算单"
                    description="对账确认后，可点击「生成结算单」进行结算并导出凭证。已确认状态方可结算。"
                    style={{ marginBottom: 16 }}
                  />
                  <Button
                    type="primary"
                    icon={<DollarOutlined />}
                    disabled={rec.status === 'draft'}
                    onClick={() => handleSettle(rec)}
                  >
                    {rec.status === 'draft' ? '草稿状态请先确认对账' : '生成结算单'}
                  </Button>
                </div>
              );
            }
            return (
              <div>
                <Row gutter={16} style={{ marginBottom: 16 }}>
                  <Col span={8}>
                    <Card size="small">
                      <Statistic
                        title={<span><DollarOutlined style={{ color: '#13c2c2' }} /> 最终应收净额</span>}
                        value={settlement.finalSettleAmount}
                        precision={2}
                        prefix="¥"
                        valueStyle={{ color: '#13c2c2' }}
                      />
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card size="small">
                      <Statistic
                        title="结算状态"
                        value={settlement.status === 'settled' ? '已完成结算' : '待结算'}
                        valueStyle={{ color: settlement.status === 'settled' ? '#52c41a' : '#fa8c16' }}
                      />
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card size="small">
                      <Statistic
                        title="生成时间"
                        value={dayjs(settlement.createdAt).format('MM-DD HH:mm')}
                      />
                    </Card>
                  </Col>
                </Row>
                <Row gutter={16} style={{ marginBottom: 16 }}>
                  <Col span={8}>
                    <Card size="small" title="渠道对账单" type="inner">
                      <Descriptions column={1} size="small">
                        <Descriptions.Item label="租金">¥{settlement.statementRent.toFixed(2)}</Descriptions.Item>
                        <Descriptions.Item label="抽成">¥{settlement.statementCommission.toFixed(2)}</Descriptions.Item>
                        <Descriptions.Item label="净额">¥{settlement.statementNet.toFixed(2)}</Descriptions.Item>
                      </Descriptions>
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card size="small" title="系统账单汇总" type="inner">
                      <Descriptions column={1} size="small">
                        <Descriptions.Item label="租金">¥{settlement.billsRent.toFixed(2)}</Descriptions.Item>
                        <Descriptions.Item label="抽成">¥{settlement.billsCommission.toFixed(2)}</Descriptions.Item>
                        <Descriptions.Item label="净额">¥{settlement.billsNet.toFixed(2)}</Descriptions.Item>
                      </Descriptions>
                    </Card>
                  </Col>
                  <Col span={8}>
                    <Card size="small" title="调整记录" type="inner">
                      <Descriptions column={1} size="small">
                        <Descriptions.Item label="笔数">{settlement.adjustmentCount} 笔</Descriptions.Item>
                        <Descriptions.Item label="租金调整">
                          {settlement.adjustmentsRent >= 0 ? '+' : ''}¥{settlement.adjustmentsRent.toFixed(2)}
                        </Descriptions.Item>
                        <Descriptions.Item label="抽成调整">
                          {settlement.adjustmentsCommission >= 0 ? '+' : ''}¥{settlement.adjustmentsCommission.toFixed(2)}
                        </Descriptions.Item>
                        <Descriptions.Item label="净额调整">
                          {settlement.adjustmentsNet >= 0 ? '+' : ''}¥{settlement.adjustmentsNet.toFixed(2)}
                        </Descriptions.Item>
                      </Descriptions>
                    </Card>
                  </Col>
                </Row>
                <Card size="small" title="最终结算金额" style={{ marginBottom: 16, borderColor: '#13c2c2', background: '#e6fffb' }}>
                  <Descriptions column={3} size="small">
                    <Descriptions.Item label="结算租金">
                      <strong style={{ color: '#1677ff', fontSize: 15 }}>¥{settlement.finalRent.toFixed(2)}</strong>
                    </Descriptions.Item>
                    <Descriptions.Item label="结算抽成">
                      <strong style={{ color: '#fa8c16', fontSize: 15 }}>¥{settlement.finalCommission.toFixed(2)}</strong>
                    </Descriptions.Item>
                    <Descriptions.Item label="应收净额">
                      <strong style={{ color: '#13c2c2', fontSize: 18 }}>¥{settlement.finalNet.toFixed(2)}</strong>
                    </Descriptions.Item>
                  </Descriptions>
                </Card>
                <Descriptions column={3} size="small" bordered style={{ marginBottom: 16 }}>
                  <Descriptions.Item label="关联账单">共 {settlement.billCount} 条，有效 {settlement.validBillCount} 条</Descriptions.Item>
                  <Descriptions.Item label="凭证编号">
                    <Text code>{settlement.id}</Text>
                  </Descriptions.Item>
                  {settlement.statementAttachment && (
                    <Descriptions.Item label="对账单附件">
                      <Space>
                        <PaperClipOutlined />
                        <Text>{settlement.statementAttachment.attachmentNo || '-'}</Text>
                        <Text type="secondary">{settlement.statementAttachment.sourceFileName}</Text>
                      </Space>
                    </Descriptions.Item>
                  )}
                </Descriptions>
                <Space wrap>
                  <Button
                    type="primary"
                    icon={<DownloadOutlined />}
                    onClick={handleExportVoucher}
                  >
                    导出对账结算凭证
                  </Button>
                  {settlement.status !== 'settled' && (
                    <Button
                      icon={<CheckCircleOutlined />}
                      onClick={handleMarkSettleDone}
                    >
                      标记完成结算
                    </Button>
                  )}
                  {settlement.settledAt && (
                    <Tag color="green">
                      已完成结算 · {dayjs(settlement.settledAt).format('YYYY-MM-DD HH:mm')}
                    </Tag>
                  )}
                </Space>
              </div>
            );
          })()}
        </Tabs.TabPane>
      </Tabs>
    );
  };

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">对账明细管理</h2>
        <Space>
          <Select
            value={period}
            onChange={setPeriod}
            style={{ width: 160 }}
            placeholder="选择账期"
          >
            {periodsWithBills.length > 0 ? periodsWithBills.map(p => (
              <Option key={p} value={p}>{p}</Option>
            )) : (
              <Option value={period}>{period}</Option>
            )}
          </Select>
          <DatePicker
            picker="month"
            value={dayjs(period)}
            onChange={(d) => d && setPeriod(d.format('YYYY-MM'))}
            style={{ width: 160 }}
          />
          <Button
            type="primary"
            icon={<ThunderboltOutlined />}
            onClick={handleBatchGenerate}
          >
            批量生成对账({pendingChannels.length})
          </Button>
        </Space>
      </div>

      {hasRegenPending && (
        <Alert
          type="warning"
          showIcon
          icon={<BellOutlined />}
          message={`${recStats.withRegen} 条对账有重算账单待纳入处理`}
          description="账单作废重算后，新账单需要确认是否纳入当前账期的对账。草稿状态可直接纳入，已确认/已结算的请使用调整记录。"
          style={{ marginBottom: 16 }}
          action={
            <Button size="small" type="primary" onClick={() => {
              const firstRec = data.reconciliations.find(
                r => r.period === period && (r.variance?.regenNotIncludedCount || 0) > 0
              );
              if (firstRec) {
                setViewingRec(firstRec);
                setDetailTab('regen');
              }
            }}>
              去处理
            </Button>
          }
        />
      )}

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={3}>
          <Card size="small">
            <Statistic
              title={<span><AuditOutlined style={{ marginRight: 4 }} />对账单数</span>}
              value={recStats.count}
              suffix="单"
            />
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small">
            <Statistic
              title={<span><FileAddOutlined style={{ marginRight: 4, color: '#1677ff' }} />已录对账单</span>}
              value={recStats.withStatement}
              suffix={`/ ${recStats.count}`}
              valueStyle={{ color: '#1677ff' }}
            />
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small">
            <Statistic
              title={<span><WarningOutlined style={{ marginRight: 4, color: '#ff4d4f' }} />存在差异</span>}
              value={recStats.withVariance}
              suffix={`/ ${recStats.count}`}
              valueStyle={{ color: recStats.withVariance > 0 ? '#ff4d4f' : '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small">
            <Statistic
              title={<span><SyncOutlined style={{ marginRight: 4, color: '#722ed1' }} />重算待处理</span>}
              value={recStats.withRegen}
              suffix="单"
              valueStyle={{ color: '#722ed1' }}
            />
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small">
            <Statistic
              title={<span><FileTextOutlined style={{ marginRight: 4, color: '#13c2c2' }} />结算单数</span>}
              value={recStats.settlementCount}
              suffix="单"
              valueStyle={{ color: '#13c2c2' }}
            />
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small">
            <Statistic title="租金总额" value={recStats.totalRent} precision={2} prefix="¥" />
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small">
            <Statistic
              title="抽成合计"
              value={recStats.totalCommission}
              precision={2}
              prefix="¥"
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col span={3}>
          <Card size="small">
            <Statistic
              title="应收净额合计"
              value={recStats.totalNet}
              precision={2}
              prefix="¥"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      <div className="table-container">
        <div style={{ marginBottom: 12 }}>
          <Space>
            <span style={{ color: '#666' }}>状态筛选:</span>
            <Select value={filterStatus} onChange={setFilterStatus} style={{ width: 140 }} size="small">
              <Option value="all">全部</Option>
              <Option value="draft">草稿</Option>
              <Option value="confirmed">已确认</Option>
              <Option value="settled">已结算</Option>
            </Select>
          </Space>
        </div>
        <Table
          columns={columns}
          dataSource={filteredRecs}
          rowKey="id"
          pagination={{ pageSize: 8 }}
          scroll={{ x: 2000 }}
        />
      </div>

      <Modal
        title={<span><FileSearchOutlined style={{ color: '#1677ff' }} /> 对账明细详情</span>}
        open={!!viewingRec}
        onCancel={() => setViewingRec(null)}
        width={1100}
        footer={[
          <Button key="close" onClick={() => setViewingRec(null)}>关闭</Button>,
          viewingRec && (
            <Button key="statement" icon={<EditOutlined />} onClick={() => handleOpenStatementModal(viewingRec)}>
              {viewingRec.isStatementEntered ? '修改对账单' : '录入对账单'}
            </Button>
          ),
          viewingRec?.status === 'draft' && (
            <Button key="confirm" type="primary" onClick={() => {
              handleConfirm(viewingRec);
            }}>确认对账</Button>
          ),
          viewingRec?.status === 'confirmed' && (
            <Button key="settle" type="primary" icon={<DollarOutlined />} onClick={() => {
              handleSettle(viewingRec);
            }}>生成结算单</Button>
          ),
          viewingRec?.status === 'settled' && viewingRec?.settlementId && (
            <Button key="view-settle" type="primary" icon={<FileTextOutlined />} onClick={() => {
              const st = data.settlements.find(s => s.id === viewingRec!.settlementId);
              if (st) {
                setViewingSettlement(st);
                setSettlementModalOpen(true);
              }
              setDetailTab('settlement');
            }}>查看结算单</Button>
          )
        ]}
      >
        {viewingRec && (
          <div>
            {renderDetailTabs(viewingRec)}
          </div>
        )}
      </Modal>

      <Modal
        title={<span><EditOutlined style={{ color: '#1677ff' }} /> 录入渠道对账单</span>}
        open={statementModalOpen}
        onCancel={() => setStatementModalOpen(false)}
        onOk={handleSaveStatement}
        width={880}
        okText="保存并核对差异"
      >
        {viewingRec && (
          <div>
            <Alert
              type="info"
              showIcon
              message={`渠道：${viewingRec.channelName} · 账期：${viewingRec.period}`}
              description="录入渠道提供的对账单金额，支持汇总录入或逐笔明细录入，系统将自动与账单汇总进行差异核对"
              style={{ marginBottom: 16 }}
            />
            <Tabs activeKey={statementModalTab} onChange={setStatementModalTab}>
              <Tabs.TabPane tab="金额汇总" key="summary">
                <Form form={statementForm} layout="vertical">
                  <Row gutter={16}>
                    <Col span={8}>
                      <Form.Item
                        label="对账单租金"
                        name="statementRent"
                        rules={[{ required: true, message: '请输入租金' }]}
                      >
                        <InputNumber
                          style={{ width: '100%' }}
                          min={0}
                          step={10}
                          precision={2}
                          prefix="¥"
                        />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item
                        label="对账单抽成"
                        name="statementCommission"
                        rules={[{ required: true, message: '请输入抽成' }]}
                      >
                        <InputNumber
                          style={{ width: '100%' }}
                          min={0}
                          step={10}
                          precision={2}
                          prefix="¥"
                        />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item
                        label="对账单净额"
                        name="statementNet"
                        rules={[{ required: true, message: '请输入净额' }]}
                      >
                        <InputNumber
                          style={{ width: '100%' }}
                          min={0}
                          step={10}
                          precision={2}
                          prefix="¥"
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                  {statementDetailRows.length > 0 && !statementSummaryMatch && (
                    <Alert
                      type="warning"
                      showIcon
                      icon={<WarningOutlined />}
                      message="逐笔明细汇总与金额汇总不一致"
                      description={
                        <div>
                          <div>逐笔汇总：租金 ¥{statementDetailSummary.rent.toFixed(2)} / 抽成 ¥{statementDetailSummary.comm.toFixed(2)} / 净额 ¥{statementDetailSummary.net.toFixed(2)}</div>
                          <div>金额汇总：租金 ¥{statementForm.getFieldValue('statementRent')?.toFixed(2) || '0.00'} / 抽成 ¥{statementForm.getFieldValue('statementCommission')?.toFixed(2) || '0.00'} / 净额 ¥{statementForm.getFieldValue('statementNet')?.toFixed(2) || '0.00'}</div>
                        </div>
                      }
                      style={{ marginBottom: 12 }}
                    />
                  )}
                  {statementDetailRows.length > 0 && statementSummaryMatch && (
                    <Alert
                      type="success"
                      showIcon
                      icon={<CheckCircleTwoTone twoToneColor="#52c41a" />}
                      message={`逐笔明细 ${statementDetailRows.length} 条，汇总与金额汇总完全一致`}
                      style={{ marginBottom: 12 }}
                    />
                  )}
                  <Divider style={{ margin: '8px 0 12px' }}>
                    <span style={{ fontSize: 12, color: '#999' }}>附件说明</span>
                  </Divider>
                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item label="附件编号" name="attachmentNo">
                        <Input placeholder="如 FD-2025-06-001" prefix={<PaperClipOutlined />} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item label="来源文件名" name="sourceFileName">
                        <Input placeholder="如 某渠道6月对账明细.xlsx" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item label="备注说明" name="statementRemark">
                    <TextArea rows={2} placeholder="差异原因说明、对账联系人等" />
                  </Form.Item>
                  <div style={{
                    padding: '10px 12px',
                    background: '#f5f5f5',
                    borderRadius: 6,
                    fontSize: 12
                  }}>
                    <Text type="secondary">
                      💡 系统账单汇总参考：
                      租金 ¥{viewingRec.totalRent.toFixed(2)} /
                      抽成 ¥{viewingRec.commissionAmount.toFixed(2)} /
                      净额 ¥{viewingRec.netIncome.toFixed(2)}
                    </Text>
                  </div>
                </Form>
              </Tabs.TabPane>

              <Tabs.TabPane tab={`逐笔明细${statementDetailRows.length > 0 ? ` (${statementDetailRows.length})` : ''}`} key="detail">
                <div style={{ marginBottom: 12 }}>
                  <Space wrap>
                    <Button
                      type="primary"
                      size="small"
                      icon={<PlusOutlined />}
                      onClick={addStatementDetailRow}
                    >
                      添加一行
                    </Button>
                    <Button
                      size="small"
                      icon={<ImportOutlined />}
                      onClick={importBillsToStatement}
                    >
                      从系统账单导入
                    </Button>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      按房间号或租户姓名自动匹配系统账单
                    </Text>
                  </Space>
                </div>

                {statementDetailRows.length > 0 && (
                  <>
                    <div style={{ marginBottom: 8 }}>
                      <Card size="small" style={{ background: '#f0f5ff', borderColor: '#91caff' }}>
                        <Row gutter={16}>
                          <Col span={8}>
                            <Statistic
                              title="逐笔租金汇总"
                              value={statementDetailSummary.rent}
                              precision={2}
                              prefix="¥"
                            />
                          </Col>
                          <Col span={8}>
                            <Statistic
                              title="逐笔抽成汇总"
                              value={statementDetailSummary.comm}
                              precision={2}
                              prefix="¥"
                              valueStyle={{ color: '#fa8c16' }}
                            />
                          </Col>
                          <Col span={8}>
                            <Statistic
                              title="逐笔净额汇总"
                              value={statementDetailSummary.net}
                              precision={2}
                              prefix="¥"
                              valueStyle={{ color: '#52c41a' }}
                            />
                          </Col>
                        </Row>
                      </Card>
                    </div>
                    {!statementSummaryMatch && (
                      <Alert
                        type="warning"
                        showIcon
                        icon={<WarningOutlined />}
                        message="与金额汇总 Tab 的数据不一致，保存时以逐笔明细为准"
                        style={{ marginBottom: 8 }}
                      />
                    )}
                  </>
                )}

                <div style={{ maxHeight: 420, overflow: 'auto' }}>
                  {statementDetailRows.length === 0 ? (
                    <Empty
                      description={
                        <span>
                          暂无明细，点击「添加一行」手动录入，或「从系统账单导入」批量生成
                        </span>
                      }
                      style={{ padding: '40px 0' }}
                    />
                  ) : (
                    <Table
                      size="small"
                      dataSource={statementDetailRows}
                      rowKey="key"
                      pagination={false}
                      columns={[
                        {
                          title: '房间号',
                          dataIndex: 'roomNumber',
                          width: 100,
                          render: (v: string, rec: any) => (
                            <Input
                              size="small"
                              value={v}
                              placeholder="如 A-101"
                              onChange={(e) => updateStatementDetailRow(rec.key, 'roomNumber', e.target.value)}
                            />
                          )
                        },
                        {
                          title: '租户',
                          dataIndex: 'tenantName',
                          width: 100,
                          render: (v: string, rec: any) => (
                            <Input
                              size="small"
                              value={v}
                              placeholder="如 张三"
                              onChange={(e) => updateStatementDetailRow(rec.key, 'tenantName', e.target.value)}
                            />
                          )
                        },
                        {
                          title: '对账单租金',
                          dataIndex: 'statementRent',
                          width: 130,
                          render: (v: number, rec: any) => (
                            <InputNumber
                              size="small"
                              style={{ width: '100%' }}
                              min={0}
                              precision={2}
                              prefix="¥"
                              value={v}
                              onChange={(val) => updateStatementDetailRow(rec.key, 'statementRent', Number(val) || 0)}
                            />
                          )
                        },
                        {
                          title: '对账单抽成',
                          dataIndex: 'statementCommission',
                          width: 130,
                          render: (v: number, rec: any) => (
                            <InputNumber
                              size="small"
                              style={{ width: '100%' }}
                              min={0}
                              precision={2}
                              prefix="¥"
                              value={v}
                              onChange={(val) => updateStatementDetailRow(rec.key, 'statementCommission', Number(val) || 0)}
                            />
                          )
                        },
                        {
                          title: '对账单净额',
                          dataIndex: 'statementNet',
                          width: 130,
                          render: (v: number, rec: any) => (
                            <InputNumber
                              size="small"
                              style={{ width: '100%' }}
                              min={0}
                              precision={2}
                              prefix="¥"
                              value={v}
                              onChange={(val) => updateStatementDetailRow(rec.key, 'statementNet', Number(val) || 0)}
                            />
                          )
                        },
                        {
                          title: '备注',
                          dataIndex: 'remark',
                          width: 150,
                          render: (v: string, rec: any) => (
                            <Input
                              size="small"
                              value={v}
                              placeholder="差异说明"
                              onChange={(e) => updateStatementDetailRow(rec.key, 'remark', e.target.value)}
                            />
                          )
                        },
                        {
                          title: '操作',
                          key: 'action',
                          width: 60,
                          fixed: 'right' as const,
                          render: (_: any, rec: any) => (
                            <Button
                              type="text"
                              size="small"
                              danger
                              icon={<DeleteOutlined />}
                              onClick={() => removeStatementDetailRow(rec.key)}
                            />
                          )
                        }
                      ]}
                    />
                  )}
                </div>

                {statementDetailRows.length > 0 && (
                  <div style={{ marginTop: 12, padding: '10px 12px', background: '#f5f5f5', borderRadius: 6, fontSize: 12 }}>
                    <Text type="secondary">
                      💡 系统账单汇总参考：
                      租金 ¥{viewingRec.totalRent.toFixed(2)} /
                      抽成 ¥{viewingRec.commissionAmount.toFixed(2)} /
                      净额 ¥{viewingRec.netIncome.toFixed(2)}
                    </Text>
                  </div>
                )}
              </Tabs.TabPane>
            </Tabs>
          </div>
        )}
      </Modal>

      <Modal
        title={<span><HistoryOutlined style={{ color: '#722ed1' }} /> 发起调整记录</span>}
        open={adjustmentModalOpen}
        onCancel={() => setAdjustmentModalOpen(false)}
        onOk={handleSaveAdjustment}
        width={520}
        okText="提交调整"
      >
        {viewingRec && (
          <div>
            <Alert
              type="warning"
              showIcon
              message="调整记录将附加在对账上，不会修改原账单数据"
              description="适用于已确认/已结算的对账需要调整的场景，保留历史追溯。"
              style={{ marginBottom: 16 }}
            />
            <Form form={adjustmentForm} layout="vertical">
              <Form.Item
                label="调整类型"
                name="type"
                rules={[{ required: true, message: '请选择调整类型' }]}
              >
                <Select>
                  <Option value="add_bill">补录账单（增加金额）</Option>
                  <Option value="remove_bill">移除账单（减少金额）</Option>
                  <Option value="statement_correction">对账单修正</Option>
                </Select>
              </Form.Item>
              <Form.Item
                label="调整说明"
                name="description"
                rules={[{ required: true, message: '请输入调整说明' }]}
              >
                <TextArea rows={2} placeholder="简要描述调整原因" />
              </Form.Item>
              <Row gutter={16}>
                <Col span={8}>
                  <Form.Item label="租金调整额" name="rentChange" initialValue={0}>
                    <InputNumber style={{ width: '100%' }} step={10} precision={2} prefix="¥" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="抽成调整额" name="commissionChange" initialValue={0}>
                    <InputNumber style={{ width: '100%' }} step={10} precision={2} prefix="¥" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="净额调整额" name="netChange" initialValue={0}>
                    <InputNumber style={{ width: '100%' }} step={10} precision={2} prefix="¥" />
                  </Form.Item>
                </Col>
              </Row>
            </Form>
          </div>
        )}
      </Modal>

      <Modal
        title={<span><FileTextOutlined style={{ color: '#13c2c2' }} /> 结算单详情</span>}
        open={settlementModalOpen}
        onCancel={() => setSettlementModalOpen(false)}
        width={860}
        footer={[
          <Button key="close" onClick={() => setSettlementModalOpen(false)}>关闭</Button>,
          viewingSettlement && viewingSettlement.status !== 'settled' && (
            <Button key="done" icon={<CheckCircleOutlined />} onClick={handleMarkSettleDone}>
              标记完成结算
            </Button>
          ),
          <Button key="export" type="primary" icon={<DownloadOutlined />} onClick={handleExportVoucher}>
            导出对账结算凭证
          </Button>
        ]}
      >
        {viewingSettlement && viewingRec && (
          <div>
            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title={<span><DollarOutlined style={{ color: '#13c2c2' }} /> 最终应收净额</span>}
                    value={viewingSettlement.finalSettleAmount}
                    precision={2}
                    prefix="¥"
                    valueStyle={{ color: '#13c2c2' }}
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title="结算状态"
                    value={viewingSettlement.status === 'settled' ? '已完成结算' : '待结算'}
                    valueStyle={{ color: viewingSettlement.status === 'settled' ? '#52c41a' : '#fa8c16' }}
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title="生成时间"
                    value={dayjs(viewingSettlement.createdAt).format('MM-DD HH:mm')}
                  />
                </Card>
              </Col>
            </Row>
            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col span={8}>
                <Card size="small" title="渠道对账单" type="inner">
                  <Descriptions column={1} size="small">
                    <Descriptions.Item label="租金">¥{viewingSettlement.statementRent.toFixed(2)}</Descriptions.Item>
                    <Descriptions.Item label="抽成">¥{viewingSettlement.statementCommission.toFixed(2)}</Descriptions.Item>
                    <Descriptions.Item label="净额">¥{viewingSettlement.statementNet.toFixed(2)}</Descriptions.Item>
                  </Descriptions>
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small" title="系统账单汇总" type="inner">
                  <Descriptions column={1} size="small">
                    <Descriptions.Item label="租金">¥{viewingSettlement.billsRent.toFixed(2)}</Descriptions.Item>
                    <Descriptions.Item label="抽成">¥{viewingSettlement.billsCommission.toFixed(2)}</Descriptions.Item>
                    <Descriptions.Item label="净额">¥{viewingSettlement.billsNet.toFixed(2)}</Descriptions.Item>
                  </Descriptions>
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small" title="调整记录" type="inner">
                  <Descriptions column={1} size="small">
                    <Descriptions.Item label="笔数">{viewingSettlement.adjustmentCount} 笔</Descriptions.Item>
                    <Descriptions.Item label="租金调整">
                      {viewingSettlement.adjustmentsRent >= 0 ? '+' : ''}¥{viewingSettlement.adjustmentsRent.toFixed(2)}
                    </Descriptions.Item>
                    <Descriptions.Item label="抽成调整">
                      {viewingSettlement.adjustmentsCommission >= 0 ? '+' : ''}¥{viewingSettlement.adjustmentsCommission.toFixed(2)}
                    </Descriptions.Item>
                    <Descriptions.Item label="净额调整">
                      {viewingSettlement.adjustmentsNet >= 0 ? '+' : ''}¥{viewingSettlement.adjustmentsNet.toFixed(2)}
                    </Descriptions.Item>
                  </Descriptions>
                </Card>
              </Col>
            </Row>
            <Card size="small" title="最终结算金额" style={{ marginBottom: 16, borderColor: '#13c2c2', background: '#e6fffb' }}>
              <Descriptions column={3} size="small">
                <Descriptions.Item label="结算租金">
                  <strong style={{ color: '#1677ff', fontSize: 15 }}>¥{viewingSettlement.finalRent.toFixed(2)}</strong>
                </Descriptions.Item>
                <Descriptions.Item label="结算抽成">
                  <strong style={{ color: '#fa8c16', fontSize: 15 }}>¥{viewingSettlement.finalCommission.toFixed(2)}</strong>
                </Descriptions.Item>
                <Descriptions.Item label="应收净额">
                  <strong style={{ color: '#13c2c2', fontSize: 18 }}>¥{viewingSettlement.finalNet.toFixed(2)}</strong>
                </Descriptions.Item>
              </Descriptions>
            </Card>
            <Descriptions column={2} size="small" bordered>
              <Descriptions.Item label="账期">{viewingSettlement.period}</Descriptions.Item>
              <Descriptions.Item label="渠道">{viewingSettlement.channelName}</Descriptions.Item>
              <Descriptions.Item label="关联账单">共 {viewingSettlement.billCount} 条，有效 {viewingSettlement.validBillCount} 条</Descriptions.Item>
              <Descriptions.Item label="凭证编号">
                <Text code>{viewingSettlement.id}</Text>
              </Descriptions.Item>
              {viewingSettlement.statementAttachment && (
                <>
                  <Descriptions.Item label="对账单附件编号">
                    <Space>
                      <PaperClipOutlined />
                      <Text code>{viewingSettlement.statementAttachment.attachmentNo}</Text>
                    </Space>
                  </Descriptions.Item>
                  <Descriptions.Item label="附件来源文件">{viewingSettlement.statementAttachment.sourceFileName}</Descriptions.Item>
                </>
              )}
              {viewingRec.statementRemark && (
                <Descriptions.Item label="备注" span={2}>
                  {viewingRec.statementRemark}
                </Descriptions.Item>
              )}
              {viewingSettlement.settledAt && (
                <Descriptions.Item label="结算时间" span={2}>
                  <Tag color="green">
                    {dayjs(viewingSettlement.settledAt).format('YYYY-MM-DD HH:mm:ss')}
                  </Tag>
                </Descriptions.Item>
              )}
            </Descriptions>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ReconciliationPage;
