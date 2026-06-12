import React, { useCallback, useEffect, useState } from 'react';
import { Table, Space, DatePicker, Radio, Button } from 'antd';
import dayjs from 'dayjs';
import http from '../api/http';
import { fmtMoney } from '../components/hooks';

const DIMS = [
  { value: 'day', label: '按日期' },
  { value: 'product', label: '按商品' },
  { value: 'customer', label: '按客户' },
  { value: 'user', label: '按员工' },
];

export default function SalesReport() {
  const [dim, setDim] = useState('day');
  const [dates, setDates] = useState([dayjs().subtract(29, 'day'), dayjs()]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await http.get('/reports/sales', {
        params: { dim, start: dates[0].format('YYYY-MM-DD'), end: dates[1].format('YYYY-MM-DD') },
      }));
    } finally {
      setLoading(false);
    }
  }, [dim, dates]);
  useEffect(() => { load(); }, [load]);

  const sum = (k) => rows.reduce((a, r) => a + (r[k] || 0), 0);

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <h2 style={{ margin: 0 }}>销售统计</h2>
        <Radio.Group options={DIMS} optionType="button" value={dim} onChange={(e) => setDim(e.target.value)} />
        <DatePicker.RangePicker value={dates} onChange={(v) => v && setDates(v)} allowClear={false} />
        <Button type="primary" onClick={load}>查询</Button>
      </Space>
      <Table
        rowKey="label" size="small" loading={loading} dataSource={rows} pagination={{ pageSize: 50 }}
        summary={() => (
          <Table.Summary.Row style={{ background: '#fafafa' }}>
            <Table.Summary.Cell index={0}><b>合计</b></Table.Summary.Cell>
            {dim !== 'product' && <Table.Summary.Cell index={1} align="right"><b>{sum('cnt')}</b></Table.Summary.Cell>}
            <Table.Summary.Cell index={2} align="right"><b>{sum('qty')}</b></Table.Summary.Cell>
            <Table.Summary.Cell index={3} align="right"><b>{fmtMoney(sum('amount'))}</b></Table.Summary.Cell>
            <Table.Summary.Cell index={4} align="right"><b style={{ color: '#3f8600' }}>{fmtMoney(sum('profit'))}</b></Table.Summary.Cell>
          </Table.Summary.Row>
        )}
        columns={[
          { title: DIMS.find((d) => d.value === dim).label.slice(1), dataIndex: 'label' },
          ...(dim !== 'product' ? [{ title: '单数', dataIndex: 'cnt', align: 'right' }] : []),
          { title: '数量', dataIndex: 'qty', align: 'right' },
          { title: '销售额', dataIndex: 'amount', align: 'right', render: fmtMoney },
          { title: '毛利', dataIndex: 'profit', align: 'right', render: (v) => <span style={{ color: v >= 0 ? '#3f8600' : '#cf1322' }}>{fmtMoney(v)}</span> },
        ]}
      />
    </div>
  );
}
