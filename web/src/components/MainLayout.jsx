import React, { useMemo, useState } from 'react';
import { Layout, Menu, Dropdown, Avatar, Modal, Form, Input, message } from 'antd';
import {
  HomeOutlined, ShoppingCartOutlined, ShoppingOutlined, SkinOutlined, DatabaseOutlined,
  TeamOutlined, AccountBookOutlined, BarChartOutlined, SettingOutlined, UserOutlined, DownOutlined,
} from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import http from '../api/http';
import { ROLES } from './hooks';

const { Header, Sider, Content } = Layout;

const MENUS = [
  { key: '/', icon: <HomeOutlined />, label: '经营概况', roles: ['admin', 'manager', 'clerk'] },
  {
    key: 'sale', icon: <ShoppingCartOutlined />, label: '销售管理', roles: ['admin', 'manager', 'clerk'],
    children: [
      { key: '/sale/new', label: '销售开单' },
      { key: '/sale/list', label: '销货单据' },
      { key: '/sale/return', label: '销售退货' },
      { key: '/sale/return-list', label: '退货单据' },
      { key: '/sale/backorders', label: '欠货管理' },
    ],
  },
  {
    key: 'purchase', icon: <ShoppingOutlined />, label: '采购管理', roles: ['admin', 'manager'],
    children: [
      { key: '/purchase/new', label: '采购进货' },
      { key: '/purchase/list', label: '进货单据' },
      { key: '/purchase/return', label: '采购退货' },
      { key: '/purchase/return-list', label: '退货单据' },
    ],
  },
  {
    key: 'product', icon: <SkinOutlined />, label: '商品管理', roles: ['admin', 'manager', 'clerk'],
    children: [
      { key: '/products', label: '商品列表' },
      { key: '/categories', label: '分类/颜色/尺码' },
    ],
  },
  {
    key: 'inventory', icon: <DatabaseOutlined />, label: '库存管理', roles: ['admin', 'manager', 'clerk'],
    children: [
      { key: '/stocks', label: '库存查询' },
      { key: '/flows', label: '出入库流水' },
      { key: '/transfers', label: '库存调拨' },
      { key: '/stocktakes', label: '库存盘点' },
    ],
  },
  {
    key: 'partner', icon: <TeamOutlined />, label: '往来单位', roles: ['admin', 'manager', 'clerk'],
    children: [
      { key: '/customers', label: '客户管理' },
      { key: '/suppliers', label: '供应商管理' },
    ],
  },
  {
    key: 'finance', icon: <AccountBookOutlined />, label: '财务管理', roles: ['admin', 'manager'],
    children: [
      { key: '/finance/payments', label: '收款/付款' },
      { key: '/finance/expenses', label: '经营开支' },
      { key: '/finance/accounts', label: '资金账户' },
    ],
  },
  {
    key: 'report', icon: <BarChartOutlined />, label: '报表中心', roles: ['admin', 'manager'],
    children: [
      { key: '/reports/sales', label: '销售统计' },
      { key: '/reports/profit', label: '利润报表' },
      { key: '/reports/movers', label: '滞销热销' },
    ],
  },
  {
    key: 'settings', icon: <SettingOutlined />, label: '系统设置', roles: ['admin'],
    children: [
      { key: '/settings/users', label: '员工管理' },
      { key: '/settings/warehouses', label: '仓库管理' },
      { key: '/settings/shop', label: '店铺设置' },
      { key: '/settings/oplogs', label: '操作日志' },
    ],
  },
];

export default function MainLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [pwdOpen, setPwdOpen] = useState(false);
  const [form] = Form.useForm();
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const items = useMemo(() => MENUS.filter((m) => !m.roles || m.roles.includes(user.role)), [user.role]);
  const openKey = MENUS.find((m) => m.children?.some((c) => c.key === location.pathname))?.key;

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  const changePwd = async () => {
    const vals = await form.validateFields();
    await http.post('/auth/change-password', vals);
    message.success('密码已修改');
    setPwdOpen(false);
    form.resetFields();
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={210} theme="dark">
        <div style={{ color: '#fff', fontSize: 18, fontWeight: 700, padding: '16px 24px', letterSpacing: 2 }}>
          🏪 生意通
        </div>
        <Menu
          theme="dark" mode="inline" items={items}
          selectedKeys={[location.pathname]}
          defaultOpenKeys={openKey ? [openKey] : []}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', padding: '0 24px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', boxShadow: '0 1px 4px rgba(0,21,41,.08)' }}>
          <Dropdown
            menu={{
              items: [
                { key: 'pwd', label: '修改密码', onClick: () => setPwdOpen(true) },
                { key: 'logout', label: '退出登录', onClick: logout },
              ],
            }}
          >
            <span style={{ cursor: 'pointer' }}>
              <Avatar size="small" icon={<UserOutlined />} style={{ marginRight: 8 }} />
              {user.name}（{ROLES[user.role] || user.role}） <DownOutlined style={{ fontSize: 10 }} />
            </span>
          </Dropdown>
        </Header>
        <Content style={{ margin: 16, background: '#fff', padding: 16, borderRadius: 8, overflow: 'auto' }}>
          <Outlet />
        </Content>
      </Layout>
      <Modal title="修改密码" open={pwdOpen} onOk={changePwd} onCancel={() => setPwdOpen(false)} destroyOnClose>
        <Form form={form} layout="vertical">
          <Form.Item name="oldPassword" label="原密码" rules={[{ required: true, message: '请输入原密码' }]}>
            <Input.Password />
          </Form.Item>
          <Form.Item name="newPassword" label="新密码" rules={[{ required: true, min: 4, message: '新密码至少4位' }]}>
            <Input.Password />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}
