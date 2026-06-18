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
  Empty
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
  ArrowDownOutlined
} from '@ant-design/icons';
import { useAppStore } from '../store/useAppStore';
import { Reconciliation, Bill } from '@/shared/types';
import {
  generateReconciliation,
  countMonthlyContracts,
  calculateReconciliationVariance,
  isContractInMonth
} from '@/shared/billingService';
import dayjs from 'dayjs';

const { Option } = Select;

const ReconciliationPage: React.FC = () => {
  const {
    data,
    addReconciliations,
    updateReconciliation,
    deleteReconciliation,
    refreshReconciliationVariance
  } = useAppStore();

  const [period, setPeriod] = useState<string>(dayjs().format('YYYY-MM'));
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [viewingRec, setViewingRec] = useState<Reconciliation | null>(null);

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
    return {
      count: periodRecs.length,
      totalRent: periodRecs.reduce((s, r) => s + r.totalRent, 0),
      totalCommission: periodRecs.reduce((s, r) => s + r.commissionAmount, 0),
      totalNet: periodRecs.reduce((s, r) => s + r.netIncome, 0),
      settled: periodRecs.filter(r => r.status === 'settled').length,
      withVariance: periodRecs.filter(r => r.variance?.hasVariance).length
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

  const handleRefreshVariance = (rec: Reconciliation) => {
    refreshReconciliationVariance(rec.id);
    message.success('已刷新差异核对');
  };

  const getBillsForRec = (rec: Reconciliation): Bill[] => {
    return data.bills.filter(b => rec.bills.includes(b.id));
  };

  const getValidBillsForRec = (rec: Reconciliation): Bill[] => {
    return getBillsForRec(rec).filter(b => b.status !== 'voided');
  };

  const renderVarianceTag = (rec: Reconciliation) => {
    if (!rec.variance) {
      return <Tag>未核对</Tag>;
    }
    if (rec.variance.hasVariance) {
      return (
        <Tooltip title={`租金差:¥${rec.variance.rentVariance.toFixed(2)} 抽成差:¥${rec.variance.commissionVariance.toFixed(2)}`}>
          <Tag color="red" icon={<WarningOutlined />}>有差异</Tag>
        </Tooltip>
      );
    }
    return (
      <Tag color="green" icon={<CheckCircleTwoTone twoToneColor="#52c41a" />}>一致</Tag>
    );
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
      title: '租金总额',
      dataIndex: 'totalRent',
      key: 'totalRent',
      width: 110,
      render: (v: number) => `¥${v.toFixed(2)}`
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
      width: 240,
      fixed: 'right' as const,
      render: (_: any, record: Reconciliation) => (
        <Space size="small" wrap>
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => setViewingRec(record)}>
            查看
          </Button>
          <Button
            type="link"
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => handleRefreshVariance(record)}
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
          <Popconfirm title="确定删除？" onConfirm={() => { deleteReconciliation(record.id); message.success('删除成功'); }}>
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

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

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={4}>
          <Card size="small">
            <Statistic
              title={<span><AuditOutlined style={{ marginRight: 4 }} />对账单数</span>}
              value={recStats.count}
              suffix="单"
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic
              title={<span><WarningOutlined style={{ marginRight: 4, color: '#ff4d4f' }} />存在差异</span>}
              value={recStats.withVariance}
              suffix={`/ ${recStats.count}`}
              valueStyle={{ color: recStats.withVariance > 0 ? '#ff4d4f' : '#52c41a' }}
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
        <Col span={4}>
          <Card size="small">
            <Statistic
              title={<span><CheckCircleOutlined style={{ marginRight: 4, color: '#52c41a' }} />已结算</span>}
              value={recStats.settled}
              suffix={`/ ${recStats.count}`}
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
          scroll={{ x: 1500 }}
        />
      </div>

      <Modal
        title={<span><FileSearchOutlined style={{ color: '#1677ff' }} /> 对账明细详情与差异核对</span>}
        open={!!viewingRec}
        onCancel={() => setViewingRec(null)}
        width={900}
        footer={[
          <Button key="close" onClick={() => setViewingRec(null)}>关闭</Button>,
          viewingRec?.status === 'draft' && (
            <Button key="confirm" type="primary" onClick={() => {
              handleConfirm(viewingRec);
              setViewingRec(null);
            }}>确认对账</Button>
          ),
          viewingRec?.status === 'confirmed' && (
            <Button key="settle" type="primary" onClick={() => {
              handleSettle(viewingRec);
              setViewingRec(null);
            }}>完成结算</Button>
          )
        ]}
      >
        {viewingRec && (
          <div>
            <Row gutter={16}>
              <Col span={12}>
                <Card size="small" title="对账单信息" style={{ marginBottom: 16 }}>
                  <Descriptions column={1} size="small" bordered>
                    <Descriptions.Item label="账期">{viewingRec.period}</Descriptions.Item>
                    <Descriptions.Item label="渠道">{viewingRec.channelName}</Descriptions.Item>
                    <Descriptions.Item label="当月签约量">
                      <strong style={{ color: '#1677ff' }}>{viewingRec.totalContracts} 单</strong>
                    </Descriptions.Item>
                    <Descriptions.Item label="适用抽成比例">
                      <Tag color="orange">{(viewingRec.commissionRate * 100).toFixed(1)}%</Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="状态">
                      {viewingRec.status === 'draft' && <Tag>草稿</Tag>}
                      {viewingRec.status === 'confirmed' && <Tag color="processing">已确认</Tag>}
                      {viewingRec.status === 'settled' && <Tag color="success">已结算</Tag>}
                    </Descriptions.Item>
                  </Descriptions>
                </Card>
              </Col>
              <Col span={12}>
                <Card size="small" title="差异核对结果" style={{ marginBottom: 16 }}>
                  {viewingRec.variance ? (
                    viewingRec.variance.hasVariance ? (
                      <div>
                        <Alert
                          type="error"
                          showIcon
                          icon={<CloseCircleTwoTone twoToneColor="#ff4d4f" />}
                          message="检测到差异"
                          description="对账单金额与账单汇总不一致，请核查每一笔来源"
                          style={{ marginBottom: 12 }}
                        />
                        <Descriptions column={1} size="small" bordered>
                          <Descriptions.Item label="对账单租金 / 账单汇总">
                            ¥{viewingRec.totalRent.toFixed(2)} / ¥{viewingRec.variance.billsTotalRent.toFixed(2)}
                            {viewingRec.variance.rentVariance !== 0 && (
                              <Tag color={viewingRec.variance.rentVariance > 0 ? 'orange' : 'green'} style={{ marginLeft: 8 }}>
                                {viewingRec.variance.rentVariance > 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                                ¥{Math.abs(viewingRec.variance.rentVariance).toFixed(2)}
                              </Tag>
                            )}
                          </Descriptions.Item>
                          <Descriptions.Item label="对账单抽成 / 账单汇总">
                            ¥{viewingRec.commissionAmount.toFixed(2)} / ¥{viewingRec.variance.billsTotalCommission.toFixed(2)}
                            {viewingRec.variance.commissionVariance !== 0 && (
                              <Tag color={viewingRec.variance.commissionVariance > 0 ? 'orange' : 'green'} style={{ marginLeft: 8 }}>
                                {viewingRec.variance.commissionVariance > 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                                ¥{Math.abs(viewingRec.variance.commissionVariance).toFixed(2)}
                              </Tag>
                            )}
                          </Descriptions.Item>
                          <Descriptions.Item label="对账单净额 / 账单汇总">
                            ¥{viewingRec.netIncome.toFixed(2)} / ¥{viewingRec.variance.billsTotalNet.toFixed(2)}
                            {viewingRec.variance.netVariance !== 0 && (
                              <Tag color={viewingRec.variance.netVariance > 0 ? 'orange' : 'green'} style={{ marginLeft: 8 }}>
                                {viewingRec.variance.netVariance > 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                                ¥{Math.abs(viewingRec.variance.netVariance).toFixed(2)}
                              </Tag>
                            )}
                          </Descriptions.Item>
                          <Descriptions.Item label="有效账单数">
                            {viewingRec.variance.billsBillCount} 条（不含作废）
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
                          <Descriptions.Item label="租金核对">一致 (¥{viewingRec.variance.billsTotalRent.toFixed(2)})</Descriptions.Item>
                          <Descriptions.Item label="抽成核对">一致 (¥{viewingRec.variance.billsTotalCommission.toFixed(2)})</Descriptions.Item>
                          <Descriptions.Item label="净额核对">一致 (¥{viewingRec.variance.billsTotalNet.toFixed(2)})</Descriptions.Item>
                          <Descriptions.Item label="有效账单数">{viewingRec.variance.billsBillCount} 条</Descriptions.Item>
                        </Descriptions>
                      </div>
                    )
                  ) : (
                    <Empty description="未进行差异核对" />
                  )}
                </Card>
              </Col>
            </Row>

            <Divider orientation="left" style={{ margin: '8px 0' }}>
              <strong><RiseOutlined style={{ color: '#fa8c16' }} /> 金额汇总</strong>
            </Divider>

            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col span={8}>
                <Card size="small" style={{ textAlign: 'center' }}>
                  <div style={{ color: '#666', fontSize: 12 }}>租金总额</div>
                  <div style={{ fontSize: 22, fontWeight: 600, color: '#1677ff' }}>¥{viewingRec.totalRent.toFixed(2)}</div>
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small" style={{ textAlign: 'center' }}>
                  <div style={{ color: '#666', fontSize: 12 }}>渠道抽成</div>
                  <div style={{ fontSize: 22, fontWeight: 600, color: '#fa8c16' }}>¥{viewingRec.commissionAmount.toFixed(2)}</div>
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small" style={{ textAlign: 'center' }}>
                  <div style={{ color: '#666', fontSize: 12 }}>实收净额</div>
                  <div style={{ fontSize: 22, fontWeight: 600, color: '#52c41a' }}>¥{viewingRec.netIncome.toFixed(2)}</div>
                </Card>
              </Col>
            </Row>

            <Divider orientation="left" style={{ margin: '8px 0 16px' }}>
              <strong><FileSearchOutlined /> 每笔来源明细（共 {getBillsForRec(viewingRec).length} 条账单记录）</strong>
            </Divider>

            {getBillsForRec(viewingRec).length > 0 ? (
              <div>
                {getBillsForRec(viewingRec).filter(b => b.status === 'voided').length > 0 && (
                  <Alert
                    type="warning"
                    showIcon
                    message={`含 ${getBillsForRec(viewingRec).filter(b => b.status === 'voided').length} 条作废账单，已自动排除不计入汇总`}
                    style={{ marginBottom: 12 }}
                  />
                )}
                <Table
                  size="small"
                  dataSource={getBillsForRec(viewingRec)}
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
                      render: (v: number, r: Bill) => (
                        <span style={{ color: r.status === 'voided' ? '#bfbfbf' : '#1677ff', textDecoration: r.status === 'voided' ? 'line-through' : 'none' }}>
                          ¥{v.toFixed(2)}
                        </span>
                      )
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
                      render: (v: number, r: Bill) => (
                        <span style={{ color: r.status === 'voided' ? '#bfbfbf' : '#fa8c16', textDecoration: r.status === 'voided' ? 'line-through' : 'none' }}>
                          ¥{v.toFixed(2)}
                        </span>
                      )
                    },
                    {
                      title: '实收净额',
                      dataIndex: 'netIncome',
                      width: 100,
                      render: (v: number, r: Bill) => (
                        <span style={{ color: r.status === 'voided' ? '#bfbfbf' : '#52c41a', textDecoration: r.status === 'voided' ? 'line-through' : 'none', fontWeight: 600 }}>
                          ¥{v.toFixed(2)}
                        </span>
                      )
                    },
                    {
                      title: '状态',
                      dataIndex: 'status',
                      width: 80,
                      render: (v: string) => {
                        const m: any = { pending: 'orange', paid: 'green', overdue: 'red', voided: 'default' };
                        const l: any = { pending: '待付', paid: '已付', overdue: '逾期', voided: '作废' };
                        return <Tag color={m[v]}>{l[v]}</Tag>;
                      }
                    },
                    {
                      title: '计费规则',
                      key: 'rule',
                      width: 120,
                      render: (_: any, r: Bill) => {
                        const c = data.contracts.find(ct => ct.id === r.contractId);
                        const rule = data.billingRules.find(rr => rr.id === c?.ruleId);
                        return (
                          <Tooltip title={rule?.description || rule?.name}>
                            <span style={{ color: '#666', fontSize: 12 }}>{rule?.name || '-'}</span>
                          </Tooltip>
                        );
                      }
                    }
                  ]}
                  footer={() => {
                    const valid = getValidBillsForRec(viewingRec);
                    return (
                      <Table.Summary fixed>
                        <Table.Summary.Row>
                          <Table.Summary.Cell index={0} colSpan={4} align="right"><strong>有效账单 {valid.length} 条合计：</strong></Table.Summary.Cell>
                          <Table.Summary.Cell index={4} align="right">
                            <strong style={{ color: '#1677ff' }}>¥{valid.reduce((s, b) => s + b.totalAmount, 0).toFixed(2)}</strong>
                          </Table.Summary.Cell>
                          <Table.Summary.Cell index={5} />
                          <Table.Summary.Cell index={6} align="right">
                            <strong style={{ color: '#fa8c16' }}>¥{valid.reduce((s, b) => s + b.commissionAmount, 0).toFixed(2)}</strong>
                          </Table.Summary.Cell>
                          <Table.Summary.Cell index={7} align="right">
                            <strong style={{ color: '#52c41a' }}>¥{valid.reduce((s, b) => s + b.netIncome, 0).toFixed(2)}</strong>
                          </Table.Summary.Cell>
                          <Table.Summary.Cell index={8} colSpan={2} />
                        </Table.Summary.Row>
                      </Table.Summary>
                    );
                  }}
                />
              </div>
            ) : (
              <Empty description="暂无关联账单" />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ReconciliationPage;
