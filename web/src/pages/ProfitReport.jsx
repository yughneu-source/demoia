import React, { useCallback, useEffect, useState } from 'react';
import { Space, DatePicker, Button, Card, Descriptions, Statistic, Row, Col } from 'antd';
import dayjs from 'dayjs';
import http from '../api/http';
import { fmtMoney } from '../components/hooks';

export default function ProfitReport() {
  const [dates, setDates] = useState([dayjs().startOf('month'), dayjs()]);
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    setData(await http.get('/reports/profit', {
      params: { start: dates[0].format('YYYY-MM-DD'), end: dates[1].format('YYYY-MM-DD') },
    }));
  }, [dates]);
  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>利润报表</h2>
        <DatePicker.RangePicker value={dates} onChange={(v) => v && setDates(v)} allowClear={false}
          presets={[
            { label: '本月', value: [dayjs().startOf('month'), dayjs()] },
            { label: '上月', value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
            { label: '近30天', value: [dayjs().subtract(29, 'day'), dayjs()] },
          ]} />
        <Button type="primary" onClick={load}>查询</Button>
      </Space>
      {data && (
        <>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={8}><Card><Statistic title="净销售额(销售-退货)" value={data.netSales} precision={2} prefix="¥" /></Card></Col>
            <Col span={8}><Card><Statistic title="销售毛利" value={data.grossProfit} precision={2} prefix="¥" valueStyle={{ color: data.grossProfit >= 0 ? '#3f8600' : '#cf1322' }} /></Card></Col>
            <Col span={8}><Card><Statistic title="净利润(毛利-开支)" value={data.netProfit} precision={2} prefix="¥" valueStyle={{ color: data.netProfit >= 0 ? '#3f8600' : '#cf1322' }} /></Card></Col>
          </Row>
          <Card size="small" title="利润构成明细">
            <Descriptions column={1} bordered size="small" style={{ maxWidth: 560 }}>
              <Descriptions.Item label="销售收入">{fmtMoney(data.saleAmount)}</Descriptions.Item>
              <Descriptions.Item label="减: 销售退货">{fmtMoney(data.returnAmount)}</Descriptions.Item>
              <Descriptions.Item label="= 净销售额"><b>{fmtMoney(data.netSales)}</b></Descriptions.Item>
              <Descriptions.Item label="减: 销售成本(加权平均)">{fmtMoney(data.cost)}</Descriptions.Item>
              <Descriptions.Item label="= 销售毛利"><b style={{ color: '#3f8600' }}>{fmtMoney(data.grossProfit)}</b></Descriptions.Item>
              <Descriptions.Item label="减: 经营开支">{fmtMoney(data.expense)}</Descriptions.Item>
              <Descriptions.Item label="= 净利润"><b style={{ color: data.netProfit >= 0 ? '#3f8600' : '#cf1322', fontSize: 16 }}>{fmtMoney(data.netProfit)}</b></Descriptions.Item>
            </Descriptions>
          </Card>
        </>
      )}
    </div>
  );
}
