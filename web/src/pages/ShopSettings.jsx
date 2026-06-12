import React, { useEffect } from 'react';
import { Form, Input, Button, Card, message } from 'antd';
import http from '../api/http';

export default function ShopSettings() {
  const [form] = Form.useForm();
  useEffect(() => { http.get('/base/shop').then((s) => form.setFieldsValue(s)); }, [form]);

  const save = async () => {
    await http.put('/base/shop', await form.validateFields());
    message.success('店铺信息已保存');
  };

  return (
    <div>
      <h2 style={{ marginTop: 0 }}>店铺设置</h2>
      <Card style={{ maxWidth: 560 }}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="店铺名称(打印在单据抬头)" rules={[{ required: true, message: '必填' }]}><Input /></Form.Item>
          <Form.Item name="contact" label="联系人"><Input /></Form.Item>
          <Form.Item name="phone" label="联系电话"><Input /></Form.Item>
          <Form.Item name="address" label="店铺地址"><Input /></Form.Item>
          <Form.Item name="ticket_footer" label="小票底部留言"><Input.TextArea rows={2} placeholder="如: 货品售出, 7天内凭小票可调换" /></Form.Item>
          <Button type="primary" onClick={save}>保存</Button>
        </Form>
      </Card>
    </div>
  );
}
