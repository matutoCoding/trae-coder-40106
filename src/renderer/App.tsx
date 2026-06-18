import React, { useState, useEffect } from 'react';
import { Layout, Menu, Button, Modal } from 'antd';
import {
  CalculatorOutlined,
  FileTextOutlined,
  RiseOutlined,
  AuditOutlined,
  ReloadOutlined
} from '@ant-design/icons';
import { useAppStore } from './store/useAppStore';
import BillingRulesPage from './pages/BillingRulesPage';
import BillsPage from './pages/BillsPage';
import CommissionPage from './pages/CommissionPage';
import ReconciliationPage from './pages/ReconciliationPage';

const { Header, Sider, Content } = Layout;

const App: React.FC = () => {
  const [activeKey, setActiveKey] = useState('rules');
  const { loadData, loaded, initSample, data } = useAppStore();

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleInitSample = () => {
    Modal.confirm({
      title: '初始化示例数据',
      content: '这将覆盖当前数据，确定要初始化示例数据吗？',
      onOk: async () => {
        await initSample();
        Modal.success({ title: '成功', content: '示例数据已加载！' });
      }
    });
  };

  const menuItems = [
    { key: 'rules', icon: <CalculatorOutlined />, label: '计费规则' },
    { key: 'bills', icon: <FileTextOutlined />, label: '账单生成' },
    { key: 'commission', icon: <RiseOutlined />, label: '阶梯抽成' },
    { key: 'reconciliation', icon: <AuditOutlined />, label: '对账明细' }
  ];

  const renderPage = () => {
    switch (activeKey) {
      case 'rules':
        return <BillingRulesPage />;
      case 'bills':
        return <BillsPage />;
      case 'commission':
        return <CommissionPage />;
      case 'reconciliation':
        return <ReconciliationPage />;
      default:
        return <BillingRulesPage />;
    }
  };

  if (!loaded) {
    return <div style={{ padding: 50, textAlign: 'center' }}>加载中...</div>;
  }

  return (
    <Layout className="app-layout">
      <Header className="app-header">
        <h1>长租公寓收租系统</h1>
        <div style={{ display: 'flex', gap: 12 }}>
          <Button icon={<ReloadOutlined />} onClick={handleInitSample}>
            加载示例数据
          </Button>
        </div>
      </Header>
      <Layout style={{ flex: 1 }}>
        <Sider width={200} className="app-sider" theme="light">
          <Menu
            mode="inline"
            selectedKeys={[activeKey]}
            onClick={({ key }) => setActiveKey(key)}
            items={menuItems}
            style={{ height: '100%', borderRight: 0 }}
          />
        </Sider>
        <Content className="app-content">
          {renderPage()}
        </Content>
      </Layout>
    </Layout>
  );
};

export default App;
