import React, { useState } from 'react';
import { Table, Button, Space, Modal, Select, Input, InputNumber, message, Drawer } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import http from '../api/http';
import { useTable, useOptions } from '../components/hooks';
import SkuPicker from '../components/SkuPicker.jsx';

export default function Transfers() {
  const { data, loading, pagination, load } = useTable('/inventory/transfers');
  const [warehouses] = useOptions('/base/warehouses');
  const [open, setOpen] = useState(false);
  const [fromId, setFromId] = useState();
  const [toId, setToId] = useState();
  const [remark, setRemark] = useState('');
  const [lines, setLines] = useState([]);
  const [detail, setDetail] = useState(null);

  const whOpts = warehouses.filter((w) => w.status).map((w) => ({ value: w.id, label: w.name }));

  const addLines = (picked) => {
    const next = [...lines];
    for (const { sku, qty } of picked) {
      const exist = next.find((l) => l.sku_id === sku.sku_id);
      if (exist) exist.qty += qty;
      else next.push({ sku_id: sku.sku_id, code: sku.code, name: sku.name, color: sku.color, size: sku.size, stock: sku.stock, qty });
    }
    setLines(next);
  };

  const submit = async () => {
    if (!fromId || !toId) return message.warning('请选择调出/调入仓库');
    if (!lines.length) return message.warning('请添加调拨明细');
    await http.post('/inventory/transfers', {
      from_warehouse_id: fromId, to_warehouse_id: toId, remark,
      items: lines.map((l) => ({ sku_id: l.sku_id, qty: l.qty })),
    });
    message.success('调拨完成');
    setOpen(false); setLines([]); setRemark('');
    load();
  };

  return (
    <div>
      <Space style={{ marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>库存调拨</h2>
        <Button type="primary" onClick={() => setOpen(true)}>+ 新建调拨单</Button>
      </Space>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        columns={[
          { title: '单号', dataIndex: 'transfer_no', render: (v, r) => <a onClick={async () => setDetail(await http.get(`/inventory/transfers/${r.id}`))}>{v}</a> },
          { title: '调出仓库', dataIndex: 'from_name' },
          { title: '调入仓库', dataIndex: 'to_name' },
          { title: '数量', dataIndex: 'total_qty', align: 'right' },
          { title: '经手人', dataIndex: 'user_name' },
          { title: '备注', dataIndex: 'remark', ellipsis: true },
          { title: '时间', dataIndex: 'created_at', width: 160 },
        ]}
      />
      <Modal title="新建调拨单" open={open} onOk={submit} onCancel={() => setOpen(false)} width={800} okText="提交调拨">
        <Space style={{ marginBottom: 12 }} wrap>
          <Select placeholder="调出仓库" style={{ width: 150 }} value={fromId} onChange={setFromId} options={whOpts} />
          →
          <Select placeholder="调入仓库" style={{ width: 150 }} value={toId} onChange={setToId} options={whOpts.filter((o) => o.value !== fromId)} />
          <Input placeholder="备注" style={{ width: 220 }} value={remark} onChange={(e) => setRemark(e.target.value)} />
        </Space>
        <SkuPicker warehouseId={fromId} onAdd={addLines} placeholder="搜索调出仓的商品" />
        <Table
          rowKey="sku_id" size="small" pagination={false} style={{ marginTop: 12 }}
          dataSource={lines} locale={{ emptyText: '暂无明细' }}
          columns={[
            { title: '货号', dataIndex: 'code' },
            { title: '品名', dataIndex: 'name', ellipsis: true },
            { title: '颜色/尺码', render: (_, r) => `${r.color || '-'}/${r.size || '-'}` },
            { title: '调出仓库存', dataIndex: 'stock', align: 'right' },
            { title: '调拨数量', width: 110, render: (_, l, i) => <InputNumber min={1} size="small" value={l.qty} onChange={(v) => { const n = [...lines]; n[i].qty = v || 1; setLines(n); }} /> },
            { title: '', width: 40, render: (_, l, i) => <Button danger type="text" size="small" icon={<DeleteOutlined />} onClick={() => setLines(lines.filter((_, j) => j !== i))} /> },
          ]}
        />
      </Modal>
      <Drawer title={detail?.transfer_no} open={!!detail} onClose={() => setDetail(null)} width={560}>
        {detail && (
          <Table size="small" rowKey="id" pagination={false} dataSource={detail.items}
            columns={[
              { title: '货号', dataIndex: 'code' },
              { title: '品名', dataIndex: 'name', ellipsis: true },
              { title: '颜色/尺码', render: (_, r) => `${r.color || '-'}/${r.size || '-'}` },
              { title: '数量', dataIndex: 'qty', align: 'right' },
            ]} />
        )}
      </Drawer>
    </div>
  );
}
