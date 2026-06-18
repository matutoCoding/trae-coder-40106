import React, { useState, useMemo, useEffect } from 'react';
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
  Descriptions,
  Input,
  Tooltip,
  Divider,
  Alert,
  Progress
} from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
  EyeOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined,
  CalculatorOutlined,
  StopOutlined,
  RedoOutlined,
  InfoCircleOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  ExclamationCircleOutlined,
  RiseOutlined
} from '@ant-design/icons';
import { useAppStore } from '../store/useAppStore';
import { Bill, BillBreakdown, Contract } from '@/shared/types';
import {
  generateBill,
  trialCalculate,
  countMonthlyContracts,
  isContractInMonth,
  TrialCalcResult
} from '@/shared/billingService';
import dayjs from 'dayjs';

const { Option } = Select;
const { TextArea } = Input;

const BillsPage: React.FC = () => {
  const {
    data,
    addBill,
    addBills,
    updateBill,
    deleteBill,
    voidBill,
    voidAndRegenerateBill
  } = useAppStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [previewBill, setPreviewBill] = useState<Bill | null>(null);
  const [trialResult, setTrialResult] = useState<TrialCalcResult | null>(null);
  const [form] = Form.useForm();
  const [billingMonth, setBillingMonth] = useState<string>(dayjs().format('YYYY-MM'));
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [viewingBill, setViewingBill] = useState<Bill | null>(null);

  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [voidingBill, setVoidingBill] = useState<Bill | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [regenerateMode, setRegenerateMode] = useState(false);

  const [regenModalOpen, setRegenModalOpen] = useState(false);
  const [regenBill, setRegenBill] = useState<Bill | null>(null);
  const [regenTrial, setRegenTrial] = useState<TrialCalcResult | null>(null);
  const [regenForm] = Form.useForm();

  const activeContracts = data.contracts.filter(c => c.status === 'active');
  const existingBillContractIds = useMemo(
    () => new Set(
      data.bills
        .filter(b => b.billingMonth === billingMonth && b.status !== 'voided')
        .map(b => b.contractId)
    ),
    [data.bills, billingMonth]
  );

  const eligibleContracts = activeContracts.filter(c => {
    if (existingBillContractIds.has(c.id)) return false;
    return isContractInMonth(c, billingMonth);
  });

  const filteredBills = useMemo(() => {
    return data.bills
      .filter(b => b.billingMonth.startsWith(billingMonth.slice(0, 7)))
      .filter(b => filterStatus === 'all' || b.status === filterStatus);
  }, [data.bills, billingMonth, filterStatus]);

  const billStats = useMemo(() => {
    const monthBills = data.bills.filter(b => b.billingMonth === billingMonth && b.status !== 'voided');
    return {
      count: monthBills.length,
      voidCount: data.bills.filter(b => b.billingMonth === billingMonth && b.status === 'voided').length,
      total: monthBills.reduce((s, b) => s + b.totalAmount, 0),
      paid: monthBills.filter(b => b.status === 'paid').reduce((s, b) => s + b.totalAmount, 0),
      commission: monthBills.reduce((s, b) => s + b.commissionAmount, 0),
      net: monthBills.reduce((s, b) => s + b.netIncome, 0)
    };
  }, [data.bills, billingMonth]);

  const handleTrialCalc = async () => {
    try {
      const values = await form.validateFields();
      const contract = data.contracts.find(c => c.id === values.contractId);
      const rule = data.billingRules.find(r => r.id === contract?.ruleId);
      const channel = data.channels.find(c => c.id === contract?.channelId);
      if (!contract || !rule || !channel) {
        message.error('找不到计费规则或渠道信息');
        return;
      }
      const monthlyContracts = countMonthlyContracts(data.contracts, channel.id, billingMonth);
      const prevBill = [...data.bills]
        .filter(b => b.contractId === contract.id
          && dayjs(b.billingMonth).isBefore(dayjs(billingMonth))
          && b.status !== 'voided')
        .sort((a, b) => dayjs(b.billingMonth).valueOf() - dayjs(a.billingMonth).valueOf())[0];

      const trial = trialCalculate({
        contract,
        rule,
        channel,
        monthlyContracts,
        billingMonth,
        waterEnd: values.waterEnd,
        electricEnd: values.electricEnd,
        prevBill
      });

      setTrialResult(trial);
    } catch {
      message.warning('请先完整填写表单');
    }
  };

  useEffect(() => {
    if (isModalOpen) {
      setTrialResult(null);
    }
  }, [isModalOpen]);

  const handleGenerateSingle = () => {
    if (!trialResult || !trialResult.canGenerate) {
      message.error('试算不通过，无法生成账单');
      return;
    }
    const contract = data.contracts.find(c => c.id === form.getFieldValue('contractId'));
    const rule = data.billingRules.find(r => r.id === contract?.ruleId);
    const channel = data.channels.find(c => c.id === contract?.channelId);
    if (!contract || !rule || !channel) return;
    const monthlyContracts = countMonthlyContracts(data.contracts, channel.id, billingMonth);
    const prevBill = [...data.bills]
      .filter(b => b.contractId === contract.id
        && dayjs(b.billingMonth).isBefore(dayjs(billingMonth))
        && b.status !== 'voided')
      .sort((a, b) => dayjs(b.billingMonth).valueOf() - dayjs(a.billingMonth).valueOf())[0];

    const bill = generateBill({
      contract,
      rule,
      channel,
      monthlyContracts,
      billingMonth,
      waterEnd: form.getFieldValue('waterEnd'),
      electricEnd: form.getFieldValue('electricEnd'),
      prevBill
    });

    if (!bill) {
      message.error('账单生成失败');
      return;
    }
    addBill({ ...bill });
    message.success('账单生成成功');
    setIsModalOpen(false);
    setTrialResult(null);
    form.resetFields();
  };

  const handleBatchGenerate = async () => {
    if (eligibleContracts.length === 0) {
      message.warning('没有待生成账单的合同');
      return;
    }

    Modal.confirm({
      title: '批量生成账单',
      icon: <ExclamationCircleOutlined />,
      content: (
        <div>
          <p>账期：<strong>{billingMonth}</strong></p>
          <p>将为 <strong style={{ color: '#1677ff', fontSize: 16 }}>{eligibleContracts.length}</strong> 个有效合同生成账单</p>
          <Alert
            type="info"
            showIcon
            message="已自动过滤租期外合同"
            description={`共 ${activeContracts.length - eligibleContracts.length - existingBillContractIds.size} 个合同因不在租期内或已有账单被跳过`}
            style={{ marginTop: 12 }}
          />
        </div>
      ),
      okText: '确认生成',
      onOk: () => {
        const bills = eligibleContracts.map(contract => {
          const rule = data.billingRules.find(r => r.id === contract.ruleId);
          const channel = data.channels.find(c => c.id === contract.channelId);
          if (!rule || !channel) return null;

          const monthlyContracts = countMonthlyContracts(data.contracts, channel.id, billingMonth);
          const prevBill = [...data.bills]
            .filter(b => b.contractId === contract.id
              && dayjs(b.billingMonth).isBefore(dayjs(billingMonth))
              && b.status !== 'voided')
            .sort((a, b) => dayjs(b.billingMonth).valueOf() - dayjs(a.billingMonth).valueOf())[0];

          const waterStart = prevBill ? prevBill.waterEnd : contract.waterStart;
          const electricStart = prevBill ? prevBill.electricEnd : contract.electricStart;
          const estimatedWater = waterStart + Math.floor(Math.random() * 10 + 5);
          const estimatedElectric = electricStart + Math.floor(Math.random() * 50 + 30);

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

        const validBills = bills.filter(b => b !== null);
        addBills(validBills.map(b => ({ ...b })));
        message.success(`成功生成 ${validBills.length} 条账单，跳过 ${eligibleContracts.length - validBills.length} 条`);
      }
    });
  };

  const handleMarkPaid = (bill: Bill) => {
    updateBill(bill.id, { status: 'paid', paidDate: dayjs().format('YYYY-MM-DD') });
    message.success('已标记为已支付');
  };

  const handleVoidBill = (bill: Bill) => {
    setVoidingBill(bill);
    setVoidReason('');
    setRegenerateMode(false);
    setVoidModalOpen(true);
  };

  const handleVoidSubmit = () => {
    if (!voidingBill) return;
    if (!voidReason.trim()) {
      message.warning('请输入作废原因');
      return;
    }
    voidBill(voidingBill.id, voidReason);
    message.success('账单已作废');
    setVoidModalOpen(false);
    setVoidingBill(null);
    setVoidReason('');
  };

  const handleOpenRegenerate = (bill: Bill) => {
    setRegenBill(bill);
    setRegenTrial(null);
    const contract = data.contracts.find(c => c.id === bill.contractId);
    const prevBill = [...data.bills]
      .filter(b => b.contractId === bill.contractId
        && dayjs(b.billingMonth).isBefore(dayjs(bill.billingMonth))
        && b.status !== 'voided')
      .sort((a, b) => dayjs(b.billingMonth).valueOf() - dayjs(a.billingMonth).valueOf())[0];
    regenForm.setFieldsValue({
      waterEnd: bill.waterEnd,
      electricEnd: bill.electricEnd,
      _waterStart: prevBill ? prevBill.waterEnd : contract?.waterStart,
      _electricStart: prevBill ? prevBill.electricEnd : contract?.electricStart
    });
    setRegenModalOpen(true);
  };

  const handleRegenTrial = async () => {
    if (!regenBill) return;
    try {
      const values = await regenForm.validateFields();
      const contract = data.contracts.find(c => c.id === regenBill.contractId);
      const rule = data.billingRules.find(r => r.id === contract?.ruleId);
      const channel = data.channels.find(c => c.id === contract?.channelId);
      if (!contract || !rule || !channel) return;
      const monthlyContracts = countMonthlyContracts(data.contracts, channel.id, regenBill.billingMonth);
      const prevBill = [...data.bills]
        .filter(b => b.contractId === contract.id
          && dayjs(b.billingMonth).isBefore(dayjs(regenBill.billingMonth))
          && b.status !== 'voided')
        .sort((a, b) => dayjs(b.billingMonth).valueOf() - dayjs(a.billingMonth).valueOf())[0];

      const trial = trialCalculate({
        contract,
        rule,
        channel,
        monthlyContracts,
        billingMonth: regenBill.billingMonth,
        waterEnd: values.waterEnd,
        electricEnd: values.electricEnd,
        prevBill
      });
      setRegenTrial(trial);
    } catch {
      message.warning('请先填写水电读数');
    }
  };

  const handleRegenSubmit = () => {
    if (!regenBill || !regenTrial || !regenTrial.canGenerate) return;
    const reason = '重新生成账单：修正水电读数或计费规则';
    const newBill = generateBill({
      contract: data.contracts.find(c => c.id === regenBill.contractId)!,
      rule: data.billingRules.find(r => r.id === data.contracts.find(c => c.id === regenBill.contractId)?.ruleId)!,
      channel: data.channels.find(c => c.id === data.contracts.find(c2 => c2.id === regenBill.contractId)?.channelId)!,
      monthlyContracts: countMonthlyContracts(
        data.contracts,
        data.contracts.find(c => c.id === regenBill.contractId)!.channelId,
        regenBill.billingMonth
      ),
      billingMonth: regenBill.billingMonth,
      waterEnd: regenForm.getFieldValue('waterEnd'),
      electricEnd: regenForm.getFieldValue('electricEnd'),
      prevBill: [...data.bills]
        .filter(b => b.contractId === regenBill.contractId
          && dayjs(b.billingMonth).isBefore(dayjs(regenBill.billingMonth))
          && b.status !== 'voided')
        .sort((a, b) => dayjs(b.billingMonth).valueOf() - dayjs(a.billingMonth).valueOf())[0],
      replacesBillId: regenBill.id,
      isRegenerated: true
    });
    if (!newBill) {
      message.error('生成失败');
      return;
    }
    voidAndRegenerateBill(regenBill.id, reason, { ...newBill });
    message.success('原账单已作废，新账单已生成');
    setRegenModalOpen(false);
    setRegenBill(null);
    setRegenTrial(null);
  };

  const renderBreakdown = (bd: BillBreakdown) => (
    <div>
      <Card size="small" type="inner" title="租期类型判定" style={{ marginBottom: 12 }}>
        <Row gutter={16}>
          <Col span={12}>
            <div style={{ color: '#666', fontSize: 12 }}>合同总租期</div>
            <div style={{ fontWeight: 600, fontSize: 16 }}>
              {bd.contractTotalDays} 天
              {bd.isShortTermByContract
                ? <Tag className="tag-short" style={{ marginLeft: 8 }}>短租 (≤ 界定天数)</Tag>
                : <Tag className="tag-long" style={{ marginLeft: 8 }}>长租</Tag>
              }
            </div>
          </Col>
          <Col span={12}>
            <div style={{ color: '#666', fontSize: 12 }}>账期有效天数 / 当月天数</div>
            <div style={{ fontWeight: 600, fontSize: 16 }}>
              {bd.effectiveDaysInPeriod} / {bd.periodDays} 天
              <Tag color="blue" style={{ marginLeft: 8 }}>按比例 {(bd.prorateFactor * 100).toFixed(1)}%</Tag>
            </div>
          </Col>
        </Row>
      </Card>

      <Card size="small" type="inner" title={
        <span>
          <CalculatorOutlined style={{ color: '#1677ff' }} /> 租金计算分解
        </span>
      } style={{ marginBottom: 12 }}>
        {bd.isShortTermByContract ? (
          <div>
            <div style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: '#666', fontSize: 12 }}>① 日租原始金额（日租单价 × 有效天数）</span>
                <span style={{ fontWeight: 600 }}>¥{bd.dailyCalculated.toFixed(2)}</span>
              </div>
              <Progress
                percent={100}
                showInfo={false}
                strokeColor="#d9d9d9"
                size="small"
              />
            </div>

            <div style={{ position: 'relative', marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: '#fa8c16', fontSize: 12, fontWeight: 600 }}>
                  📏 起步价保护线（起步价 × 按比例）
                </span>
                <span style={{ color: '#fa8c16', fontWeight: 600 }}>¥{bd.basePriceBaseline.toFixed(2)}</span>
              </div>
              <Progress
                percent={bd.dailyCalculated > 0
                  ? Math.min(100, Math.round(bd.basePriceBaseline / bd.dailyCalculated * 100))
                  : 100}
                showInfo={false}
                strokeColor="#faad14"
                size="small"
              />
              <div style={{ position: 'absolute', top: -22, fontSize: 10, color: '#fa8c16' }}>
                保护线
              </div>
            </div>

            {bd.basePriceProtection > 0 ? (
              <div style={{
                padding: '10px 12px',
                background: 'linear-gradient(90deg, #fff7e6 0%, #fffbe6 100%)',
                borderRadius: 6,
                border: '1px solid #ffd591',
                marginBottom: 12
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#ad6800' }}>
                    <ArrowUpOutlined /> 起步价保护触发：日租低于保护线，按保护线计
                  </span>
                  <strong style={{ color: '#fa8c16' }}>+ ¥{bd.basePriceProtection.toFixed(2)}</strong>
                </div>
              </div>
            ) : (
              <div style={{
                padding: '8px 12px',
                background: '#f6ffed',
                borderRadius: 6,
                border: '1px solid #b7eb8f',
                marginBottom: 12
              }}>
                <span style={{ color: '#389e0d' }}>
                  <CheckCircleOutlined /> 日租金额高于起步价保护线，按实际日租计
                </span>
              </div>
            )}

            <Divider style={{ margin: '8px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 14 }}>最终基础租金</strong>
              <span style={{ color: '#1677ff', fontSize: 20, fontWeight: 700 }}>¥{bd.finalBaseRent.toFixed(2)}</span>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: '#666', fontSize: 12 }}>① 月租原始金额（月租单价 × 按比例）</span>
                <span style={{ fontWeight: 600 }}>¥{bd.monthlyCalculated.toFixed(2)}</span>
              </div>
              <Progress
                percent={100}
                showInfo={false}
                strokeColor="#d9d9d9"
                size="small"
              />
            </div>

            <div style={{ position: 'relative', marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ color: '#52c41a', fontSize: 12, fontWeight: 600 }}>
                  🛡️ 封顶价保护线（封顶价 × 按比例）
                </span>
                <span style={{ color: '#52c41a', fontWeight: 600 }}>¥{bd.capPriceBaseline.toFixed(2)}</span>
              </div>
              <Progress
                percent={bd.monthlyCalculated > 0
                  ? Math.min(100, Math.round(bd.capPriceBaseline / bd.monthlyCalculated * 100))
                  : 100}
                showInfo={false}
                strokeColor="#52c41a"
                size="small"
              />
              <div style={{ position: 'absolute', top: -22, fontSize: 10, color: '#52c41a' }}>
                封顶线
              </div>
            </div>

            {bd.capPriceIntercept > 0 ? (
              <div style={{
                padding: '10px 12px',
                background: 'linear-gradient(90deg, #f6ffed 0%, #f0f5ff 100%)',
                borderRadius: 6,
                border: '1px solid #b7eb8f',
                marginBottom: 12
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#389e0d' }}>
                    <ArrowDownOutlined /> 封顶价拦截触发：月租超封顶线，按封顶线计
                  </span>
                  <strong style={{ color: '#52c41a' }}>- ¥{bd.capPriceIntercept.toFixed(2)}</strong>
                </div>
              </div>
            ) : (
              <div style={{
                padding: '8px 12px',
                background: '#fff7e6',
                borderRadius: 6,
                border: '1px solid #ffd591',
                marginBottom: 12
              }}>
                <span style={{ color: '#ad6800' }}>
                  <CheckCircleOutlined /> 月租金额低于封顶价保护线，按实际月租计
                </span>
              </div>
            )}

            <Divider style={{ margin: '8px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 14 }}>最终基础租金</strong>
              <span style={{ color: '#1677ff', fontSize: 20, fontWeight: 700 }}>¥{bd.finalBaseRent.toFixed(2)}</span>
            </div>
          </div>
        )}
      </Card>

      <Card size="small" type="inner" title="水电分摊计算" style={{ marginBottom: 12 }}>
        <Row gutter={16}>
          <Col span={12}>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label="水表起止读数">
                {bd.waterStartReading} → {bd.waterEndReading}
              </Descriptions.Item>
              <Descriptions.Item label="用水量">{bd.waterUsage} 吨</Descriptions.Item>
              <Descriptions.Item label="水费">¥{bd.waterFee.toFixed(2)}</Descriptions.Item>
            </Descriptions>
          </Col>
          <Col span={12}>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label="电表起止读数">
                {bd.electricStartReading} → {bd.electricEndReading}
              </Descriptions.Item>
              <Descriptions.Item label="用电量">{bd.electricUsage} 度</Descriptions.Item>
              <Descriptions.Item label="电费">¥{bd.electricFee.toFixed(2)}</Descriptions.Item>
            </Descriptions>
          </Col>
        </Row>
      </Card>

      <Card size="small" type="inner" title={
        <span>
          <RiseOutlined style={{ color: '#fa8c16' }} /> 阶梯抽成分解
        </span>
      }>
        <Descriptions column={1} size="small" bordered>
          <Descriptions.Item label="匹配阶梯档位">
            <Tag color="blue">{bd.tierMatched}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="适用抽成比例">
            <strong style={{ color: '#fa8c16' }}>{(bd.commissionRate * 100).toFixed(1)}%</strong>
          </Descriptions.Item>
          <Descriptions.Item label="应收总额（租金+水电）">¥{bd.totalBeforeCommission.toFixed(2)}</Descriptions.Item>
          <Descriptions.Item label={<span style={{ color: '#fa8c16' }}>渠道抽成金额</span>}>
            <span style={{ color: '#fa8c16' }}>- ¥{bd.commissionAmount.toFixed(2)}</span>
          </Descriptions.Item>
          <Descriptions.Item label={<strong style={{ color: '#52c41a' }}>实收净额</strong>}>
            <span style={{ color: '#52c41a', fontSize: 16, fontWeight: 600 }}>¥{bd.finalNetIncome.toFixed(2)}</span>
          </Descriptions.Item>
        </Descriptions>
      </Card>
    </div>
  );

  const columns = [
    {
      title: '账期',
      dataIndex: 'billingMonth',
      key: 'billingMonth',
      width: 90,
      render: (v: string, r: Bill) => (
        <Space direction="vertical" size={0}>
          <span>{v}</span>
          {r.isRegenerated && <Tag color="purple" style={{ fontSize: 10 }}>重算</Tag>}
        </Space>
      )
    },
    {
      title: '房间号',
      dataIndex: 'roomNumber',
      key: 'roomNumber',
      width: 80
    },
    {
      title: '租户',
      dataIndex: 'tenantName',
      key: 'tenantName',
      width: 80
    },
    {
      title: '租期类型',
      dataIndex: 'isShortTerm',
      key: 'isShortTerm',
      width: 80,
      render: (v: boolean) => v ? <Tag className="tag-short">短租</Tag> : <Tag className="tag-long">长租</Tag>
    },
    {
      title: '计费天数',
      dataIndex: 'daysInPeriod',
      key: 'daysInPeriod',
      width: 70
    },
    {
      title: '基础租金',
      dataIndex: 'baseRent',
      key: 'baseRent',
      width: 90,
      render: (v: number) => `¥${v.toFixed(2)}`
    },
    {
      title: '水电费',
      key: 'utility',
      width: 100,
      render: (_: any, r: Bill) => (
        <Tooltip title={`水费: ¥${r.waterFee.toFixed(2)}, 电费: ¥${r.electricFee.toFixed(2)}`}>
          ¥{(r.waterFee + r.electricFee).toFixed(2)}
        </Tooltip>
      )
    },
    {
      title: '应收总额',
      dataIndex: 'totalAmount',
      key: 'totalAmount',
      width: 100,
      render: (v: number) => <strong style={{ color: '#1677ff' }}>¥{v.toFixed(2)}</strong>
    },
    {
      title: '抽成比例',
      dataIndex: 'commissionRate',
      key: 'commissionRate',
      width: 80,
      render: (v: number) => `${(v * 100).toFixed(1)}%`
    },
    {
      title: '渠道抽成',
      dataIndex: 'commissionAmount',
      key: 'commissionAmount',
      width: 90,
      render: (v: number) => <span style={{ color: '#fa8c16' }}>¥{v.toFixed(2)}</span>
    },
    {
      title: '实收净额',
      dataIndex: 'netIncome',
      key: 'netIncome',
      width: 90,
      render: (v: number) => <strong style={{ color: '#52c41a' }}>¥{v.toFixed(2)}</strong>
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 80,
      render: (v: string) => {
        const map: any = { pending: 'orange', paid: 'green', overdue: 'red', voided: 'default' };
        const label: any = { pending: '待支付', paid: '已支付', overdue: '已逾期', voided: '已作废' };
        return <Tag color={map[v]}>{label[v]}</Tag>;
      }
    },
    {
      title: '操作',
      key: 'actions',
      width: 220,
      fixed: 'right' as const,
      render: (_: any, record: Bill) => (
        <Space size="small" wrap>
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => setViewingBill(record)}>
            明细
          </Button>
          {record.status === 'pending' && (
            <Button type="link" size="small" icon={<CheckCircleOutlined />} onClick={() => handleMarkPaid(record)}>
              收款
            </Button>
          )}
          {record.status !== 'voided' && (
            <>
              <Button type="link" size="small" icon={<RedoOutlined />} onClick={() => handleOpenRegenerate(record)}>
                重算
              </Button>
              <Button type="link" size="small" danger icon={<StopOutlined />} onClick={() => handleVoidBill(record)}>
                作废
              </Button>
            </>
          )}
          <Popconfirm title="确定删除？" onConfirm={() => { deleteBill(record.id); message.success('删除成功'); }}>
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
        <h2 className="page-title">账单生成管理</h2>
        <Space>
          <DatePicker
            picker="month"
            value={dayjs(billingMonth)}
            onChange={(d) => d && setBillingMonth(d.format('YYYY-MM'))}
            style={{ width: 160 }}
          />
          <Button icon={<ThunderboltOutlined />} onClick={handleBatchGenerate}>
            批量生成({eligibleContracts.length})
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => {
            setIsModalOpen(true);
            setTrialResult(null);
            form.resetFields();
          }}>
            生成单条账单
          </Button>
        </Space>
      </div>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={4}>
          <Card size="small">
            <Statistic title="有效账单数" value={billStats.count} suffix="条" />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic
              title="作废账单"
              value={billStats.voidCount}
              suffix="条"
              valueStyle={{ color: '#999' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="应收总额" value={billStats.total} precision={2} prefix="¥" />
          </Card>
        </Col>
        <Col span={4}>
          <Card size="small">
            <Statistic title="已收款" value={billStats.paid} precision={2} prefix="¥" valueStyle={{ color: '#52c41a' }} />
          </Card>
        </Col>
        <Col span={4}>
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
              <Option value="voided">已作废</Option>
            </Select>
          </Space>
        </div>
        <Table
          columns={columns}
          dataSource={filteredBills}
          rowKey="id"
          pagination={{ pageSize: 8 }}
          scroll={{ x: 1500 }}
        />
      </div>

      <Modal
        title={<span><CalculatorOutlined style={{ color: '#1677ff' }} /> 生成单条账单（含试算）</span>}
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        width={820}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Card size="small" type="inner" title="步骤1：选择合同与水电读数" style={{ marginBottom: 12 }}>
            <Form.Item label="选择合同" name="contractId" rules={[{ required: true, message: '请选择合同' }]}>
              <Select
                placeholder="请选择要生成账单的合同"
                onChange={() => setTrialResult(null)}
                showSearch
                optionFilterProp="children"
              >
                {data.contracts.filter(c => c.status === 'active').map(c => {
                  const inMonth = isContractInMonth(c, billingMonth);
                  return (
                    <Option key={c.id} value={c.id} disabled={!inMonth}>
                      {c.roomNumber} - {c.tenantName} ({c.startDate} ~ {c.endDate})
                      {!inMonth && <Tag color="red" style={{ marginLeft: 8 }}>租期外</Tag>}
                    </Option>
                  );
                })}
              </Select>
            </Form.Item>
            <div className="form-item-row">
              <Form.Item label="本月水表读数(吨)" name="waterEnd" rules={[{ required: true }]}>
                <InputNumber
                  min={0}
                  style={{ width: '100%' }}
                  onChange={() => setTrialResult(null)}
                />
              </Form.Item>
              <Form.Item label="本月电表读数(度)" name="electricEnd" rules={[{ required: true }]}>
                <InputNumber
                  min={0}
                  style={{ width: '100%' }}
                  onChange={() => setTrialResult(null)}
                />
              </Form.Item>
            </div>
            <Button type="dashed" block icon={<CalculatorOutlined />} onClick={handleTrialCalc}>
              开始计费试算
            </Button>
          </Card>

          {trialResult && (
            <Card size="small" type="inner" title="步骤2：查看计费分解" style={{ marginBottom: 12 }}>
              {!trialResult.canGenerate ? (
                <Alert
                  type="error"
                  showIcon
                  icon={<StopOutlined />}
                  message="无法生成账单"
                  description={trialResult.reason}
                />
              ) : (
                trialResult.breakdown && renderBreakdown(trialResult.breakdown)
              )}
            </Card>
          )}

          <Divider style={{ margin: '12px 0' }} />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setIsModalOpen(false)}>取消</Button>
            <Button
              type="primary"
              onClick={handleGenerateSingle}
              disabled={!trialResult?.canGenerate}
              icon={<CheckCircleOutlined />}
            >
              确认落账
            </Button>
          </div>
        </Form>
      </Modal>

      <Modal
        title={<span><EyeOutlined style={{ color: '#1677ff' }} /> 账单完整明细</span>}
        open={!!viewingBill}
        onCancel={() => setViewingBill(null)}
        width={820}
        footer={[
          <Button key="close" onClick={() => setViewingBill(null)}>关闭</Button>
        ]}
      >
        {viewingBill && (
          <div>
            <Descriptions column={2} bordered size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label="账期">{viewingBill.billingMonth}</Descriptions.Item>
              <Descriptions.Item label="房间">{viewingBill.roomNumber}</Descriptions.Item>
              <Descriptions.Item label="租户">{viewingBill.tenantName}</Descriptions.Item>
              <Descriptions.Item label="租期类型">
                {viewingBill.isShortTerm ? <Tag className="tag-short">短租</Tag> : <Tag className="tag-long">长租</Tag>}
              </Descriptions.Item>
              <Descriptions.Item label="截止日期">{viewingBill.dueDate}</Descriptions.Item>
              <Descriptions.Item label="状态">
                {viewingBill.status === 'paid' && <Tag color="green">已支付 {viewingBill.paidDate}</Tag>}
                {viewingBill.status === 'pending' && <Tag color="orange">待支付</Tag>}
                {viewingBill.status === 'overdue' && <Tag color="red">已逾期</Tag>}
                {viewingBill.status === 'voided' && (
                  <Tag color="default">已作废：{viewingBill.voidedReason}</Tag>
                )}
              </Descriptions.Item>
              {viewingBill.replacesBillId && (
                <Descriptions.Item label="关联" span={2}>
                  <Tag color="purple">此账单重新替代了旧账单</Tag>
                </Descriptions.Item>
              )}
              {viewingBill.replacedByBillId && (
                <Descriptions.Item label="关联" span={2}>
                  <Tag color="purple">此作废账单已被新账单替代</Tag>
                </Descriptions.Item>
              )}
            </Descriptions>
            {viewingBill.breakdown && renderBreakdown(viewingBill.breakdown)}
          </div>
        )}
      </Modal>

      <Modal
        title={<span><StopOutlined style={{ color: '#ff4d4f' }} /> 作废账单</span>}
        open={voidModalOpen}
        onOk={handleVoidSubmit}
        onCancel={() => { setVoidModalOpen(false); setVoidingBill(null); setVoidReason(''); }}
        okText="确认作废"
        okType="danger"
      >
        {voidingBill && (
          <div>
            <Alert
              type="warning"
              showIcon
              message="作废后保留历史记录，相关对账金额会自动重新计算"
              style={{ marginBottom: 16 }}
            />
            <Descriptions column={1} size="small" bordered style={{ marginBottom: 16 }}>
              <Descriptions.Item label="账单">
                {voidingBill.billingMonth} {voidingBill.roomNumber} {voidingBill.tenantName}
              </Descriptions.Item>
              <Descriptions.Item label="应收总额">¥{voidingBill.totalAmount.toFixed(2)}</Descriptions.Item>
              <Descriptions.Item label="实收净额">¥{voidingBill.netIncome.toFixed(2)}</Descriptions.Item>
            </Descriptions>
            <Form.Item label="作废原因（必填）" required>
              <TextArea
                rows={3}
                value={voidReason}
                onChange={e => setVoidReason(e.target.value)}
                placeholder="请输入作废原因，如：水电读数录入错误、计费规则调整等"
              />
            </Form.Item>
          </div>
        )}
      </Modal>

      <Modal
        title={<span><RedoOutlined style={{ color: '#722ed1' }} /> 作废并重新计算账单</span>}
        open={regenModalOpen}
        onCancel={() => { setRegenModalOpen(false); setRegenBill(null); setRegenTrial(null); }}
        footer={null}
        width={820}
        destroyOnClose
      >
        {regenBill && (
          <div>
            <Alert
              type="info"
              showIcon
              message="修改水电读数后重新计算，原账单将自动作废并保留记录"
              style={{ marginBottom: 16 }}
            />
            <Card size="small" type="inner" title="修改水电读数" style={{ marginBottom: 12 }}>
              <Descriptions column={2} size="small" bordered style={{ marginBottom: 12 }}>
                <Descriptions.Item label="原账单">
                  {regenBill.billingMonth} {regenBill.roomNumber} {regenBill.tenantName}
                </Descriptions.Item>
                <Descriptions.Item label="原应收总额">¥{regenBill.totalAmount.toFixed(2)}</Descriptions.Item>
              </Descriptions>
              <Form form={regenForm} layout="vertical">
                <div className="form-item-row">
                  <Form.Item label="新水表读数(吨)" name="waterEnd" rules={[{ required: true }]}>
                    <InputNumber min={0} style={{ width: '100%' }} onChange={() => setRegenTrial(null)} />
                  </Form.Item>
                  <Form.Item label="新电表读数(度)" name="electricEnd" rules={[{ required: true }]}>
                    <InputNumber min={0} style={{ width: '100%' }} onChange={() => setRegenTrial(null)} />
                  </Form.Item>
                </div>
              </Form>
              <Button type="dashed" block icon={<CalculatorOutlined />} onClick={handleRegenTrial}>
                重新试算
              </Button>
            </Card>

            {regenTrial && (
              <Card size="small" type="inner" title="新计费分解" style={{ marginBottom: 12 }}>
                {!regenTrial.canGenerate ? (
                  <Alert type="error" showIcon message="无法生成" description={regenTrial.reason} />
                ) : (
                  regenTrial.breakdown && (
                    <div>
                      {regenBill.breakdown && (
                        <Alert
                          type={regenTrial.totalAmount !== regenBill.totalAmount ? 'warning' : 'success'}
                          showIcon
                          message={
                            regenTrial.totalAmount !== regenBill.totalAmount
                              ? `金额变动: ¥${regenBill.totalAmount.toFixed(2)} → ¥${regenTrial.totalAmount.toFixed(2)} (差异: ¥${(regenTrial.totalAmount - regenBill.totalAmount).toFixed(2)})`
                              : '金额未发生变化'
                          }
                          style={{ marginBottom: 12 }}
                        />
                      )}
                      {renderBreakdown(regenTrial.breakdown)}
                    </div>
                  )
                )}
              </Card>
            )}

            <Divider style={{ margin: '12px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button onClick={() => { setRegenModalOpen(false); setRegenBill(null); setRegenTrial(null); }}>
                取消
              </Button>
              <Button
                type="primary"
                danger
                onClick={handleRegenSubmit}
                disabled={!regenTrial?.canGenerate}
                icon={<RedoOutlined />}
              >
                确认作废原账单并生成新账单
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default BillsPage;
