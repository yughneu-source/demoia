import React, { useState } from 'react';
import { Table, Button, Space, Modal, Select, Input, InputNumber, message, Drawer, Tag } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import http from '../api/http';
import { useTable, useOptions } from '../components/hooks';
import SkuPicker from '../components/SkuPicker.jsx';

export default function Stocktakes() {
  const { data, loading, pagination, load } = useTable('/inventory/stocktakes');
  const [warehouses] = useOptions('/base/warehouses');
  const [open, setOpen] = useState(false);
  const [warehouseId, setWarehouseId] = useState();
  const [remark, setRemark] = useState('');
  const [lines, setLines] = useState([]);
  const [detail, setDetail] = useState(null);

  // 选货时带出账面库存, 实盘数默认为账面数
  const addLines = (picked) => {
    const next = [...lines];
    for (const { sku, qty } of picked) {
      if (next.find((l) => l.sku_id === sku.sku_id)) continue;
      next.push({ sku_id: sku.sku_id, code: sku.code, name: sku.name, color: sku.color, size: sku.size, book_qty: sku.stock, actual_qty: qty });
    }
    setLines(next);
  };

  const submit = async () => {
    if (!warehouseId) return message.warning('请选择盘点仓库');
    if (!lines.length) return message.warning('请添加盘点明细');
    await http.post('/inventory/stocktakes', {
      warehouse_id: warehouseId, remark,
      items: lines.map((l) => ({ sku_id: l.sku_id, actual_qty: l.actual_qty })),
    });
    message.success('盘点完成，库存已按实盘数调整');
    setOpen(false); setLines([]); setRemark('');
    load();
  };

  return (
    <div>
      <Space style={{ marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>库存盘点</h2>
        <Button type="primary" onClick={() => setOpen(true)}>+ 新建盘点单</Button>
        <span style={{ color: '#999' }}>提示: 期初建账可用盘点单直接录入实际库存</span>
      </Space>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        columns={[
          { title: '单号', dataIndex: 'stocktake_no', render: (v, r) => <a onClick={async () => setDetail(await http.get(`/inventory/stocktakes/${r.id}`))}>{v}</a> },
          { title: '仓库', dataIndex: 'warehouse_name' },
          { title: '盘点款数', dataIndex: 'item_count', align: 'right' },
          { title: '盈亏数量', dataIndex: 'total_diff', align: 'right', render: (v) => <b style={{ color: v > 0 ? '#3f8600' : v < 0 ? '#cf1322' : undefined }}>{v > 0 ? `+${v}` : v}</b> },
          { title: '经手人', dataIndex: 'user_name' },
          { title: '备注', dataIndex: 'remark', ellipsis: true },
          { title: '时间', dataIndex: 'created_at', width: 160 },
        ]}
      />
      <Modal title="新建盘点单（输入数量=实盘数，提交后库存自动调整为实盘数）" open={open} onOk={submit} onCancel={() => setOpen(false)} width={820} okText="提交盘点">
        <Space style={{ marginBottom: 12 }} wrap>
          <Select placeholder="盘点仓库" style={{ width: 150 }} value={warehouseId}
            onChange={(v) => { setWarehouseId(v); setLines([]); }}
            options={warehouses.filter((w) => w.status).map((w) => ({ value: w.id, label: w.name }))} />
          <Input placeholder="备注" style={{ width: 240 }} value={remark} onChange={(e) => setRemark(e.target.value)} />
        </Space>
        <SkuPicker warehouseId={warehouseId} onAdd={addLines} placeholder="搜索商品，矩阵中填实盘数量" />
        <Table
          rowKey="sku_id" size="small" pagination={false} style={{ marginTop: 12 }}
          dataSource={lines} locale={{ emptyText: '暂无明细' }}
          columns={[
            { title: '货号', dataIndex: 'code' },
            { title: '品名', dataIndex: 'name', ellipsis: true },
            { title: '颜色/尺码', render: (_, r) => `${r.color || '-'}/${r.size || '-'}` },
            { title: '账面数', dataIndex: 'book_qty', align: 'right' },
            { title: '实盘数', width: 110, render: (_, l, i) => <InputNumber min={0} size="small" value={l.actual_qty} onChange={(v) => { const n = [...lines]; n[i].actual_qty = v ?? 0; setLines(n); }} /> },
            { title: '盈亏', align: 'right', render: (_, l) => { const d = l.actual_qty - l.book_qty; return <b style={{ color: d > 0 ? '#3f8600' : d < 0 ? '#cf1322' : undefined }}>{d > 0 ? `+${d}` : d}</b>; } },
            { title: '', width: 40, render: (_, l, i) => <Button danger type="text" size="small" icon={<DeleteOutlined />} onClick={() => setLines(lines.filter((_, j) => j !== i))} /> },
          ]}
        />
      </Modal>
      <Drawer title={detail?.stocktake_no} open={!!detail} onClose={() => setDetail(null)} width={600}>
        {detail && (
          <Table size="small" rowKey="id" pagination={false} dataSource={detail.items}
            columns={[
              { title: '货号', dataIndex: 'code' },
              { title: '品名', dataIndex: 'name', ellipsis: true },
              { title: '颜色/尺码', render: (_, r) => `${r.color || '-'}/${r.size || '-'}` },
              { title: '账面', dataIndex: 'book_qty', align: 'right' },
              { title: '实盘', dataIndex: 'actual_qty', align: 'right' },
              { title: '盈亏', dataIndex: 'diff_qty', align: 'right', render: (v) => <Tag color={v > 0 ? 'green' : v < 0 ? 'red' : 'default'}>{v > 0 ? `+${v}` : v}</Tag> },
            ]} />
        )}
      </Drawer>
    </div>
  );
}
