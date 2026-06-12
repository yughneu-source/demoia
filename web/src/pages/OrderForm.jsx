import React, { useMemo, useRef, useState } from 'react';
import {
  Card, Select, Input, InputNumber, Button, Table, Modal, message, Row, Col, Space, Tag, Descriptions, AutoComplete, Dropdown, Badge,
} from 'antd';
import { SearchOutlined, DeleteOutlined, PrinterOutlined, PauseCircleOutlined } from '@ant-design/icons';
import http from '../api/http';
import { useOptions, fmtMoney, PRICE_FIELD } from '../components/hooks';

const META = {
  sale: { title: '销售开单', partner: '客户', partnerUrl: '/partners/customers', payLabel: '实收金额', amountLabel: '应收金额', debtLabel: '本单欠款' },
  sale_return: { title: '销售退货', partner: '客户', partnerUrl: '/partners/customers', payLabel: '实退金额', amountLabel: '应退金额', debtLabel: '冲减欠款' },
  purchase: { title: '采购进货', partner: '供应商', partnerUrl: '/partners/suppliers', payLabel: '实付金额', amountLabel: '应付金额', debtLabel: '本单欠款' },
  purchase_return: { title: '采购退货', partner: '供应商', partnerUrl: '/partners/suppliers', payLabel: '实退金额', amountLabel: '应退金额', debtLabel: '冲减应付' },
};

