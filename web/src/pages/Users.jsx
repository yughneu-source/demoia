import React, { useState } from 'react';
import { Table, Button, Space, Tag, Modal, Form, Select, Input, message } from 'antd';
import http from '../api/http';
import { useOptions, ROLES } from '../components/hooks';

export default function Users() {
  const [users, reload] = useOptions('/base/users');
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();

  const save = async () => {
    const vals = await form.validateFields();
    if (editing.id) await http.put(`/base/users/${editing.id}`, vals);
    else await http.post('/base/users', vals);
    message.success('已保存');
    setEditing(null);
    reload();
  };

  return (
    <div>
      <Space style={{ marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>员工管理</h2>
        <Button type="primary" onClick={() => { form.resetFields(); setEditing({}); }}>+ 新增员工</Button>
        <span style={{ color: '#999' }}>角色权限: 老板=全部 / 店长=除系统设置外全部 / 店员=开单与查询</span>
      </Space>
      <Table
        rowKey="id" size="small" dataSource={users} pagination={false}
        columns={[
          { title: '用户名', dataIndex: 'username' },
          { title: '姓名', dataIndex: 'name' },
          { title: '电话', dataIndex: 'phone' },
          { title: '角色', dataIndex: 'role', render: (v) => <Tag color={{ admin: 'gold', manager: 'blue', clerk: 'default' }[v]}>{ROLES[v] || v}</Tag> },
          { title: '状态', dataIndex: 'status', render: (v) => (v ? <Tag color="green">在职</Tag> : <Tag>停用</Tag>) },
          { title: '创建时间', dataIndex: 'created_at' },
          { title: '操作', width: 70, render: (_, r) => <a onClick={() => { form.setFieldsValue({ ...r, password: undefined }); setEditing(r); }}>编辑</a> },
        ]}
      />
      <Modal title={editing?.id ? '编辑员工' : '新增员工'} open={!!editing} onOk={save} onCancel={() => setEditing(null)} destroyOnClose>
        <Form form={form} layout="vertical">
          {!editing?.id && <Form.Item name="username" label="登录用户名" rules={[{ required: true, message: '必填' }]}><Input /></Form.Item>}
          <Form.Item name="name" label="姓名" rules={[{ required: true, message: '必填' }]}><Input /></Form.Item>
          <Form.Item name="phone" label="电话"><Input /></Form.Item>
          <Form.Item name="role" label="角色" initialValue="clerk">
            <Select options={Object.entries(ROLES).map(([v, l]) => ({ value: v, label: l }))} />
          </Form.Item>
          <Form.Item name="password" label={editing?.id ? '重置密码(留空不变)' : '初始密码'} rules={editing?.id ? [] : [{ required: true, message: '必填' }]}>
            <Input.Password />
          </Form.Item>
          {editing?.id && <Form.Item name="status" label="状态" initialValue={1}><Select options={[{ value: 1, label: '在职' }, { value: 0, label: '停用' }]} /></Form.Item>}
        </Form>
      </Modal>
    </div>
  );
}
