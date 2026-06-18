import React, { useState, useMemo } from 'react';
import {
  Table,
  Button,
  Modal,
  Form,
  InputNumber,
  Select,
  DatePicker,
  Space,
  Tag,
  Popconfirm,
  message,
  Card,
  Row,
  Col,
  Statistic,
  Descriptions
} from 'antd';
import { PlusOutlined, DeleteOutlined, EyeOutlined, ThunderboltOutlined, CheckCircleOutlined } from '@ant-design/icons';
import { useAppStore } from '../store/useAppStore';
import { Bill, Contract } from '@/shared/types';
import { generateBill, calculateDaysInPeriod, countMonthlyContracts, calculateBaseRent } from '@/shared/billingService';
import dayjs from 'dayjs';

const { Option } = Select;

const BillsPage: React.FC = () => {
  const { data, addBill, addBills, updateBill, deleteBill } = useAppStore();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [previewBill, setPreviewBill] = useState<Bill | null>(null);
  const [form] = Form.useForm();
  const [billingMonth, setBillingMonth] = useState<string>(dayjs().format('YYYY-MM'));
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const activeContracts = data.contracts.filter(c => c.status === 'active');
  const existingBillContractIds = useMemo(
    () => new Set(data.bills.filter(b => b.billingMonth === billingMonth).map(b => b.contractId)),
    [data.bills, billingMonth]
  );
  const pendingContracts = activeContracts.filter(c => !existingBillContractIds.has(c.id));

  const filteredBills = useMemo(() => {
    return data.bills
      .filter(b => b.billingMonth.startsWith(billingMonth.slice(0, 7)))
      .filter(b => filterStatus === 'all' || b.status === filterStatus);
  }, [data.bills, billingMonth, filterStatus]);

  const billStats = useMemo(() => {
    const monthBills = data.bills.filter(b => b.billingMonth === billingMonth);
    return {
      count: monthBills.length,
      total: monthBills.reduce((s, b) => s + b.totalAmount, 0),
      paid: monthBills.filter(b => b.status === 'paid').reduce((s, b) => s + b.totalAmount, 0),
      commission: monthBills.reduce((s, b) => s + b.commissionAmount, 0),
      net: monthBills.reduce((s, b) => s + b.netIncome, 0)
    };
  }, [data.bills, billingMonth]);

  const handlePreview = (values: any) => {
    const contract = data.contracts.find(c => c.id === values.contractId);
    const rule = data.billingRules.find(r => r.id === contract?.ruleId);
    const channel = data.channels.find(c => c.id === contract?.channelId);
    if (!contract || !rule || !channel) {
      message.error('找不到计费规则或渠道信息');
      return;
    }
    const monthlyContracts = countMonthlyContracts(data.contracts, channel.id, billingMonth);
    const prevBill = data.bills
      .filter(b => b.contractId === contract.id && dayjs(b.billingMonth).isBefore(dayjs(billingMonth)))
      .sort((a, b) => dayjs(b.billingMonth).valueOf() - dayjs(a.billingMonth).valueOf())[0];

    const bill = generateBill({
      contract,
      rule,
      channel,
      monthlyContracts,
      billingMonth,
      waterEnd: values.waterEnd,
      electricEnd: values.electricEnd,
      prevBill
    });
    setPreviewBill(bill);
  };

  const handleGenerateSingle = () => {
    if (previewBill) {
      addBill({ ...previewBill });
      message.success('账单生成成功');
      setIsModalOpen(false);
      setPreviewBill(null);
      form.resetFields();
    }
  };

  const handleBatchGenerate = async () => {
    if (pendingContracts.length === 0) {
      message.warning('没有待生成账单的合同');
      return;
    }

    Modal.confirm({
      title: '批量生成账单',
      content: `将为 ${pendingContracts.length} 个有效合同生成 ${billingMonth} 月账单，是否继续？`,
      onOk: () => {
        const bills = pendingContracts.map(contract => {
          const rule = data.billingRules.find(r => r.id === contract.ruleId);
          const channel = data.channels.find(c => c.id === contract.channelId);
          if (!rule || !channel) return null;

          const monthlyContracts = countMonthlyContracts(data.contracts, channel.id, billingMonth);
          const prevBill = data.bills
            .filter(b => b.contractId === contract.id && dayjs(b.billingMonth).isBefore(dayjs(billingMonth)))
            .sort((a, b) => dayjs(b.billingMonth).valueOf() - dayjs(a.billingMonth).valueOf())[0];

          const estimatedWater = (prevBill ? prevBill.waterEnd : contract.waterStart) + Math.floor(Math.random() * 10 + 5);
          const estimatedElectric = (prevBill ? prevBill.electricEnd : contract.electricStart) + Math.floor(Math.random() * 50 + 30);

          return generateBill({
            contract,
            rule,
            channel,
            monthlyContracts,
            billingMonth,
            waterEnd: estimatedWater,
            electricEnd: estimatedElectric,
            prevBill
          });
        }).filter(Boolean) as Bill[];

        addBills(bills.map(b => ({ ...b })));
        message.success(`成功生成 ${bills.length} 条账单`);
      }
    });
  };

  const handleMarkPaid = (bill: Bill) => {
    updateBill(bill.id, { status: 'paid', paidDate: dayjs().format('YYYY-MM-DD') });
    message.success('已标记为已支付');
  };

  const columns = [
    {
      title: '账期',
      dataIndex: 'billingMonth',
      key: 'billingMonth',
      width: 100
    },
    {
      title: '房间号',
      dataIndex: 'roomNumber',
      key: 'roomNumber',
      width: 90
    },
    {
      title: '租户',
      dataIndex: 'tenantName',
      key: 'tenantName',
      width: 100
    },
    {
      title: '租期类型',
      dataIndex: 'isShortTerm',
      key: 'isShortTerm',
      width: 90,
      render: (v: boolean) => v ? <Tag className="tag-short">短租</Tag> : <Tag className="tag-long">长租</Tag>
    },
    {
      title: '计费天数',
      dataIndex: 'daysInPeriod',
      key: 'daysInPeriod',
      width: 80
    },
    {
      title: '基础租金',
      dataIndex: 'baseRent',
      key: 'baseRent',
      width: 100,
      render: (v: number) => `¥${v.toFixed(2)}`
    },
    {
      title: '水费',
      dataIndex: 'waterFee',
      key: 'waterFee',
      width: 90,
      render: (v: number, r: Bill) => (
        <span title={`用量: ${r.waterUsage}吨`}>¥{v.toFixed(2)}</span>
      )
    },
    {
      title: '电费',
      dataIndex: 'electricFee',
      key: 'electricFee',
      width: 90,
      render: (v: number, r: Bill) => (
        <span title={`用量: ${r.electricUsage}度`}>¥{v.toFixed(2)}</span>
      )
    },
    {
      title: '应收总额',
      dataIndex: 'totalAmount',
      key: 'totalAmount',
      width: 110,
      render: (v: number) => <strong style={{ color: '#1677ff' }}>¥{v.toFixed(2)}</strong>
    },
    {
      title: '抽成比例',
      dataIndex: 'commissionRate',
      key: 'commissionRate',
      width: 90,
      render: (v: number) => `${(v * 100).toFixed(1)}%`
    },
    {
      title: '渠道抽成',
      dataIndex: 'commissionAmount',
      key: 'commissionAmount',
      width: 100,
      render: (v: number) => <span style={{ color: '#fa8c16' }}>¥{v.toFixed(2)}</span>
    },
    {
      title: '实收净额',
      dataIndex: 'netIncome',
      key: 'netIncome',
      width: 100,
      render: (v: number) => <strong style={{ color: '#52c41a' }}>¥{v.toFixed(2)}</strong>
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (v: string) => {
        const map: any = { pending: 'orange', paid: 'green', overdue: 'red' };
        const label: any = { pending: '待支付', paid: '已支付', overdue: '已逾期' };
        return <Tag color={map[v]}>{label[v]}</Tag>;
      }
    },
    {
      title: '操作',
      key: 'actions',
      width: 160,
      render: (_: any, record: Bill) => (
        <Space size="small">
          <Button type="link" icon={<EyeOutlined />} onClick={() => setPreviewBill(record)}>
            详情
          </Button>
          {record.status === 'pending' && (
            <Button type="link" icon={<CheckCircleOutlined />} onClick={() => handleMarkPaid(record)}>
              收款
            </Button>
          )}
          <Popconfirm title="确定删除此账单？" onConfirm={() => { deleteBill(record.id); message.success('删除成功'); }}>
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
        <h2 className="page-title">账单生成管理</h2>
        <Space>
          <DatePicker
            picker="month"
            value={dayjs(billingMonth)}
            onChange={(d) => d && setBillingMonth(d.format('YYYY-MM'))}
            style={{ width: 160 }}
          />
          <Button icon={<ThunderboltOutlined />} onClick={handleBatchGenerate}>
            批量生成({pendingContracts.length})
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { setIsModalOpen(true); setPreviewBill(null); form.resetFields(); }}>
            生成单条账单
          </Button>
        </Space>
      </div>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={5}>
          <Card size="small">
            <Statistic title="账单数量" value={billStats.count} suffix="条" />
          </Card>
        </Col>
        <Col span={5}>
          <Card size="small">
            <Statistic title="应收总额" value={billStats.total} precision={2} prefix="¥" />
          </Card>
        </Col>
        <Col span={5}>
          <Card size="small">
            <Statistic title="已收款" value={billStats.paid} precision={2} prefix="¥" valueStyle={{ color: '#52c41a' }} />
          </Card>
        </Col>
        <Col span={5}>
          <Card size="small">
            <Statistic title="渠道抽成" value={billStats.commission} precision={2} prefix="¥" valueStyle={{ color: '#fa8c16' }} />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="实收净额" value={billStats.net} precision={2} prefix="¥" valueStyle={{ color: '#1677ff' }} />
          </Card>
        </Col>
      </Row>

      <div className="table-container">
        <div style={{ marginBottom: 12 }}>
          <Space>
            <span style={{ color: '#666' }}>状态筛选:</span>
            <Select value={filterStatus} onChange={setFilterStatus} style={{ width: 140 }} size="small">
              <Option value="all">全部</Option>
              <Option value="pending">待支付</Option>
              <Option value="paid">已支付</Option>
              <Option value="overdue">已逾期</Option>
            </Select>
          </Space>
        </div>
        <Table
          columns={columns}
          dataSource={filteredBills}
          rowKey="id"
          pagination={{ pageSize: 10 }}
          scroll={{ x: 1400 }}
        />
      </div>

      <Modal
        title="生成单条账单"
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={previewBill ? [
          <Button key="cancel" onClick={() => setIsModalOpen(false)}>取消</Button>,
          <Button key="back" onClick={() => setPreviewBill(null)}>返回修改</Button>,
          <Button key="ok" type="primary" onClick={handleGenerateSingle}>确认生成</Button>
        ] : [
          <Button key="cancel" onClick={() => setIsModalOpen(false)}>取消</Button>,
          <Button key="ok" type="primary" onClick={async () => {
            try {
              const values = await form.validateFields();
              handlePreview(values);
            } catch {}
          }}>预览计算</Button>
        ]}
        width={700}
      >
        {!previewBill ? (
          <Form form={form} layout="vertical">
            <Form.Item label="选择合同" name="contractId" rules={[{ required: true, message: '请选择合同' }]}>
              <Select placeholder="请选择要生成账单的合同">
                {data.contracts.filter(c => c.status === 'active').map(c => (
                  <Option key={c.id} value={c.id}>
                    {c.roomNumber} - {c.tenantName} ({c.startDate} ~ {c.endDate})
                  </Option>
                ))}
              </Select>
            </Form.Item>
            <div className="form-item-row">
              <Form.Item label="本月水表读数(吨)" name="waterEnd" rules={[{ required: true }]}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item label="本月电表读数(度)" name="electricEnd" rules={[{ required: true }]}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </div>
          </Form>
        ) : (
          <Descriptions title="账单预览" column={1} bordered size="small">
            <Descriptions.Item label="账期">{previewBill.billingMonth}</Descriptions.Item>
            <Descriptions.Item label="房间">{previewBill.roomNumber}</Descriptions.Item>
            <Descriptions.Item label="租户">{previewBill.tenantName}</Descriptions.Item>
            <Descriptions.Item label="租期类型">
              {previewBill.isShortTerm ? <Tag className="tag-short">短租</Tag> : <Tag className="tag-long">长租</Tag>}
              （{previewBill.daysInPeriod}天）
            </Descriptions.Item>
            <Descriptions.Item label="基础租金">¥{previewBill.baseRent.toFixed(2)}</Descriptions.Item>
            <Descriptions.Item label="水费">
              ¥{previewBill.waterFee.toFixed(2)}（{previewBill.waterUsage}吨）
            </Descriptions.Item>
            <Descriptions.Item label="电费">
              ¥{previewBill.electricFee.toFixed(2)}（{previewBill.electricUsage}度）
            </Descriptions.Item>
            <Descriptions.Item label="应收总额">
              <strong style={{ color: '#1677ff', fontSize: 16 }}>¥{previewBill.totalAmount.toFixed(2)}</strong>
            </Descriptions.Item>
            <Descriptions.Item label="抽成比例">{(previewBill.commissionRate * 100).toFixed(1)}%</Descriptions.Item>
            <Descriptions.Item label="渠道抽成" contentStyle={{ color: '#fa8c16' }}>
              ¥{previewBill.commissionAmount.toFixed(2)}
            </Descriptions.Item>
            <Descriptions.Item label="实收净额" contentStyle={{ color: '#52c41a', fontWeight: 600 }}>
              ¥{previewBill.netIncome.toFixed(2)}
            </Descriptions.Item>
            <Descriptions.Item label="截止日期">{previewBill.dueDate}</Descriptions.Item>
          </Descriptions>
        )}
      </Modal>

      <Modal
        title="账单详情"
        open={!!previewBill && !isModalOpen}
        onCancel={() => setPreviewBill(null)}
        footer={[
          <Button key="close" onClick={() => setPreviewBill(null)}>关闭</Button>
        ]}
        width={600}
      >
        {previewBill && (
          <Descriptions title="账单详情" column={1} bordered size="small">
            <Descriptions.Item label="账期">{previewBill.billingMonth}</Descriptions.Item>
            <Descriptions.Item label="房间">{previewBill.roomNumber}</Descriptions.Item>
            <Descriptions.Item label="租户">{previewBill.tenantName}</Descriptions.Item>
            <Descriptions.Item label="租期类型">
              {previewBill.isShortTerm ? <Tag className="tag-short">短租</Tag> : <Tag className="tag-long">长租</Tag>}
              （{previewBill.daysInPeriod}天）
            </Descriptions.Item>
            <Descriptions.Item label="基础租金">¥{previewBill.baseRent.toFixed(2)}</Descriptions.Item>
            <Descriptions.Item label="水费">
              ¥{previewBill.waterFee.toFixed(2)}（用量: {previewBill.waterUsage}吨, 止数: {previewBill.waterEnd}）
            </Descriptions.Item>
            <Descriptions.Item label="电费">
              ¥{previewBill.electricFee.toFixed(2)}（用量: {previewBill.electricUsage}度, 止数: {previewBill.electricEnd}）
            </Descriptions.Item>
            <Descriptions.Item label="应收总额">
              <strong style={{ color: '#1677ff', fontSize: 16 }}>¥{previewBill.totalAmount.toFixed(2)}</strong>
            </Descriptions.Item>
            <Descriptions.Item label="抽成比例">{(previewBill.commissionRate * 100).toFixed(1)}%</Descriptions.Item>
            <Descriptions.Item label="渠道抽成" contentStyle={{ color: '#fa8c16' }}>
              ¥{previewBill.commissionAmount.toFixed(2)}
            </Descriptions.Item>
            <Descriptions.Item label="实收净额" contentStyle={{ color: '#52c41a', fontWeight: 600 }}>
              ¥{previewBill.netIncome.toFixed(2)}
            </Descriptions.Item>
            <Descriptions.Item label="截止日期">{previewBill.dueDate}</Descriptions.Item>
            <Descriptions.Item label="支付状态">
              {previewBill.status === 'paid' ? <Tag color="green">已支付 {previewBill.paidDate}</Tag> :
               previewBill.status === 'overdue' ? <Tag color="red">已逾期</Tag> : <Tag color="orange">待支付</Tag>}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </div>
  );
};

export default BillsPage;
