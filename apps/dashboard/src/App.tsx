import { Layout, Menu, Typography } from 'antd';
import { ApiOutlined, ControlOutlined, GiftOutlined, SettingOutlined } from '@ant-design/icons';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import ControlPage from './pages/Control';
import MappingPage from './pages/Mapping';
import MoneyGunPage from './pages/MoneyGun';

const { Header, Sider, Content } = Layout;

const items = [
  { key: '/', icon: <ControlOutlined />, label: <Link to="/">Điều khiển</Link> },
  { key: '/mapping', icon: <ApiOutlined />, label: <Link to="/mapping">Cú pháp &amp; luật</Link> },
  { key: '/money-gun', icon: <GiftOutlined />, label: <Link to="/money-gun">Money Gun</Link> },
];

export default function App() {
  const loc = useLocation();
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider breakpoint="lg" collapsedWidth={64} theme="dark" style={{ background: '#0a0c16' }}>
        <div style={{ padding: 16 }}>
          <div className="brand-title" style={{ fontSize: 16 }}>
            NEON POOL
          </div>
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            Live Dashboard
          </Typography.Text>
        </div>
        <Menu theme="dark" mode="inline" selectedKeys={[loc.pathname]} items={items} style={{ background: 'transparent' }} />
      </Sider>
      <Layout>
        <Header
          style={{
            background: 'linear-gradient(90deg, #101428, #1a1030)',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            borderBottom: '1px solid #1e2438',
          }}
        >
          <SettingOutlined style={{ color: '#00d4c8' }} />
          <Typography.Text style={{ color: '#cde' }}>Bảng quản lý Neon Pool Party · TikTok LIVE</Typography.Text>
        </Header>
        <Content style={{ padding: 24 }}>
          <Routes>
            <Route path="/" element={<ControlPage />} />
            <Route path="/mapping" element={<MappingPage />} />
            <Route path="/money-gun" element={<MoneyGunPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  );
}
