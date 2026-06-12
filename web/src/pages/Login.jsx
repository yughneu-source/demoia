import React, { useState } from 'react';
import { Card, Form, Input, Button, message } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import http from '../api/http';

export default function Login() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const onFinish = async (vals) => {
    setLoading(true);
    try {
      const { token, user } = await http.post('/auth/login', vals);
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
      message.success(`欢迎回来，${user.name}`);
      navigate('/');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg,#1677ff 0%,#36cfc9 100%)' }}>
      <Card style={{ width: 380, boxShadow: '0 8px 24px rgba(0,0,0,.2)' }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontSize: 28, fontWeight: 700 }}>🏪 生意通</div>
          <div style={{ color: '#999' }}>批发零售 · 进销存管理系统</div>
        </div>
        <Form onFinish={onFinish} size="large">
          <Form.Item name="username" rules={[{ required: true, message: '请输入用户名' }]}>
            <Input prefix={<UserOutlined />} placeholder="用户名" autoFocus />
          </Form.Item>
          <Form.Item name="password" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="密码" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading}>登 录</Button>
        </Form>
        <div style={{ marginTop: 16, color: '#999', fontSize: 12, textAlign: 'center' }}>
          演示账号: admin / 123456
        </div>
      </Card>
    </div>
  );
}
