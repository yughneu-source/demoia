import React, { useCallback, useEffect, useState } from 'react';
import { Space, DatePicker, Button, Row, Col, Card, Table, Tag } from 'antd';
import dayjs from 'dayjs';
import http from '../api/http';
import { fmtMoney } from '../components/hooks';

export default function Movers() {
  const [dates, setDates] = useState([dayjs().subtract(29, 'day'), dayjs()]);
  const [data, setData] = useState({ hot: [], slow: [] });

  const load = useCallback(async () => {
    setData(await http.get('/reports/movers', {
      params: { start: dates[0].format('YYYY-MM-DD'), end: dates[1].format('YYYY-MM-DD') },
    }));
  }, [dates]);
  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>滞销 / 热销分析</h2>
        <DatePicker.RangePicker value={dates} onChange={(v) => v && setDates(v)} allowClear={false} />
        <Button type="primary" onClick={load}>查询</Button>
      </Space>
      <Row gutter={16}>
        <Col span={12}>
          <Card title="🔥 热销榜 TOP20（按销量）" size="small">
            <Table size="small" rowKey="id" pagination={false} dataSource={data.hot}
              columns={[
                { title: '#', width: 50, render: (_, __, i) => <Tag color={i < 3 ? 'red' : 'default'}>{i + 1}</Tag> },
                { title: '货号', dataIndex: 'code' },
                { title: '品名', dataIndex: 'name', ellipsis: true },
                { title: '销量', dataIndex: 'qty', align: 'right' },
                { title: '销售额', dataIndex: 'amount', align: 'right', render: fmtMoney },
              ]} />
          </Card>
        </Col>
        <Col span={12}>
          <Card title="🧊 滞销商品（期间零销量且有库存）" size="small">
            <Table size="small" rowKey="id" pagination={false} dataSource={data.slow}
              columns={[
                { title: '货号', dataIndex: 'code' },
                { title: '品名', dataIndex: 'name', ellipsis: true },
                { title: '积压库存', dataIndex: 'stock_qty', align: 'right', render: (v) => <b style={{ color: '#cf1322' }}>{v}</b> },
              ]} />
          </Card>
        </Col>
      </Row>
    </div>
  );
}
