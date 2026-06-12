import React, { useState } from 'react';
import { Table, Input, DatePicker, Button, Space, Tag, Modal, Popconfirm, message } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import http from '../api/http';
import { useTable, fmtMoney, downloadCsv } from '../components/hooks';
import { OrderTicket } from './OrderForm.jsx';

const META = {
  sale: { title: '销货单据', partner: '客户', newPath: '/sale/new' },
  sale_return: { title: '销售退货单据', partner: '客户', newPath: '/sale/return' },
  purchase: { title: '进货单据', partner: '供应商', newPath: '/purchase/new' },
  purchase_return: { title: '采购退货单据', partner: '供应商', newPath: '/purchase/return' },
};

export default function OrderList({ type }) {
  const meta = META[type];
  const navigate = useNavigate();
  const { data, loading, pagination, search, load } = useTable(`/orders/${type}`);
  const [keyword, setKeyword] = useState('');
  const [dates, setDates] = useState(null);
  const [viewId, setViewId] = useState(null);

  const doSearch = () => search({
    keyword,
    start: dates?.[0]?.format('YYYY-MM-DD'),
    end: dates?.[1]?.format('YYYY-MM-DD'),
  });

  const voidOrder = async (id) => {
    await http.post(`/orders/void/${id}`);
    message.success('已作废并冲销库存/资金');
    load();
  };

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <h2 style={{ margin: 0 }}>{meta.title}</h2>
        <Input placeholder={`单号/${meta.partner}`} value={keyword} onChange={(e) => setKeyword(e.target.value)} onPressEnter={doSearch} allowClear style={{ width: 200 }} />
        <DatePicker.RangePicker value={dates} onChange={setDates} />
        <Button type="primary" onClick={doSearch}>查询</Button>
        <Button onClick={() => navigate(meta.newPath)}>+ 新开单</Button>
        <Button icon={<DownloadOutlined />} onClick={() => downloadCsv('/export/orders', {
          type, start: dates?.[0]?.format('YYYY-MM-DD'), end: dates?.[1]?.format('YYYY-MM-DD'), _filename: meta.title,
        })}>导出</Button>
        {data.sums && <span style={{ color: '#999' }}>有效单据合计: <b style={{ color: '#cf1322' }}>{fmtMoney(data.sums.amount)}</b> / {data.sums.qty} 件</span>}
      </Space>
      <Table
        rowKey="id" size="small" loading={loading} dataSource={data.rows} pagination={pagination}
        columns={[
          { title: '单号', dataIndex: 'order_no', render: (v, r) => <a onClick={() => setViewId(r.id)}>{v}</a> },
          { title: meta.partner, dataIndex: 'partner_name', render: (v) => v || '散客' },
          { title: '仓库', dataIndex: 'warehouse_name' },
          { title: '数量', dataIndex: 'total_qty', align: 'right' },
          { title: '金额', dataIndex: 'final_amount', align: 'right', render: fmtMoney },
          { title: '实收/付', dataIndex: 'paid_amount', align: 'right', render: fmtMoney },
          { title: '欠款', dataIndex: 'debt_amount', align: 'right', render: (v) => <span style={{ color: v ? '#fa8c16' : undefined }}>{fmtMoney(v)}</span> },
          { title: '经手人', dataIndex: 'user_name' },
          { title: '时间', dataIndex: 'created_at', width: 160 },
          { title: '状态', dataIndex: 'status', render: (v) => (v ? <Tag color="green">有效</Tag> : <Tag color="red">已作废</Tag>) },
          {
            title: '操作', width: 130,
            render: (_, r) => (
              <Space>
                <a onClick={() => setViewId(r.id)}>详情</a>
                {r.status === 1 && (
                  <Popconfirm title="作废将反向冲销库存与资金，确定？" onConfirm={() => voidOrder(r.id)}>
                    <a style={{ color: '#cf1322' }}>作废</a>
                  </Popconfirm>
                )}
              </Space>
            ),
          },
        ]}
      />
      <Modal open={!!viewId} footer={null} onCancel={() => setViewId(null)} width={640} destroyOnClose>
        {viewId && <OrderTicket orderId={viewId} />}
      </Modal>
    </div>
  );
}
