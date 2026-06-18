import React, { useState, useMemo } from 'react';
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
  BellOutlined
} from '@ant-design/icons';
import { useAppStore } from '../store/useAppStore';
import { Reconciliation, Bill, ReconciliationVariance, VarianceDetailType } from '@/shared/types';
import {
  generateReconciliation,
  countMonthlyContracts,
  calculateReconciliationVariance,
  isContractInMonth
} from '@/shared/billingService';
import dayjs from 'dayjs';

const { Option } = Select;
const { TextArea } = Input;
const { Text, Paragraph } = Typography;

const ReconciliationPage: React.FC = () => {
  const {
    data,
    addReconciliations,
    updateReconciliation,
    deleteReconciliation,
    refreshReconciliationVariance,
    enterReconciliationStatement,
    addReconciliationAdjustment,
    includeBillInReconciliation
  } = useAppStore();

  const [period, setPeriod] = useState<string>(dayjs().format('YYYY-MM'));
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [viewingRec, setViewingRec] = useState<Reconciliation | null>(null);
  const [statementModalOpen, setStatementModalOpen] = useState(false);
  const [adjustmentModalOpen, setAdjustmentModalOpen] = useState(false);
  const [statementForm] = Form.useForm();
  const [adjustmentForm] = Form.useForm();
  const [detailTab, setDetailTab] = useState<string>('overview');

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
    return {
      count: periodRecs.length,
      totalRent: periodRecs.reduce((s, r) => s + r.totalRent, 0),
      totalCommission: periodRecs.reduce((s, r) => s + r.commissionAmount, 0),
      totalNet: periodRecs.reduce((s, r) => s + r.netIncome, 0),
      settled: periodRecs.filter(r => r.status === 'settled').length,
      withVariance,
      withStatement,
      withRegen
    };
  }, [data.reconciliations, period]);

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
      statementRemark: rec.statementRemark || ''
    });
    setStatementModalOpen(true);
  };

  const handleSaveStatement = async () => {
    try {
      const values = await statementForm.validateFields();
      if (!viewingRec) return;
      enterReconciliationStatement(viewingRec.id, values);
      const updated = data.reconciliations.find(r => r.id === viewingRec.id);
      if (updated) {
        setViewingRec(updated);
      }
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
    const variance = calculateReconciliationVariance(
      rec,
      data.bills.filter(b => rec.bills.includes(b.id))
    );
    if (variance.hasVariance) {
      Modal.warning({
        title: '存在差异，无法结算',
        content: '请先确认差异并完成对账确认后再进行结算。'
      });
      return;
    }
    updateReconciliation(rec.id, {
      status: 'settled',
      settledAt: new Date().toISOString(),
      variance
    });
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
      title: '操作',
      key: 'actions',
      width: 320,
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
              结算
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
        <Col span={4}>
          <Card size="small">
            <Statistic title="租金总额" value={recStats.totalRent} precision={2} prefix="¥" />
          </Card>
        </Col>
        <Col span={4}>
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
        <Col span={4}>
          <Card size="small">
            <Statistic
              title="实收净额合计"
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
          scroll={{ x: 1800 }}
        />
      </div>

      <Modal
        title={<span><FileSearchOutlined style={{ color: '#1677ff' }} /> 对账明细详情</span>}
        open={!!viewingRec}
        onCancel={() => setViewingRec(null)}
        width={1000}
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
            <Button key="settle" type="primary" onClick={() => {
              handleSettle(viewingRec);
            }}>完成结算</Button>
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
        width={520}
        okText="保存并核对差异"
      >
        {viewingRec && (
          <div>
            <Alert
              type="info"
              showIcon
              message={`渠道：${viewingRec.channelName} · 账期：${viewingRec.period}`}
              description="录入渠道提供的对账单金额，系统将自动与账单汇总进行差异核对"
              style={{ marginBottom: 16 }}
            />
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
              <Form.Item label="备注说明" name="statementRemark">
                <TextArea rows={3} placeholder="对账单附件编号、差异原因说明等" />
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
    </div>
  );
};

export default ReconciliationPage;
