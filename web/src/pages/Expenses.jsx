import React, { useState } from 'react';
import { Table, Button, Space, Tag, Modal, Form, Select, InputNumber, Input, DatePicker, message, Popconfirm } from 'antd';
import dayjs from 'dayjs';
import http from '../api/http';
import { useTable, useOptions, fmtMoney } from '../components/hooks';

const CATEGORIES = ['房租', '水电', '工资', '物流快递', '装修耗材', '推广费', '其他'];

export default function Expenses() {
  const { data, loading, pagination, search, load } = useTable('/finance/expenses');
  const [accounts] = useOptions('/base/accounts');
  const [dates, setDates] = useState(null);
  const [category, setCategory] = useState();
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();

  const doSearch = () => search({ category, start: dates?.[0]?.format('YYYY-MM-DD'), end: dates?.[1]?.format('YYYY-MM-DD') });

  const submit = async () => {
    const vals = await form.validateFields();
    await http.post('/finance/expenses', { ...vals, expense_date: vals.expense_date.format('YYYY-MM-DD') });
    message.success('开支已记账');
    setOpen(false);
    form.resetFields();
    load();
  };

  const voidIt = async (id) => {
    await http.post(`/finance/expenses/void/${id}`);
    message.success('已作废并回冲账户');
    load();
  };

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <h2 style={{ margin: 0 }}>经营开支</h2>
        <Select placeholder="开支类别" allowClear style={{ width: 130 }} value={category} onChange={setCategory}
          options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        <DatePicker.RangePicker value={dates} onChange={setDates} />
        <Button type="primary" onClick={doSearch}>查询</Button>
        <Button onClick={() => setOpen(true)}>+ 记一笔开支</Button>
        <span style={{ color: '#999' }}>合计: <b style={{ color: '#cf1322' }}>{fmtMoney(data.sum)}</b></span>
      </Space>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        columns={[
          { title: '单号', dataIndex: 'expense_no' },
          { title: '日期', dataIndex: 'expense_date' },
          { title: '类别', dataIndex: 'category', render: (v) => <Tag>{v}</Tag> },
          { title: '金额', dataIndex: 'amount', align: 'right', render: fmtMoney },
          { title: '支付账户', dataIndex: 'account_name' },
          { title: '经手人', dataIndex: 'user_name' },
          { title: '备注', dataIndex: 'remark', ellipsis: true },
          { title: '状态', dataIndex: 'status', render: (v) => (v ? <Tag color="green">有效</Tag> : <Tag color="red">已作废</Tag>) },
          {
            title: '操作', width: 70,
            render: (_, r) => r.status === 1 && (
              <Popconfirm title="作废将回冲账户余额，确定？" onConfirm={() => voidIt(r.id)}>
                <a style={{ color: '#cf1322' }}>作废</a>
              </Popconfirm>
            ),
          },
        ]}
      />
      <Modal title="记一笔开支" open={open} onOk={submit} onCancel={() => setOpen(false)} destroyOnClose>
        <Form form={form} layout="vertical">
          <Form.Item name="category" label="类别" initialValue="其他">
            <Select options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
          </Form.Item>
          <Form.Item name="amount" label="金额" rules={[{ required: true, message: '必填' }]}>
            <InputNumber min={0.01} prefix="¥" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="account_id" label="支付账户" rules={[{ required: true, message: '必选' }]}>
            <Select options={accounts.filter((a) => a.status).map((a) => ({ value: a.id, label: `${a.name}（余额 ${fmtMoney(a.balance)}）` }))} />
          </Form.Item>
          <Form.Item name="expense_date" label="开支日期" initialValue={dayjs()}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="remark" label="备注"><Input /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
