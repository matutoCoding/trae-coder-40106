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
  List
} from 'antd';
import {
  ThunderboltOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  AuditOutlined,
  DollarOutlined,
  FileSearchOutlined
} from '@ant-design/icons';
import { useAppStore } from '../store/useAppStore';
import { Reconciliation, Bill } from '@/shared/types';
import { generateReconciliation, countMonthlyContracts, calculateCommissionRate } from '@/shared/billingService';
import dayjs from 'dayjs';

const { Option } = Select;

const ReconciliationPage: React.FC = () => {
  const { data, addReconciliations, updateReconciliation, deleteReconciliation } = useAppStore();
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
      settled: periodRecs.filter(r => r.status === 'settled').length
    };
  }, [data.reconciliations, period]);

  const pendingChannels = useMemo(() => {
    const existingChannelIds = new Set(
      data.reconciliations.filter(r => r.period === period).map(r => r.channelId)
    );
    return data.channels.filter(c => {
      if (!c.isActive) return false;
      const hasBills = data.bills.some(b => b.billingMonth === period &&
        data.contracts.find(c2 => c2.id === b.contractId)?.channelId === c.id);
      const hasContracts = countMonthlyContracts(data.contracts, c.id, period) > 0;
      return !existingChannelIds.has(c.id) && (hasBills || hasContracts);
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
      onOk: () => {
        const recs = pendingChannels.map(channel => {
          const channelBills = data.bills.filter(b => {
            const contract = data.contracts.find(c => c.id === b.contractId);
            return contract?.channelId === channel.id && b.billingMonth === period;
          });
          return generateReconciliation(period, channel, channelBills, data.contracts);
        });
        addReconciliations(recs.map(r => ({ ...r })));
        message.success(`成功生成 ${recs.length} 条对账明细`);
      }
    });
  };

  const handleConfirm = (rec: Reconciliation) => {
    updateReconciliation(rec.id, { status: 'confirmed', confirmedAt: new Date().toISOString() });
    message.success('已确认对账');
  };

  const handleSettle = (rec: Reconciliation) => {
    updateReconciliation(rec.id, { status: 'settled', settledAt: new Date().toISOString() });
    message.success('已完成结算');
  };

  const getBillsForRec = (rec: Reconciliation): Bill[] => {
    return data.bills.filter(b => rec.bills.includes(b.id));
  };

  const columns = [
    {
      title: '账期',
      dataIndex: 'period',
      key: 'period',
      width: 100
    },
    {
      title: '渠道名称',
      dataIndex: 'channelName',
      key: 'channelName',
      width: 140
    },
    {
      title: '当月签约量',
      dataIndex: 'totalContracts',
      key: 'totalContracts',
      width: 110,
      render: (v: number) => <strong style={{ color: '#1677ff' }}>{v} 单</strong>
    },
    {
      title: '抽成比例',
      dataIndex: 'commissionRate',
      key: 'commissionRate',
      width: 100,
      render: (v: number) => (
        <Tag color="orange" style={{ fontSize: 13 }}>{(v * 100).toFixed(1)}%</Tag>
      )
    },
    {
      title: '租金总额',
      dataIndex: 'totalRent',
      key: 'totalRent',
      width: 120,
      render: (v: number) => `¥${v.toFixed(2)}`
    },
    {
      title: '渠道抽成',
      dataIndex: 'commissionAmount',
      key: 'commissionAmount',
      width: 120,
      render: (v: number) => <span style={{ color: '#fa8c16' }}>¥{v.toFixed(2)}</span>
    },
    {
      title: '实收净额',
      dataIndex: 'netIncome',
      key: 'netIncome',
      width: 120,
      render: (v: number) => <strong style={{ color: '#52c41a' }}>¥{v.toFixed(2)}</strong>
    },
    {
      title: '账单数量',
      key: 'billCount',
      width: 90,
      render: (_: any, r: Reconciliation) => r.bills.length + ' 条'
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (v: string) => {
        const map: any = { draft: 'default', confirmed: 'processing', settled: 'success' };
        const label: any = { draft: '草稿', confirmed: '已确认', settled: '已结算' };
        return <Tag color={map[v]}>{label[v]}</Tag>;
      }
    },
    {
      title: '操作',
      key: 'actions',
      width: 220,
      render: (_: any, record: Reconciliation) => (
        <Space size="small">
          <Button type="link" icon={<EyeOutlined />} onClick={() => setViewingRec(record)}>
            查看
          </Button>
          {record.status === 'draft' && (
            <Button type="link" icon={<CheckCircleOutlined />} onClick={() => handleConfirm(record)}>
              确认
            </Button>
          )}
          {record.status === 'confirmed' && (
            <Button type="link" icon={<DollarOutlined />} onClick={() => handleSettle(record)}>
              结算
            </Button>
          )}
          <Popconfirm title="确定删除此对账？" onConfirm={() => { deleteReconciliation(record.id); message.success('删除成功'); }}>
            <Button type="link" danger icon={<DeleteOutlined />}>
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
        <Col span={5}>
          <Card size="small">
            <Statistic
              title={<span><AuditOutlined style={{ marginRight: 4 }} />对账单数</span>}
              value={recStats.count}
              suffix="单"
            />
          </Card>
        </Col>
        <Col span={5}>
          <Card size="small">
            <Statistic
              title="租金总额"
              value={recStats.totalRent}
              precision={2}
              prefix="¥"
            />
          </Card>
        </Col>
        <Col span={5}>
          <Card size="small">
            <Statistic
              title="渠道抽成合计"
              value={recStats.totalCommission}
              precision={2}
              prefix="¥"
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col span={5}>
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
        />
      </div>

      <Modal
        title={<span><FileSearchOutlined style={{ color: '#1677ff' }} /> 对账明细详情</span>}
        open={!!viewingRec}
        onCancel={() => setViewingRec(null)}
        width={800}
        footer={[
          <Button key="close" onClick={() => setViewingRec(null)}>关闭</Button>,
          viewingRec?.status === 'draft' && (
            <Button key="confirm" type="primary" onClick={() => {
              handleConfirm(viewingRec);
              setViewingRec({ ...viewingRec, status: 'confirmed' });
            }}>确认对账</Button>
          ),
          viewingRec?.status === 'confirmed' && (
            <Button key="settle" type="primary" onClick={() => {
              handleSettle(viewingRec);
              setViewingRec({ ...viewingRec, status: 'settled' });
            }}>完成结算</Button>
          )
        ]}
      >
        {viewingRec && (
          <div>
            <Descriptions column={2} bordered size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label="账期">{viewingRec.period}</Descriptions.Item>
              <Descriptions.Item label="渠道">{viewingRec.channelName}</Descriptions.Item>
              <Descriptions.Item label="当月签约量">
                <strong style={{ color: '#1677ff' }}>{viewingRec.totalContracts} 单</strong>
              </Descriptions.Item>
              <Descriptions.Item label="适用抽成比例">
                <Tag color="orange">{(viewingRec.commissionRate * 100).toFixed(1)}%</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="租金总额">¥{viewingRec.totalRent.toFixed(2)}</Descriptions.Item>
              <Descriptions.Item label="渠道抽成">
                <span style={{ color: '#fa8c16' }}>¥{viewingRec.commissionAmount.toFixed(2)}</span>
              </Descriptions.Item>
              <Descriptions.Item label="实收净额" span={2}>
                <strong style={{ color: '#52c41a', fontSize: 16 }}>¥{viewingRec.netIncome.toFixed(2)}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="状态">
                {viewingRec.status === 'draft' && <Tag>草稿</Tag>}
                {viewingRec.status === 'confirmed' && <Tag color="processing">已确认</Tag>}
                {viewingRec.status === 'settled' && <Tag color="success">已结算</Tag>}
              </Descriptions.Item>
              <Descriptions.Item label="关联账单数">{viewingRec.bills.length} 条</Descriptions.Item>
            </Descriptions>

            <Divider orientation="left" style={{ margin: '8px 0' }}>
              <strong>关联账单明细</strong>
            </Divider>

            {getBillsForRec(viewingRec).length > 0 ? (
              <Table
                size="small"
                dataSource={getBillsForRec(viewingRec)}
                rowKey="id"
                pagination={false}
                columns={[
                  { title: '房间', dataIndex: 'roomNumber', width: 80 },
                  { title: '租户', dataIndex: 'tenantName', width: 100 },
                  {
                    title: '租期',
                    dataIndex: 'isShortTerm',
                    width: 70,
                    render: (v: boolean) => v ? <Tag className="tag-short">短租</Tag> : <Tag className="tag-long">长租</Tag>
                  },
                  { title: '天数', dataIndex: 'daysInPeriod', width: 60 },
                  {
                    title: '应收',
                    dataIndex: 'totalAmount',
                    width: 100,
                    render: (v: number) => <strong>¥{v.toFixed(2)}</strong>
                  },
                  {
                    title: '抽成',
                    dataIndex: 'commissionAmount',
                    width: 100,
                    render: (v: number) => <span style={{ color: '#fa8c16' }}>¥{v.toFixed(2)}</span>
                  },
                  {
                    title: '净额',
                    dataIndex: 'netIncome',
                    width: 100,
                    render: (v: number) => <span style={{ color: '#52c41a' }}>¥{v.toFixed(2)}</span>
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
                  }
                ]}
              />
            ) : (
              <div style={{ padding: 20, textAlign: 'center', color: '#999' }}>暂无关联账单</div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ReconciliationPage;
