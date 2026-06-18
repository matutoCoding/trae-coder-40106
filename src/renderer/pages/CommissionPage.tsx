import React, { useState, useMemo } from 'react';
import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Switch,
  Space,
  Tag,
  Popconfirm,
  message,
  Card,
  Row,
  Col,
  Tabs,
  DatePicker,
  Select,
  Statistic,
  Tooltip
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ApartmentOutlined,
  TeamOutlined,
  LineChartOutlined
} from '@ant-design/icons';
import { useAppStore } from '../store/useAppStore';
import { Channel, TierRule, Contract } from '@/shared/types';
import { calculateCommissionRate, countMonthlyContracts } from '@/shared/billingService';
import dayjs from 'dayjs';

const { Option } = Select;

const CommissionPage: React.FC = () => {
  const {
    data,
    addChannel,
    updateChannel,
    deleteChannel,
    addContract,
    updateContract,
    deleteContract
  } = useAppStore();

  const [activeTab, setActiveTab] = useState('channels');
  const [isChannelModalOpen, setIsChannelModalOpen] = useState(false);
  const [isContractModalOpen, setIsContractModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [channelForm] = Form.useForm();
  const [contractForm] = Form.useForm();
  const [currentMonth, setCurrentMonth] = useState<string>(dayjs().format('YYYY-MM'));
  const [tierRules, setTierRules] = useState<TierRule[]>([
    { minContracts: 0, maxContracts: 5, commissionRate: 0.05 }
  ]);

  const monthlyStats = useMemo(() => {
    return data.channels.map(channel => {
      const count = countMonthlyContracts(data.contracts, channel.id, currentMonth);
      const { rate, matchedTier } = calculateCommissionRate(channel, count);
      return { channel, count, rate, matchedTier };
    });
  }, [data.channels, data.contracts, currentMonth]);

  const handleAddChannel = () => {
    setEditingChannel(null);
    channelForm.resetFields();
    setTierRules([{ minContracts: 0, maxContracts: 5, commissionRate: 0.05 }]);
    channelForm.setFieldsValue({ isActive: true });
    setIsChannelModalOpen(true);
  };

  const handleEditChannel = (channel: Channel) => {
    setEditingChannel(channel);
    channelForm.setFieldsValue(channel);
    setTierRules([...channel.tierRules]);
    setIsChannelModalOpen(true);
  };

  const handleSubmitChannel = async () => {
    try {
      const values = await channelForm.validateFields();
      const payload = { ...values, tierRules };
      if (editingChannel) {
        updateChannel(editingChannel.id, payload);
        message.success('渠道更新成功');
      } else {
        addChannel(payload);
        message.success('渠道添加成功');
      }
      setIsChannelModalOpen(false);
    } catch {}
  };

  const handleAddTier = () => {
    const last = tierRules[tierRules.length - 1];
    setTierRules([
      ...tierRules,
      {
        minContracts: last.maxContracts + 1,
        maxContracts: last.maxContracts + 10,
        commissionRate: last.commissionRate + 0.02
      }
    ]);
  };

  const handleUpdateTier = (index: number, field: keyof TierRule, value: number) => {
    const updated = [...tierRules];
    updated[index] = { ...updated[index], [field]: value };
    setTierRules(updated);
  };

  const handleRemoveTier = (index: number) => {
    if (tierRules.length <= 1) {
      message.warning('至少保留一个阶梯');
      return;
    }
    setTierRules(tierRules.filter((_, i) => i !== index));
  };

  const handleAddContract = () => {
    setEditingContract(null);
    contractForm.resetFields();
    contractForm.setFieldsValue({ status: 'active' });
    setIsContractModalOpen(true);
  };

  const handleEditContract = (contract: Contract) => {
    setEditingContract(contract);
    contractForm.setFieldsValue({
      ...contract,
      startDate: dayjs(contract.startDate),
      endDate: dayjs(contract.endDate),
      signDate: dayjs(contract.signDate)
    });
    setIsContractModalOpen(true);
  };

  const handleSubmitContract = async () => {
    try {
      const values = await contractForm.validateFields();
      const payload = {
        ...values,
        startDate: values.startDate.format('YYYY-MM-DD'),
        endDate: values.endDate.format('YYYY-MM-DD'),
        signDate: values.signDate.format('YYYY-MM-DD'),
        rentalDays: values.endDate.diff(values.startDate, 'day') + 1
      };
      if (editingContract) {
        updateContract(editingContract.id, payload);
        message.success('合同更新成功');
      } else {
        addContract(payload);
        message.success('合同添加成功');
      }
      setIsContractModalOpen(false);
    } catch {}
  };

  const channelColumns = [
    {
      title: '渠道名称',
      dataIndex: 'name',
      key: 'name',
      width: 140
    },
    {
      title: '联系人',
      dataIndex: 'contact',
      key: 'contact',
      width: 100
    },
    {
      title: '联系电话',
      dataIndex: 'phone',
      key: 'phone',
      width: 140
    },
    {
      title: '阶梯规则',
      key: 'tierRules',
      render: (_: any, record: Channel) => (
        <Space size={4} wrap>
          {record.tierRules.map((t, i) => (
            <Tooltip
              key={i}
              title={`签约 ${t.minContracts}-${t.maxContracts === 9999 ? '∞' : t.maxContracts} 单`}
            >
              <Tag color="blue">{(t.commissionRate * 100).toFixed(1)}%</Tag>
            </Tooltip>
          ))}
        </Space>
      )
    },
    {
      title: `${currentMonth}签约`,
      key: 'monthCount',
      width: 90,
      render: (_: any, record: Channel) => {
        const stat = monthlyStats.find(s => s.channel.id === record.id);
        return <strong>{stat?.count || 0}</strong>;
      }
    },
    {
      title: '当前抽成比例',
      key: 'currentRate',
      width: 110,
      render: (_: any, record: Channel) => {
        const stat = monthlyStats.find(s => s.channel.id === record.id);
        return (
          <Tag color="orange" style={{ fontSize: 14, padding: '2px 10px' }}>
            {((stat?.rate || 0) * 100).toFixed(1)}%
          </Tag>
        );
      }
    },
    {
      title: '状态',
      dataIndex: 'isActive',
      key: 'isActive',
      width: 80,
      render: (v: boolean) => v ? <Tag color="green">启用</Tag> : <Tag color="red">停用</Tag>
    },
    {
      title: '操作',
      key: 'actions',
      width: 140,
      render: (_: any, record: Channel) => (
        <Space>
          <Button type="link" icon={<EditOutlined />} onClick={() => handleEditChannel(record)}>
            编辑
          </Button>
          <Popconfirm title="确定删除此渠道？" onConfirm={() => { deleteChannel(record.id); message.success('删除成功'); }}>
            <Button type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  const contractColumns = [
    {
      title: '合同编号',
      key: 'id',
      width: 130,
      render: (_: any, r: Contract) => <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{r.id.slice(0, 15)}...</span>
    },
    {
      title: '房间号',
      dataIndex: 'roomNumber',
      key: 'roomNumber',
      width: 90
    },
    {
      title: '租户姓名',
      dataIndex: 'tenantName',
      key: 'tenantName',
      width: 100
    },
    {
      title: '联系电话',
      dataIndex: 'tenantPhone',
      key: 'tenantPhone',
      width: 130
    },
    {
      title: '计费规则',
      dataIndex: 'ruleId',
      key: 'ruleId',
      width: 140,
      render: (id: string) => data.billingRules.find(r => r.id === id)?.name || '-'
    },
    {
      title: '签约渠道',
      dataIndex: 'channelId',
      key: 'channelId',
      width: 120,
      render: (id: string) => data.channels.find(c => c.id === id)?.name || '-'
    },
    {
      title: '起租日期',
      dataIndex: 'startDate',
      key: 'startDate',
      width: 110
    },
    {
      title: '到期日期',
      dataIndex: 'endDate',
      key: 'endDate',
      width: 110
    },
    {
      title: '租期(天)',
      dataIndex: 'rentalDays',
      key: 'rentalDays',
      width: 80
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (v: string) => {
        const map: any = { active: 'green', ended: 'gray', terminated: 'red' };
        const label: any = { active: '履行中', ended: '已结束', terminated: '已终止' };
        return <Tag color={map[v]}>{label[v]}</Tag>;
      }
    },
    {
      title: '操作',
      key: 'actions',
      width: 140,
      render: (_: any, record: Contract) => (
        <Space>
          <Button type="link" icon={<EditOutlined />} onClick={() => handleEditContract(record)}>
            编辑
          </Button>
          <Popconfirm title="确定删除此合同？" onConfirm={() => { deleteContract(record.id); message.success('删除成功'); }}>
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
        <h2 className="page-title">阶梯抽成管理</h2>
        <Space>
          <DatePicker
            picker="month"
            value={dayjs(currentMonth)}
            onChange={(d) => d && setCurrentMonth(d.format('YYYY-MM'))}
            style={{ width: 160 }}
          />
        </Space>
      </div>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card size="small">
            <Statistic
              title={<span><TeamOutlined style={{ marginRight: 4 }} />分销渠道总数</span>}
              value={data.channels.length}
              suffix="个"
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic
              title={<span><ApartmentOutlined style={{ marginRight: 4 }} />有效合同数</span>}
              value={data.contracts.filter(c => c.status === 'active').length}
              suffix="份"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic
              title={<span><LineChartOutlined style={{ marginRight: 4 }} />本月新签约</span>}
              value={monthlyStats.reduce((s, m) => s + m.count, 0)}
              suffix="单"
              valueStyle={{ color: '#1677ff' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic
              title="当前平均抽成比例"
              value={monthlyStats.length > 0
                ? (monthlyStats.reduce((s, m) => s + m.rate, 0) / monthlyStats.length * 100)
                : 0}
              precision={1}
              suffix="%"
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
      </Row>

      <div className="table-container">
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'channels',
              label: <span><TeamOutlined />渠道与阶梯规则</span>,
              children: (
                <>
                  <div style={{ marginBottom: 12 }}>
                    <Button type="primary" icon={<PlusOutlined />} onClick={handleAddChannel}>
                      新增分销渠道
                    </Button>
                  </div>
                  <Table
                    columns={channelColumns}
                    dataSource={data.channels}
                    rowKey="id"
                    pagination={false}
                    expandable={{
                      expandedRowRender: (record: Channel) => (
                        <div style={{ padding: '8px 0' }}>
                          <strong>阶梯抽成明细：</strong>
                          <Space direction="vertical" style={{ marginTop: 8 }}>
                            {record.tierRules.map((tier, idx) => (
                              <Tag key={idx} color="blue" style={{ fontSize: 13, padding: '4px 12px' }}>
                                第{idx + 1}档: 月签约 {tier.minContracts} ~ {tier.maxContracts === 9999 ? '∞' : tier.maxContracts} 单
                                → 抽成 {(tier.commissionRate * 100).toFixed(1)}%
                              </Tag>
                            ))}
                          </Space>
                        </div>
                      )
                    }}
                  />
                </>
              )
            },
            {
              key: 'contracts',
              label: <span><ApartmentOutlined />签约合同管理</span>,
              children: (
                <>
                  <div style={{ marginBottom: 12 }}>
                    <Button type="primary" icon={<PlusOutlined />} onClick={handleAddContract}>
                      新增签约合同
                    </Button>
                  </div>
                  <Table
                    columns={contractColumns}
                    dataSource={data.contracts}
                    rowKey="id"
                    pagination={{ pageSize: 8 }}
                    scroll={{ x: 1300 }}
                  />
                </>
              )
            },
            {
              key: 'stats',
              label: <span><LineChartOutlined />各渠道本月抽成</span>,
              children: (
                <Row gutter={16}>
                  {monthlyStats.map(({ channel, count, rate }) => (
                    <Col span={8} key={channel.id}>
                      <Card
                        size="small"
                        title={channel.name}
                        style={{ marginBottom: 16 }}
                        extra={<Tag color={channel.isActive ? 'green' : 'red'}>{channel.isActive ? '启用' : '停用'}</Tag>}
                      >
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>本月签约</div>
                          <div style={{ fontSize: 28, fontWeight: 600, color: '#1677ff', marginBottom: 12 }}>
                            {count} <span style={{ fontSize: 14, color: '#999', fontWeight: 400 }}>单</span>
                          </div>
                          <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>当前阶梯抽成</div>
                          <div style={{ fontSize: 28, fontWeight: 600, color: '#fa8c16' }}>
                            {(rate * 100).toFixed(1)}<span style={{ fontSize: 14, fontWeight: 400 }}>%</span>
                          </div>
                          <div style={{ marginTop: 12, fontSize: 12, color: '#999' }}>
                            适用档位：
                            {channel.tierRules.find(t => count >= t.minContracts && count <= t.maxContracts)
                              ? `月签 ${channel.tierRules.find(t => count >= t.minContracts && count <= t.maxContracts)!.minContracts}+ 单`
                              : '未匹配'}
                          </div>
                        </div>
                      </Card>
                    </Col>
                  ))}
                </Row>
              )
            }
          ]}
        />
      </div>

      <Modal
        title={editingChannel ? '编辑分销渠道' : '新增分销渠道'}
        open={isChannelModalOpen}
        onOk={handleSubmitChannel}
        onCancel={() => setIsChannelModalOpen(false)}
        okText="保存"
        cancelText="取消"
        width={680}
      >
        <Form form={channelForm} layout="vertical">
          <div className="form-item-row">
            <Form.Item label="渠道名称" name="name" rules={[{ required: true }]}>
              <Input placeholder="请输入渠道名称" />
            </Form.Item>
            <Form.Item label="启用状态" name="isActive" valuePropName="checked">
              <Switch checkedChildren="启用" unCheckedChildren="停用" />
            </Form.Item>
          </div>
          <div className="form-item-row">
            <Form.Item label="联系人" name="contact" rules={[{ required: true }]}>
              <Input placeholder="联系人姓名" />
            </Form.Item>
            <Form.Item label="联系电话" name="phone" rules={[{ required: true }]}>
              <Input placeholder="联系电话" />
            </Form.Item>
          </div>
          <Form.Item label="阶梯抽成规则" required>
            <Space direction="vertical" style={{ width: '100%' }}>
              {tierRules.map((tier, index) => (
                <div key={index} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ width: 60 }}>第{index + 1}档</span>
                  <InputNumber
                    value={tier.minContracts}
                    min={0}
                    onChange={v => handleUpdateTier(index, 'minContracts', v as number)}
                    placeholder="最小单数"
                  />
                  <span>~</span>
                  <InputNumber
                    value={tier.maxContracts}
                    min={0}
                    onChange={v => handleUpdateTier(index, 'maxContracts', v as number)}
                    placeholder="最大单数 (9999为不限)"
                  />
                  <span>单，抽成</span>
                  <InputNumber
                    value={tier.commissionRate * 100}
                    min={0}
                    max={100}
                    step={0.5}
                    onChange={v => handleUpdateTier(index, 'commissionRate', (v as number) / 100)}
                    addonAfter="%"
                  />
                  <Button type="link" danger onClick={() => handleRemoveTier(index)}>删除</Button>
                </div>
              ))}
              <Button type="dashed" block onClick={handleAddTier}>+ 添加阶梯</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={editingContract ? '编辑签约合同' : '新增签约合同'}
        open={isContractModalOpen}
        onOk={handleSubmitContract}
        onCancel={() => setIsContractModalOpen(false)}
        okText="保存"
        cancelText="取消"
        width={720}
      >
        <Form form={contractForm} layout="vertical">
          <div className="form-item-row">
            <Form.Item label="房间号" name="roomNumber" rules={[{ required: true }]}>
              <Input placeholder="如：A-101" />
            </Form.Item>
            <Form.Item label="租户姓名" name="tenantName" rules={[{ required: true }]}>
              <Input placeholder="租户姓名" />
            </Form.Item>
          </div>
          <div className="form-item-row">
            <Form.Item label="联系电话" name="tenantPhone" rules={[{ required: true }]}>
              <Input placeholder="联系电话" />
            </Form.Item>
            <Form.Item label="合同状态" name="status">
              <Select>
                <Option value="active">履行中</Option>
                <Option value="ended">已结束</Option>
                <Option value="terminated">已终止</Option>
              </Select>
            </Form.Item>
          </div>
          <div className="form-item-row">
            <Form.Item label="计费规则" name="ruleId" rules={[{ required: true }]}>
              <Select placeholder="选择计费规则">
                {data.billingRules.map(r => (
                  <Option key={r.id} value={r.id}>{r.name} (起步¥{r.basePrice}/封顶¥{r.capPrice})</Option>
                ))}
              </Select>
            </Form.Item>
            <Form.Item label="签约渠道" name="channelId" rules={[{ required: true }]}>
              <Select placeholder="选择分销渠道">
                {data.channels.map(c => (
                  <Option key={c.id} value={c.id}>{c.name}</Option>
                ))}
              </Select>
            </Form.Item>
          </div>
          <div className="form-item-row">
            <Form.Item label="起租日期" name="startDate" rules={[{ required: true }]}>
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item label="到期日期" name="endDate" rules={[{ required: true }]}>
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <div className="form-item-row">
            <Form.Item label="签约日期" name="signDate" rules={[{ required: true }]}>
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item label="初始水表读数(吨)" name="waterStart" rules={[{ required: true }]}>
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <Form.Item label="初始电表读数(度)" name="electricStart" rules={[{ required: true }]}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default CommissionPage;
