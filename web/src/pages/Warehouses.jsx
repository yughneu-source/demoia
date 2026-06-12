import React, { useState } from 'react';
import { Table, Button, Space, Tag, Modal, Form, Select, Input, message } from 'antd';
import http from '../api/http';
import { useOptions } from '../components/hooks';

export default function Warehouses() {
  const [warehouses, reload] = useOptions('/base/warehouses');
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();

  const save = async () => {
    const vals = await form.validateFields();
    if (editing.id) await http.put(`/base/warehouses/${editing.id}`, vals);
    else await http.post('/base/warehouses', vals);
    message.success('已保存');
    setEditing(null);
    reload();
  };

  return (
    <div>
      <Space style={{ marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>仓库管理</h2>
        <Button type="primary" onClick={() => { form.resetFields(); setEditing({}); }}>+ 新增仓库</Button>
      </Space>
      <Table
        rowKey="id" size="small" dataSource={warehouses} pagination={false}
        columns={[
          { title: '仓库名称', dataIndex: 'name' },
          { title: '备注', dataIndex: 'remark' },
          { title: '状态', dataIndex: 'status', render: (v) => (v ? <Tag color="green">启用</Tag> : <Tag>停用</Tag>) },
          { title: '操作', width: 70, render: (_, r) => <a onClick={() => { form.setFieldsValue(r); setEditing(r); }}>编辑</a> },
        ]}
      />
      <Modal title={editing?.id ? '编辑仓库' : '新增仓库'} open={!!editing} onOk={save} onCancel={() => setEditing(null)} destroyOnClose>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="仓库名称" rules={[{ required: true, message: '必填' }]}><Input /></Form.Item>
          <Form.Item name="remark" label="备注"><Input /></Form.Item>
          {editing?.id && <Form.Item name="status" label="状态" initialValue={1}><Select options={[{ value: 1, label: '启用' }, { value: 0, label: '停用' }]} /></Form.Item>}
        </Form>
      </Modal>
    </div>
  );
}
