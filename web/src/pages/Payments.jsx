import React, { useState } from 'react';
import { Table, Button, Space, Tag, Modal, Form, Select, InputNumber, Input, message, Popconfirm, Card, Row, Col, Statistic } from 'antd';
import http from '../api/http';
import { useTable, useOptions, fmtMoney } from '../components/hooks';

export default function Payments() {
  const { data, loading, pagination, load } = useTable('/finance/payments');
  const [accounts] = useOptions('/base/accounts');
  const [customers] = useOptions('/partners/customers?pageSize=500&has_debt=1');
  const [suppliers] = useOptions('/partners/suppliers?pageSize=500&has_debt=1');
  const [summary, setSummary] = useState(null);
  const [type, setType] = useState(null); // 'receive' | 'pay'
  const [form] = Form.useForm();

  const loadSummary = React.useCallback(() => { http.get('/finance/summary').then(setSummary); }, []);
  React.useEffect(loadSummary, [loadSummary]);

  const submit = async () => {
    const vals = await form.validateFields();
    await http.post('/finance/payments', { ...vals, type });
    message.success(type === 'receive' ? '收款成功，已冲减客户欠款' : '付款成功，已冲减应付欠款');
    setType(null);
    form.resetFields();
    load();
    loadSummary();
  };

  const voidIt = async (id) => {
    await http.post(`/finance/payments/void/${id}`);
    message.success('已作废并回冲');
    load();
    loadSummary();
  };

  const partnerRows = type === 'receive' ? (customers.rows || []) : (suppliers.rows || []);

  return (
    <div>
      {summary && (
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={8}><Card size="small"><Statistic title="应收欠款合计(客户欠我)" value={summary.receivable} precision={2} prefix="¥" valueStyle={{ color: '#fa8c16', fontSize: 20 }} /></Card></Col>
          <Col span={8}><Card size="small"><Statistic title="应付欠款合计(我欠供应商)" value={summary.payable} precision={2} prefix="¥" valueStyle={{ color: '#cf1322', fontSize: 20 }} /></Card></Col>
          <Col span={8}><Card size="small"><Statistic title="账户资金合计" value={summary.totalBalance} precision={2} prefix="¥" valueStyle={{ fontSize: 20 }} /></Card></Col>
        </Row>
      )}
      <Space style={{ marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>收款 / 付款单</h2>
        <Button type="primary" onClick={() => setType('receive')}>+ 客户收款</Button>
        <Button onClick={() => setType('pay')}>+ 供应商付款</Button>
      </Space>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        columns={[
          { title: '单号', dataIndex: 'payment_no' },
          { title: '类型', dataIndex: 'type', render: (v) => (v === 'receive' ? <Tag color="green">收款</Tag> : <Tag color="red">付款</Tag>) },
          { title: '往来单位', dataIndex: 'partner_name' },
          { title: '金额', dataIndex: 'amount', align: 'right', render: fmtMoney },
          { title: '结算账户', dataIndex: 'account_name' },
          { title: '经手人', dataIndex: 'user_name' },
          { title: '备注', dataIndex: 'remark', ellipsis: true },
          { title: '时间', dataIndex: 'created_at', width: 160 },
          { title: '状态', dataIndex: 'status', render: (v) => (v ? <Tag color="green">有效</Tag> : <Tag color="red">已作废</Tag>) },
          {
            title: '操作', width: 70,
            render: (_, r) => r.status === 1 && (
              <Popconfirm title="作废将回冲欠款与账户余额，确定？" onConfirm={() => voidIt(r.id)}>
                <a style={{ color: '#cf1322' }}>作废</a>
              </Popconfirm>
            ),
          },
        ]}
      />
      <Modal title={type === 'receive' ? '客户收款（冲减应收欠款）' : '供应商付款（冲减应付欠款）'}
        open={!!type} onOk={submit} onCancel={() => setType(null)} destroyOnClose>
        <Form form={form} layout="vertical">
          <Form.Item name="partner_id" label={type === 'receive' ? '客户(仅显示有欠款的)' : '供应商(仅显示有欠款的)'} rules={[{ required: true, message: '必选' }]}>
            <Select showSearch optionFilterProp="label"
              options={partnerRows.map((p) => ({ value: p.id, label: `${p.name}（欠 ${fmtMoney(p.debt)}）` }))} />
          </Form.Item>
          <Form.Item name="amount" label="金额" rules={[{ required: true, message: '必填' }]}>
            <InputNumber min={0.01} prefix="¥" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="account_id" label="结算账户" rules={[{ required: true, message: '必选' }]}>
            <Select options={accounts.filter((a) => a.status).map((a) => ({ value: a.id, label: `${a.name}（余额 ${fmtMoney(a.balance)}）` }))} />
          </Form.Item>
          <Form.Item name="remark" label="备注"><Input /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