// SKU矩阵选货弹窗: 颜色×尺码 输入数量
function SkuMatrix({ product, open, onCancel, onOk }) {
  const [qtys, setQtys] = useState({});
  const colors = useMemo(() => [...new Set((product?.skus || []).map((s) => s.color))], [product]);
  const sizes = useMemo(() => [...new Set((product?.skus || []).map((s) => s.size))], [product]);
  const skuMap = useMemo(() => {
    const m = {};
    for (const s of product?.skus || []) m[`${s.color}|${s.size}`] = s;
    return m;
  }, [product]);

  if (!product) return null;
  const handleOk = () => {
    const lines = Object.entries(qtys)
      .filter(([, q]) => q > 0)
      .map(([key, qty]) => ({ sku: skuMap[key], qty }));
    if (!lines.length) return message.warning('请输入数量');
    onOk(lines);
    setQtys({});
  };

  return (
    <Modal title={`选货 - ${product.code} ${product.name}（格内为数量，灰字为库存）`} open={open} onOk={handleOk}
      onCancel={() => { setQtys({}); onCancel(); }} width={Math.min(280 + sizes.length * 110, 1000)}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th style={cellTh}>颜色 \ 尺码</th>
            {sizes.map((s) => <th key={s} style={cellTh}>{s || '-'}</th>)}
          </tr>
        </thead>
        <tbody>
          {colors.map((c) => (
            <tr key={c}>
              <td style={cellTd}><b>{c || '-'}</b></td>
              {sizes.map((s) => {
                const sku = skuMap[`${c}|${s}`];
                const key = `${c}|${s}`;
                return (
                  <td key={s} style={cellTd}>
                    {sku ? (
                      <div>
                        <InputNumber min={0} size="small" style={{ width: 70 }} value={qtys[key]}
                          onChange={(v) => setQtys({ ...qtys, [key]: v })} />
                        <div style={{ color: '#999', fontSize: 11 }}>库存 {sku.stock}</div>
                      </div>
                    ) : <span style={{ color: '#ddd' }}>—</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
const cellTh = { border: '1px solid #f0f0f0', padding: 8, background: '#fafafa' };
const cellTd = { border: '1px solid #f0f0f0', padding: 8, textAlign: 'center' };

export default function OrderForm({ type }) {
  const meta = META[type];
  const isSale = type.startsWith('sale');
  const [partners] = useOptions(`${meta.partnerUrl}?pageSize=500`);
  const [warehouses] = useOptions('/base/warehouses');
  const [accounts] = useOptions('/base/accounts');
  const [partnerId, setPartnerId] = useState();
  const [warehouseId, setWarehouseId] = useState();
  const [accountId, setAccountId] = useState();
  const [lines, setLines] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState(null);
  const [remark, setRemark] = useState('');
  const [searchOpts, setSearchOpts] = useState([]);
  const [matrixProduct, setMatrixProduct] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [doneOrder, setDoneOrder] = useState(null);
  const searchRef = useRef('');

  // 挂单/取单: 暂存当前单据到本地, 接待下一位客户后可取回
  const draftsKey = `syt-drafts-${type}`;
  const [drafts, setDrafts] = useState(() => JSON.parse(localStorage.getItem(draftsKey) || '[]'));
  const saveDrafts = (next) => { setDrafts(next); localStorage.setItem(draftsKey, JSON.stringify(next)); };

  const holdOrder = () => {
    if (!lines.length) return message.warning('当前没有明细，无需挂单');
    const draft = {
      id: Date.now(),
      time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
      partnerId, warehouseId, accountId, lines, discount, paid, remark,
      summary: `${lines.length}款${lines.reduce((a, l) => a + l.qty, 0)}件`,
    };
    saveDrafts([draft, ...drafts].slice(0, 20));
    setLines([]); setDiscount(0); setPaid(null); setRemark(''); setPartnerId(undefined);
    message.success('已挂单，可从「取单」恢复');
  };

  const pickDraft = (draft) => {
    if (lines.length) return message.warning('请先提交或挂起当前单据');
    setPartnerId(draft.partnerId); setWarehouseId(draft.warehouseId); setAccountId(draft.accountId);
    setLines(draft.lines); setDiscount(draft.discount); setPaid(draft.paid); setRemark(draft.remark);
    saveDrafts(drafts.filter((d) => d.id !== draft.id));
  };

  const partnerRows = partners.rows || [];
  const partner = partnerRows.find((p) => p.id === partnerId);
  // 销售按客户等级取价, 采购按成本价
  const priceOf = (sku) => (isSale ? sku[PRICE_FIELD[partner?.level || 'retail']] : sku.cost_price);

  const doSearch = async (kw) => {
    searchRef.current = kw;
    if (!kw) return setSearchOpts([]);
    if (!warehouseId) return message.warning('请先选择仓库');
    const rows = await http.get('/products/sku/search', { params: { keyword: kw, warehouse_id: warehouseId } });
    if (searchRef.current !== kw) return;
    const byProduct = {};
    for (const r of rows) {
      byProduct[r.product_id] = byProduct[r.product_id] || { ...r, skus: [] };
      byProduct[r.product_id].skus.push(r);
    }
    setSearchOpts(Object.values(byProduct).map((p) => ({
      value: String(p.product_id),
      product: p,
      label: <span><b>{p.code}</b> {p.name} <Tag>{p.skus.length}个SKU</Tag><span style={{ color: '#999' }}>库存{p.skus.reduce((a, b) => a + b.stock, 0)}</span></span>,
    })));
  };

  const addLines = (picked) => {
    const next = [...lines];
    for (const { sku, qty } of picked) {
      const exist = next.find((l) => l.sku_id === sku.sku_id);
      if (exist) exist.qty += qty;
      else next.push({ sku_id: sku.sku_id, code: sku.code, name: sku.name, color: sku.color, size: sku.size, stock: sku.stock, qty, price: priceOf(sku) });
    }
    setLines(next);
    setMatrixProduct(null);
  };

  const totalQty = lines.reduce((a, l) => a + (l.qty || 0), 0);
  const totalAmount = lines.reduce((a, l) => a + (l.qty || 0) * (l.price || 0), 0);
  const finalAmount = Math.round((totalAmount - (discount || 0)) * 100) / 100;
  const paidVal = paid ?? finalAmount;
  const debt = Math.round((finalAmount - paidVal) * 100) / 100;

  const submit = async () => {
    if (!warehouseId) return message.warning('请选择仓库');
    if (!lines.length) return message.warning('请添加商品');
    if (debt !== 0 && !partnerId) return message.warning(`有欠款时必须选择${meta.partner}`);
    if (paidVal !== 0 && !accountId) return message.warning('请选择结算账户');
    setSubmitting(true);
    try {
      const res = await http.post(`/orders/${type}`, {
        partner_id: partnerId, warehouse_id: warehouseId, account_id: accountId,
        discount_amount: discount || 0, paid_amount: paidVal, remark,
        items: lines.map((l) => ({ sku_id: l.sku_id, qty: l.qty, price: l.price })),
      });
      message.success(`开单成功: ${res.order_no}`);
      setDoneOrder(res);
      setLines([]); setDiscount(0); setPaid(null); setRemark('');
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    { title: '货号', dataIndex: 'code', width: 100 },
    { title: '品名', dataIndex: 'name', ellipsis: true },
    { title: '颜色', dataIndex: 'color', width: 80 },
    { title: '尺码', dataIndex: 'size', width: 70 },
    { title: '库存', dataIndex: 'stock', width: 70, render: (v) => <span style={{ color: '#999' }}>{v}</span> },
    {
      title: '数量', width: 110,
      render: (_, l, i) => <InputNumber min={1} value={l.qty} size="small" onChange={(v) => {
        const next = [...lines]; next[i].qty = v || 1; setLines(next);
      }} />,
    },
    {
      title: '单价', width: 120,
      render: (_, l, i) => <InputNumber min={0} step={1} value={l.price} size="small" prefix="¥" onChange={(v) => {
        const next = [...lines]; next[i].price = v || 0; setLines(next);
      }} />,
    },
    { title: '金额', width: 110, align: 'right', render: (_, l) => fmtMoney((l.qty || 0) * (l.price || 0)) },
    { title: '', width: 40, render: (_, l, i) => <Button danger type="text" size="small" icon={<DeleteOutlined />} onClick={() => setLines(lines.filter((_, j) => j !== i))} /> },
  ];

  return (
    <div>
      <Space style={{ marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>{meta.title}</h2>
        <Button icon={<PauseCircleOutlined />} onClick={holdOrder}>挂单</Button>
        <Dropdown
          disabled={!drafts.length}
          menu={{
            items: drafts.map((d) => ({
              key: d.id,
              label: `${d.time} ${d.summary}${d.remark ? ' · ' + d.remark : ''}`,
              onClick: () => pickDraft(d),
            })),
          }}
        >
          <Badge count={drafts.length} size="small"><Button>取单</Button></Badge>
        </Dropdown>
      </Space>
      <Row gutter={12} style={{ marginBottom: 12 }}>
        <Col span={6}>
          <Select
            style={{ width: '100%' }} placeholder={`选择${meta.partner}${isSale ? '（不选为散客零售价）' : ''}`}
            allowClear showSearch optionFilterProp="label" value={partnerId}
            options={partnerRows.map((p) => ({ value: p.id, label: `${p.name}${p.phone ? ' ' + p.phone : ''}` }))}
            onChange={(v) => {
              setPartnerId(v);
              if (isSale) {
                const lv = partnerRows.find((p) => p.id === v)?.level || 'retail';
                message.info(v ? `已按【${{ retail: '零售价', wholesale: '批发价', vip: '大客户价' }[lv]}】取价(已加入明细不变)` : '已切换为散客零售价');
              }
            }}
          />
        </Col>
        <Col span={5}>
          <Select style={{ width: '100%' }} placeholder="选择仓库" value={warehouseId}
            options={warehouses.filter((w) => w.status).map((w) => ({ value: w.id, label: w.name }))}
            onChange={setWarehouseId} />
        </Col>
        <Col span={13}>
          <AutoComplete
            style={{ width: '100%' }} options={searchOpts} value={undefined}
            onSearch={doSearch}
            onSelect={(v, opt) => setMatrixProduct(opt.product)}
          >
            <Input prefix={<SearchOutlined />} allowClear placeholder="输入货号/品名/扫条码 选货" />
          </AutoComplete>
        </Col>
      </Row>
      <Table rowKey="sku_id" size="small" columns={columns} dataSource={lines} pagination={false}
        locale={{ emptyText: '暂无明细，先选仓库再搜索商品选货' }} />
      <Card size="small" style={{ marginTop: 12, background: '#fafafa' }}>
        <Row gutter={16} align="middle">
          <Col flex="auto">
            <Input.TextArea rows={1} placeholder="备注" value={remark} onChange={(e) => setRemark(e.target.value)} />
          </Col>
          <Col>数量: <b>{totalQty}</b></Col>
          <Col>合计: <b>{fmtMoney(totalAmount)}</b></Col>
          <Col>优惠: <InputNumber min={0} value={discount} onChange={setDiscount} prefix="¥" style={{ width: 100 }} /></Col>
          <Col>{meta.amountLabel}: <b style={{ color: '#cf1322', fontSize: 16 }}>{fmtMoney(finalAmount)}</b></Col>
          <Col>{meta.payLabel}: <InputNumber min={0} value={paidVal} onChange={setPaid} prefix="¥" style={{ width: 110 }} /></Col>
          <Col>
            <Select placeholder="结算账户" style={{ width: 110 }} value={accountId} allowClear
              options={accounts.filter((a) => a.status).map((a) => ({ value: a.id, label: a.name }))} onChange={setAccountId} />
          </Col>
          <Col>{meta.debtLabel}: <b style={{ color: debt ? '#fa8c16' : '#3f8600' }}>{fmtMoney(debt)}</b></Col>
          <Col><Button type="primary" size="large" loading={submitting} onClick={submit}>提交开单</Button></Col>
        </Row>
      </Card>
      <SkuMatrix product={matrixProduct} open={!!matrixProduct} onCancel={() => setMatrixProduct(null)} onOk={addLines} />
      <Modal open={!!doneOrder} footer={null} onCancel={() => setDoneOrder(null)} width={640}>
        {doneOrder && <OrderTicket orderId={doneOrder.id} />}
      </Modal>
    </div>
  );
}

// 单据小票(可打印)
export function OrderTicket({ orderId }) {
  const [order, setOrder] = useState(null);
  React.useEffect(() => { http.get(`/orders/detail/${orderId}`).then(setOrder); }, [orderId]);
  if (!order) return null;
  const typeName = { sale: '销货单', sale_return: '销售退货单', purchase: '进货单', purchase_return: '采购退货单' }[order.type];
  return (
    <div id="ticket">
      <h3 style={{ textAlign: 'center' }}>{order.shop?.name} - {typeName}</h3>
      <Descriptions size="small" column={2}>
        <Descriptions.Item label="单号">{order.order_no}</Descriptions.Item>
        <Descriptions.Item label="日期">{order.created_at}</Descriptions.Item>
        <Descriptions.Item label={order.type.startsWith('sale') ? '客户' : '供应商'}>{order.partner?.name || '散客'}</Descriptions.Item>
        <Descriptions.Item label="经手人">{order.user_name}</Descriptions.Item>
        <Descriptions.Item label="仓库">{order.warehouse_name}</Descriptions.Item>
        <Descriptions.Item label="结算账户">{order.account_name || '—'}</Descriptions.Item>
      </Descriptions>
      <Table
        size="small" rowKey="id" pagination={false} style={{ margin: '8px 0' }}
        dataSource={order.items}
        columns={[
          { title: '货号', dataIndex: 'code' },
          { title: '品名', dataIndex: 'name', ellipsis: true },
          { title: '颜色/尺码', render: (_, r) => `${r.color || '-'}/${r.size || '-'}` },
          { title: '数量', dataIndex: 'qty', align: 'right' },
          { title: '单价', dataIndex: 'price', align: 'right', render: fmtMoney },
          { title: '金额', dataIndex: 'amount', align: 'right', render: fmtMoney },
        ]}
      />
      <Row justify="end">
        <Space direction="vertical" align="end" size={2}>
          <span>数量合计: <b>{order.total_qty}</b>　金额: <b>{fmtMoney(order.total_amount)}</b>　优惠: {fmtMoney(order.discount_amount)}</span>
          <span>应收/付: <b style={{ color: '#cf1322' }}>{fmtMoney(order.final_amount)}</b>　实收/付: {fmtMoney(order.paid_amount)}　欠款: <b style={{ color: '#fa8c16' }}>{fmtMoney(order.debt_amount)}</b></span>
        </Space>
      </Row>
      {order.shop?.ticket_footer && <div style={{ color: '#999', marginTop: 8, textAlign: 'center' }}>{order.shop.ticket_footer}</div>}
      <Row justify="center" style={{ marginTop: 12 }} className="no-print">
        <Button icon={<PrinterOutlined />} onClick={() => window.print()}>打印小票</Button>
      </Row>
    </div>
  );
}
