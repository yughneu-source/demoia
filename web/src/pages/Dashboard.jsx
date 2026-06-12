import React, { useEffect, useState } from 'react';
import { Row, Col, Card, Statistic, Table, Tag, Tooltip, Empty } from 'antd';
import { Link } from 'react-router-dom';
import http from '../api/http';
import { fmtMoney } from '../components/hooks';

function TrendChart({ data }) {
  if (!data?.length) return <Empty description="近30天暂无销售数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  const max = Math.max(...data.map((d) => d.amount), 1);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 160, padding: '0 4px' }}>
      {data.map((d) => (
        <Tooltip key={d.day} title={`${d.day} 销售 ${fmtMoney(d.amount)} / 毛利 ${fmtMoney(d.profit)}`}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%', cursor: 'pointer' }}>
            <div style={{ background: '#1677ff', borderRadius: '3px 3px 0 0', height: `${Math.max((d.amount / max) * 100, 2)}%`, minWidth: 6 }} />
          </div>
        </Tooltip>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  useEffect(() => { http.get('/reports/dashboard').then(setData); }, []);
  if (!data) return null;
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const canSeeMoney = user.role !== 'clerk';

  return (
    <div>
      <Row gutter={[16, 16]}>
        <Col span={6}><Card><Statistic title="今日销售额" value={data.todaySale.amount} precision={2} prefix="¥" /><div style={{ color: '#999', fontSize: 12 }}>共 {data.todaySale.count} 单 / {data.todaySale.qty} 件</div></Card></Col>
        <Col span={6}><Card><Statistic title="今日毛利" value={data.todaySale.profit} precision={2} prefix="¥" valueStyle={{ color: data.todaySale.profit >= 0 ? '#3f8600' : '#cf1322' }} /><div style={{ color: '#999', fontSize: 12 }}>退货 {data.todayReturn.count} 单 {fmtMoney(data.todayReturn.amount)}</div></Card></Col>
        <Col span={6}><Card><Statistic title="今日进货" value={data.todayPurchase.amount} precision={2} prefix="¥" /><div style={{ color: '#999', fontSize: 12 }}>共 {data.todayPurchase.count} 单</div></Card></Col>
        <Col span={6}><Card><Statistic title="库存总量" value={data.stockQty} suffix="件" />{canSeeMoney && <div style={{ color: '#999', fontSize: 12 }}>成本 {fmtMoney(data.stockCost)}</div>}</Card></Col>
      </Row>
      {canSeeMoney && (
        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col span={8}><Card size="small"><Statistic title={<Link to="/customers?has_debt=1">应收欠款(客户欠我) →</Link>} value={data.receivable} precision={2} prefix="¥" valueStyle={{ color: '#fa8c16', fontSize: 20 }} /></Card></Col>
          <Col span={8}><Card size="small"><Statistic title={<Link to="/suppliers?has_debt=1">应付欠款(我欠供应商) →</Link>} value={data.payable} precision={2} prefix="¥" valueStyle={{ color: '#cf1322', fontSize: 20 }} /></Card></Col>
          <Col span={8}><Card size="small"><Statistic title={<Link to="/stocks?only_warning=1">库存预警商品 →</Link>} value={data.warningCount} suffix="款" valueStyle={{ color: data.warningCount ? '#cf1322' : '#3f8600', fontSize: 20 }} /></Card></Col>
        </Row>
      )}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={14}>
          <Card title="近30天销售走势" size="small"><TrendChart data={data.trend} /></Card>
        </Col>
        <Col span={10}>
          <Card title="今日热销 TOP5" size="small">
            <Table
              size="small" rowKey="code" pagination={false}
              dataSource={data.topProducts}
              locale={{ emptyText: '今日暂无销售' }}
              columns={[
                { title: '货号', dataIndex: 'code', render: (v, _, i) => <><Tag color={i < 3 ? 'red' : 'default'}>{i + 1}</Tag>{v}</> },
                { title: '品名', dataIndex: 'name', ellipsis: true },
                { title: '数量', dataIndex: 'qty', align: 'right' },
                { title: '金额', dataIndex: 'amount', align: 'right', render: fmtMoney },
              ]}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}
