import React, { useState } from 'react';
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
  Tooltip
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { useAppStore } from '../store/useAppStore';
import { BillingRule } from '@/shared/types';

const BillingRulesPage: React.FC = () => {
  const { data, addBillingRule, updateBillingRule, deleteBillingRule } = useAppStore();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<BillingRule | null>(null);
  const [form] = Form.useForm();

  const handleAdd = () => {
    setEditingRule(null);
    form.resetFields();
    form.setFieldsValue({
      isActive: true,
      shortTermDays: 30,
      waterUnitPrice: 5.5,
      electricUnitPrice: 1.2
    });
    setIsModalOpen(true);
  };

  const handleEdit = (rule: BillingRule) => {
    setEditingRule(rule);
    form.setFieldsValue(rule);
    setIsModalOpen(true);
  };

  const handleDelete = (id: string) => {
    deleteBillingRule(id);
    message.success('删除成功');
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      if (editingRule) {
        updateBillingRule(editingRule.id, values);
        message.success('更新成功');
      } else {
        addBillingRule(values);
        message.success('添加成功');
      }
      setIsModalOpen(false);
    } catch {
      // validation error
    }
  };

  const columns = [
    {
      title: '规则名称',
      dataIndex: 'name',
      key: 'name',
      width: 160
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true
    },
    {
      title: '起步价(元)',
      dataIndex: 'basePrice',
      key: 'basePrice',
      width: 100,
      render: (v: number) => <strong style={{ color: '#1677ff' }}>¥{v}</strong>
    },
    {
      title: '封顶价(元)',
      dataIndex: 'capPrice',
      key: 'capPrice',
      width: 100,
      render: (v: number) => <strong style={{ color: '#52c41a' }}>¥{v}</strong>
    },
    {
      title: '短租界定(天)',
      dataIndex: 'shortTermDays',
      key: 'shortTermDays',
      width: 100
    },
    {
      title: '日租单价(元)',
      dataIndex: 'dailyRate',
      key: 'dailyRate',
      width: 110
    },
    {
      title: '水费(元/吨)',
      dataIndex: 'waterUnitPrice',
      key: 'waterUnitPrice',
      width: 100
    },
    {
      title: '电费(元/度)',
      dataIndex: 'electricUnitPrice',
      key: 'electricUnitPrice',
      width: 100
    },
    {
      title: '状态',
      dataIndex: 'isActive',
      key: 'isActive',
      width: 80,
      render: (v: boolean) =>
        v ? <Tag color="green">启用</Tag> : <Tag color="red">停用</Tag>
    },
    {
      title: '操作',
      key: 'actions',
      width: 160,
      render: (_: any, record: BillingRule) => (
        <Space>
          <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>
            编辑
          </Button>
          <Popconfirm title="确定删除此规则？" onConfirm={() => handleDelete(record.id)}>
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
        <h2 className="page-title">计费规则管理</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
          新增计费规则
        </Button>
      </div>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card size="small">
            <div className="stat-card">
              <div className="stat-value">{data.billingRules.length}</div>
              <div className="stat-label">计费规则总数</div>
            </div>
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <div className="stat-card">
              <div className="stat-value" style={{ color: '#52c41a' }}>
                {data.billingRules.filter(r => r.isActive).length}
              </div>
              <div className="stat-label">启用规则</div>
            </div>
          </Card>
        </Col>
        <Col span={12}>
          <Card size="small" title={
            <span>
              <InfoCircleOutlined style={{ color: '#1677ff', marginRight: 6 }} />
              计费规则说明
            </span>
          }>
            <div style={{ fontSize: 13, color: '#666', lineHeight: 1.8 }}>
              <div>• <strong>短租（≤ 短租界定天数）</strong>：按日租金 × 天数计算，<strong style={{ color: '#fa8c16' }}>不低于起步价</strong></div>
              <div>• <strong>长租（{'<'} 短租界定天数 不成立）</strong>：按月租金 × 月数计算，<strong style={{ color: '#52c41a' }}>不超过封顶价</strong></div>
            </div>
          </Card>
        </Col>
      </Row>

      <div className="table-container">
        <Table columns={columns} dataSource={data.billingRules} rowKey="id" pagination={false} />
      </div>

      <Modal
        title={editingRule ? '编辑计费规则' : '新增计费规则'}
        open={isModalOpen}
        onOk={handleSubmit}
        onCancel={() => setIsModalOpen(false)}
        okText="保存"
        cancelText="取消"
        width={680}
      >
        <Form form={form} layout="vertical">
          <div className="form-item-row">
            <Form.Item label="规则名称" name="name" rules={[{ required: true, message: '请输入规则名称' }]}>
              <Input placeholder="请输入规则名称" />
            </Form.Item>
            <Form.Item label="启用状态" name="isActive" valuePropName="checked">
              <Switch checkedChildren="启用" unCheckedChildren="停用" />
            </Form.Item>
          </div>
          <Form.Item label="规则描述" name="description">
            <Input.TextArea rows={2} placeholder="请输入规则描述" />
          </Form.Item>
          <div className="form-item-row">
            <Form.Item label="起步价 (元)" name="basePrice" rules={[{ required: true, message: '请输入起步价' }]}>
              <InputNumber min={0} style={{ width: '100%' }} placeholder="短租最低收费" />
            </Form.Item>
            <Form.Item label="封顶价 (元)" name="capPrice" rules={[{ required: true, message: '请输入封顶价' }]}>
              <InputNumber min={0} style={{ width: '100%' }} placeholder="长租最高收费" />
            </Form.Item>
          </div>
          <div className="form-item-row">
            <Form.Item label="短租界定天数" name="shortTermDays" rules={[{ required: true }]}>
              <Tooltip title="≤此天数按短租计算">
                <InputNumber min={1} style={{ width: '100%' }} />
              </Tooltip>
            </Form.Item>
            <Form.Item label="日租单价 (元/天)" name="dailyRate" rules={[{ required: true }]}>
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <div className="form-item-row">
            <Form.Item label="水费单价 (元/吨)" name="waterUnitPrice" rules={[{ required: true }]}>
              <InputNumber min={0} step={0.1} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item label="电费单价 (元/度)" name="electricUnitPrice" rules={[{ required: true }]}>
              <InputNumber min={0} step={0.1} style={{ width: '100%' }} />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default BillingRulesPage;
