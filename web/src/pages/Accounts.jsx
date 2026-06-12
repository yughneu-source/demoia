import React, { useState } from 'react';
import { Table, Button, Space, Tag, Modal, Form, Select, Input, InputNumber, message } from 'antd';
import http from '../api/http';
import { useOptions, fmtMoney, ACCOUNT_TYPES } from '../components/hooks';

export default function Accounts() {
  const [accounts, reload] = useOptions('/base/accounts');
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();

  const save = async () => {
    const vals = await form.validateFields();
    if (editing.id) await http.put(`/base/accounts/${editing.id}`, vals);
    else await http.post('/base/accounts', vals);
    message.success('已保存');
    setEditing(null);
    reload();
  };

  const total = accounts.filter((a) => a.status).reduce((s, a) => s + a.balance, 0);

  return (
    <div>
      <Space style={{ marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>资金账户</h2>
        <Button type="primary" onClick={() => { form.resetFields(); setEditing({}); }}>+ 新增账户</Button>
        <span style={{ color: '#999' }}>启用账户余额合计: <b style={{ color: '#cf1322' }}>{fmtMoney(total)}</b></span>
      </Space>
      <Table
        rowKey="id" size="small" dataSource={accounts} pagination={false}
        columns={[
          { title: '账户名称', dataIndex: 'name' },
          { title: '类型', dataIndex: 'type', render: (v) => <Tag>{ACCOUNT_TYPES[v] || v}</Tag> },
          { title: '当前余额', dataIndex: 'balance', align: 'right', render: (v) => <b style={{ color: v < 0 ? '#cf1322' : undefined }}>{fmtMoney(v)}</b> },
          { title: '状态', dataIndex: 'status', render: (v) => (v ? <Tag color="green">启用</Tag> : <Tag>停用</Tag>) },
          { title: '操作', width: 70, render: (_, r) => <a onClick={() => { form.setFieldsValue(r); setEditing(r); }}>编辑</a> },
        ]}
      />
      <Modal title={editing?.id ? '编辑账户' : '新增账户'} open={!!editing} onOk={save} onCancel={() => setEditing(null)} destroyOnClose>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="账户名称" rules={[{ required: true, message: '必填' }]}><Input /></Form.Item>
          <Form.Item name="type" label="类型" initialValue="cash">
            <Select options={Object.entries(ACCOUNT_TYPES).map(([v, l]) => ({ value: v, label: l }))} />
          </Form.Item>
          {!editing?.id && <Form.Item name="balance" label="期初余额" initialValue={0}><InputNumber prefix="¥" style={{ width: '100%' }} /></Form.Item>}
          {editing?.id && <Form.Item name="status" label="状态" initialValue={1}><Select options={[{ value: 1, label: '启用' }, { value: 0, label: '停用' }]} /></Form.Item>}
        </Form>
      </Modal>
    </div>
  );
}
