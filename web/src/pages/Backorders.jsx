import React, { useState } from 'react';
import { Table, Input, Button, Space, Tag, Modal, Select, InputNumber, message, Popconfirm } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import http from '../api/http';
import { useTable, useOptions, fmtMoney, PRICE_FIELD } from '../components/hooks';
import SkuPicker from '../components/SkuPicker.jsx';

const STATUS = { 1: ['欠货中', 'orange'], 2: ['已交货', 'green'], 0: ['已取消', 'default'] };

export default function Backorders() {
  const { data, loading, pagination, search, load } = useTable('/backorders', { status: 1 });
  const [customers] = useOptions('/partners/customers?pageSize=500');
  const [warehouses] = useOptions('/base/warehouses');
  const [accounts] = useOptions('/base/accounts');
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState(1);
  const [open, setOpen] = useState(false);
  const [customerId, setCustomerId] = useState();
  const [remark, setRemark] = useState('');
  const [lines, setLines] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deliver, setDeliver] = useState(null); // {warehouse_id, account_id, paid_amount}

  const customerRows = customers.rows || [];
  const customer = customerRows.find((c) => c.id === customerId);

  const addLines = (picked) => {
    const next = [...lines];
    for (const { sku, qty } of picked) {
      const exist = next.find((l) => l.sku_id === sku.sku_id);
      if (exist) exist.qty += qty;
      else next.push({ sku_id: sku.sku_id, code: sku.code, name: sku.name, color: sku.color, size: sku.size, qty, price: sku[PRICE_FIELD[customer?.level || 'wholesale']] });
    }
    setLines(next);
  };

  const submit = async () => {
    if (!customerId) return message.warning('请选择客户');
    if (!lines.length) return message.warning('请添加欠货明细');
    await http.post('/backorders', { customer_id: customerId, remark, items: lines.map((l) => ({ sku_id: l.sku_id, qty: l.qty, price: l.price })) });
    message.success('欠货已登记，到货后可在本页交货核销');
    setOpen(false); setLines([]); setRemark('');
    load();
  };

  const doDeliver = async () => {
    if (!deliver?.warehouse_id) return message.warning('请选择出货仓库');
    const res = await http.post('/backorders/deliver', { ids: selectedIds, ...deliver });
    message.success(`交货成功，已生成销货单 ${res.order_no}`);
    setDeliver(null); setSelectedIds([]);
    load();
  };

  const selectedRows = data.rows.filter((r) => selectedIds.includes(r.id));
  const selectedAmount = selectedRows.reduce((a, r) => a + r.qty * r.price, 0);
  const sameCustomer = new Set(selectedRows.map((r) => r.customer_id)).size <= 1;

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <h2 style={{ margin: 0 }}>欠货管理</h2>
        <Input placeholder="单号/客户/货号" value={keyword} onChange={(e) => setKeyword(e.target.value)} onPressEnter={() => search({ keyword, status })} allowClear style={{ width: 180 }} />
        <Select style={{ width: 110 }} value={status} onChange={setStatus}
          options={[{ value: '', label: '全部状态' }, { value: 1, label: '欠货中' }, { value: 2, label: '已交货' }, { value: 0, label: '已取消' }]} />
        <Button type="primary" onClick={() => search({ keyword, status })}>查询</Button>
        <Button onClick={() => setOpen(true)}>+ 欠货登记</Button>
        <Button type="primary" ghost disabled={!selectedIds.length || !sameCustomer}
          onClick={() => setDeliver({ paid_amount: 0 })}>
          交货核销({selectedIds.length})
        </Button>
        {!sameCustomer && <Tag color="red">一次只能为同一客户交货</Tag>}
        <span style={{ color: '#999' }}>欠货中总数量: <b style={{ color: '#fa8c16' }}>{data.pendingQty}</b> 件</span>
      </Space>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        rowSelection={{
          selectedRowKeys: selectedIds,
          onChange: setSelectedIds,
          getCheckboxProps: (r) => ({ disabled: r.status !== 1 }),
        }}
        columns={[
          { title: '单号', dataIndex: 'backorder_no' },
          { title: '客户', dataIndex: 'customer_name' },
          { title: '货号', dataIndex: 'code' },
          { title: '品名', dataIndex: 'product_name', ellipsis: true },
          { title: '颜色/尺码', render: (_, r) => `${r.color || '-'}/${r.size || '-'}` },
          { title: '欠货数量', dataIndex: 'qty', align: 'right' },
          { title: '约定单价', dataIndex: 'price', align: 'right', render: fmtMoney },
          { title: '当前可用库存', dataIndex: 'available_stock', align: 'right', render: (v, r) => <span style={{ color: r.status === 1 && v >= r.qty ? '#3f8600' : undefined }}>{v}{r.status === 1 && v >= r.qty && ' ✓可交'}</span> },
          { title: '状态', dataIndex: 'status', render: (v) => <Tag color={STATUS[v][1]}>{STATUS[v][0]}</Tag> },
          { title: '交货单号', dataIndex: 'deliver_order_no', render: (v) => v || '-' },
          { title: '登记时间', dataIndex: 'created_at', width: 160 },
          {
            title: '操作', width: 70,
            render: (_, r) => r.status === 1 && (
              <Popconfirm title="确定取消该欠货记录？" onConfirm={async () => { await http.post(`/backorders/cancel/${r.id}`); message.success('已取消'); load(); }}>
                <a style={{ color: '#cf1322' }}>取消</a>
              </Popconfirm>
            ),
          },
        ]}
      />

      <Modal title="欠货登记（客户要货但当前缺货）" open={open} onOk={submit} onCancel={() => setOpen(false)} width={800} okText="登记欠货">
        <Space style={{ marginBottom: 12 }} wrap>
          <Select placeholder="选择客户" showSearch optionFilterProp="label" style={{ width: 220 }} value={customerId} onChange={setCustomerId}
            options={customerRows.map((c) => ({ value: c.id, label: `${c.name}${c.phone ? ' ' + c.phone : ''}` }))} />
          <Input placeholder="备注" style={{ width: 240 }} value={remark} onChange={(e) => setRemark(e.target.value)} />
        </Space>
        <SkuPicker warehouseId={1} onAdd={addLines} placeholder="搜索商品，填客户要的数量" />
        <Table
          rowKey="sku_id" size="small" pagination={false} style={{ marginTop: 12 }}
          dataSource={lines} locale={{ emptyText: '暂无明细' }}
          columns={[
            { title: '货号', dataIndex: 'code' },
            { title: '品名', dataIndex: 'name', ellipsis: true },
            { title: '颜色/尺码', render: (_, r) => `${r.color || '-'}/${r.size || '-'}` },
            { title: '欠货数量', width: 110, render: (_, l, i) => <InputNumber min={1} size="small" value={l.qty} onChange={(v) => { const n = [...lines]; n[i].qty = v || 1; setLines(n); }} /> },
            { title: '约定单价', width: 120, render: (_, l, i) => <InputNumber min={0} size="small" prefix="¥" value={l.price} onChange={(v) => { const n = [...lines]; n[i].price = v || 0; setLines(n); }} /> },
            { title: '', width: 40, render: (_, l, i) => <Button danger type="text" size="small" icon={<DeleteOutlined />} onClick={() => setLines(lines.filter((_, j) => j !== i))} /> },
          ]}
        />
      </Modal>

      <Modal title={`交货核销（${selectedIds.length} 条，金额 ${fmtMoney(selectedAmount)}，自动生成销货单）`}
        open={!!deliver} onOk={doDeliver} onCancel={() => setDeliver(null)} okText="确认交货">
        <Space direction="vertical" style={{ width: '100%' }}>
          <Select placeholder="出货仓库" style={{ width: '100%' }} value={deliver?.warehouse_id}
            onChange={(v) => setDeliver({ ...deliver, warehouse_id: v })}
            options={warehouses.filter((w) => w.status).map((w) => ({ value: w.id, label: w.name }))} />
          <Space>
            实收金额: <InputNumber min={0} prefix="¥" style={{ width: 140 }} value={deliver?.paid_amount}
              onChange={(v) => setDeliver({ ...deliver, paid_amount: v || 0 })} />
            <Select placeholder="结算账户" style={{ width: 140 }} value={deliver?.account_id} allowClear
              onChange={(v) => setDeliver({ ...deliver, account_id: v })}
              options={accounts.filter((a) => a.status).map((a) => ({ value: a.id, label: a.name }))} />
          </Space>
          <span style={{ color: '#999' }}>未收部分自动挂账到客户欠款</span>
        </Space>
      </Modal>
    </div>
  );
}
