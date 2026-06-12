import React, { useState } from 'react';
import { Table, Input, Select, Button, Space, Checkbox } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import http from '../api/http';
import { useTable, useOptions, fmtMoney, downloadCsv } from '../components/hooks';

export default function Stocks() {
  const [sp] = useSearchParams();
  const { data, loading, pagination, search, params } = useTable('/inventory/stocks', { only_warning: sp.get('only_warning') || undefined });
  const [warehouses] = useOptions('/base/warehouses');
  const [keyword, setKeyword] = useState('');
  const [warehouseId, setWarehouseId] = useState();
  const [onlyWarning, setOnlyWarning] = useState(sp.get('only_warning') === '1');
  const [skuRows, setSkuRows] = useState({});
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const doSearch = () => search({ keyword, warehouse_id: warehouseId, only_warning: onlyWarning ? '1' : undefined });

  const expandedRowRender = (record) => (
    <Table
      size="small" rowKey="sku_id" pagination={false}
      dataSource={skuRows[record.id] || []}
      columns={[
        { title: '颜色', dataIndex: 'color', render: (v) => v || '-' },
        { title: '尺码', dataIndex: 'size', render: (v) => v || '-' },
        { title: '条码', dataIndex: 'barcode' },
        { title: '库存', dataIndex: 'qty', align: 'right' },
      ]}
    />
  );

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <h2 style={{ margin: 0 }}>库存查询</h2>
        <Input placeholder="货号/品名" value={keyword} onChange={(e) => setKeyword(e.target.value)} onPressEnter={doSearch} allowClear style={{ width: 180 }} />
        <Select placeholder="全部仓库" allowClear style={{ width: 140 }} value={warehouseId} onChange={setWarehouseId}
          options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
        <Checkbox checked={onlyWarning} onChange={(e) => setOnlyWarning(e.target.checked)}>仅看预警</Checkbox>
        <Button type="primary" onClick={doSearch}>查询</Button>
        <Button icon={<DownloadOutlined />} onClick={() => downloadCsv('/export/stocks', { _filename: '库存明细' })}>导出</Button>
        {data.summary && user.role !== 'clerk' && (
          <span style={{ color: '#999' }}>合计: <b>{data.summary.qty}</b> 件 / 成本 <b style={{ color: '#cf1322' }}>{fmtMoney(data.summary.cost)}</b></span>
        )}
      </Space>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        expandable={{
          expandedRowRender,
          onExpand: async (expanded, record) => {
            if (expanded && !skuRows[record.id]) {
              const rows = await http.get(`/inventory/stocks/${record.id}/skus`, { params: { warehouse_id: params.warehouse_id || '' } });
              setSkuRows((m) => ({ ...m, [record.id]: rows }));
            }
          },
        }}
        columns={[
          { title: '货号', dataIndex: 'code' },
          { title: '品名', dataIndex: 'name', ellipsis: true },
          { title: '分类', dataIndex: 'category_name', render: (v) => v || '-' },
          {
            title: '库存数量', dataIndex: 'stock_qty', align: 'right',
            render: (v, r) => {
              const low = r.min_stock > 0 && v < r.min_stock;
              const high = r.max_stock > 0 && v > r.max_stock;
              return <span style={{ color: low || high ? '#cf1322' : undefined }}>{v}{low && ' ⚠低'}{high && ' ⚠超'}</span>;
            },
          },
          { title: '下限/上限', render: (_, r) => `${r.min_stock || '-'} / ${r.max_stock || '-'}` },
          ...(user.role !== 'clerk' ? [
            { title: '成本单价', dataIndex: 'cost_price', align: 'right', render: fmtMoney },
            { title: '库存成本', dataIndex: 'stock_cost', align: 'right', render: fmtMoney },
          ] : []),
        ]}
      />
    </div>
  );
}
