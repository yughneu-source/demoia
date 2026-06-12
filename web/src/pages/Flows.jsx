import React, { useState } from 'react';
import { Table, Input, Select, Button, Space, DatePicker, Tag } from 'antd';
import { useTable, useOptions, BIZ_TYPES } from '../components/hooks';

const TYPE_COLOR = {
  sale: 'red', sale_return: 'orange', purchase: 'green', purchase_return: 'lime',
  transfer_in: 'blue', transfer_out: 'geekblue', stocktake: 'purple', void: 'default',
};

export default function Flows() {
  const { data, loading, pagination, search } = useTable('/inventory/flows');
  const [warehouses] = useOptions('/base/warehouses');
  const [keyword, setKeyword] = useState('');
  const [warehouseId, setWarehouseId] = useState();
  const [bizType, setBizType] = useState();
  const [dates, setDates] = useState(null);

  const doSearch = () => search({
    keyword, warehouse_id: warehouseId, biz_type: bizType,
    start: dates?.[0]?.format('YYYY-MM-DD'), end: dates?.[1]?.format('YYYY-MM-DD'),
  });

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <h2 style={{ margin: 0 }}>出入库流水</h2>
        <Input placeholder="货号/品名/单号" value={keyword} onChange={(e) => setKeyword(e.target.value)} onPressEnter={doSearch} allowClear style={{ width: 180 }} />
        <Select placeholder="全部仓库" allowClear style={{ width: 130 }} value={warehouseId} onChange={setWarehouseId}
          options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
        <Select placeholder="业务类型" allowClear style={{ width: 130 }} value={bizType} onChange={setBizType}
          options={Object.entries(BIZ_TYPES).map(([v, l]) => ({ value: v, label: l }))} />
        <DatePicker.RangePicker value={dates} onChange={setDates} />
        <Button type="primary" onClick={doSearch}>查询</Button>
      </Space>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        columns={[
          { title: '时间', dataIndex: 'created_at', width: 160 },
          { title: '业务类型', dataIndex: 'biz_type', render: (v) => <Tag color={TYPE_COLOR[v]}>{BIZ_TYPES[v] || v}</Tag> },
          { title: '单号', dataIndex: 'biz_no' },
          { title: '货号', dataIndex: 'code' },
          { title: '品名', dataIndex: 'name', ellipsis: true },
          { title: '颜色/尺码', render: (_, r) => `${r.color || '-'}/${r.size || '-'}` },
          { title: '仓库', dataIndex: 'warehouse_name' },
          { title: '变动', dataIndex: 'change', align: 'right', render: (v) => <b style={{ color: v > 0 ? '#3f8600' : '#cf1322' }}>{v > 0 ? `+${v}` : v}</b> },
          { title: '结余', dataIndex: 'balance', align: 'right' },
        ]}
      />
    </div>
  );
}
