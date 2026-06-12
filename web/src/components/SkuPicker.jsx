import React, { useMemo, useRef, useState } from 'react';
import { AutoComplete, Input, InputNumber, Modal, Tag, message } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import http from '../api/http';

// 通用选货控件: 搜索商品 → 颜色×尺码矩阵填数量 → onAdd([{sku, qty}])
export default function SkuPicker({ warehouseId, onAdd, placeholder = '输入货号/品名/扫条码 选货' }) {
  const [opts, setOpts] = useState([]);
  const [product, setProduct] = useState(null);
  const [qtys, setQtys] = useState({});
  const searchRef = useRef('');

  const doSearch = async (kw) => {
    searchRef.current = kw;
    if (!kw) return setOpts([]);
    if (!warehouseId) return message.warning('请先选择仓库');
    const rows = await http.get('/products/sku/search', { params: { keyword: kw, warehouse_id: warehouseId } });
    if (searchRef.current !== kw) return;
    const byProduct = {};
    for (const r of rows) {
      byProduct[r.product_id] = byProduct[r.product_id] || { ...r, skus: [] };
      byProduct[r.product_id].skus.push(r);
    }
    setOpts(Object.values(byProduct).map((p) => ({
      value: String(p.product_id), product: p,
      label: <span><b>{p.code}</b> {p.name} <Tag>{p.skus.length}个SKU</Tag><span style={{ color: '#999' }}>库存{p.skus.reduce((a, b) => a + b.stock, 0)}</span></span>,
    })));
  };

  const colors = useMemo(() => [...new Set((product?.skus || []).map((s) => s.color))], [product]);
  const sizes = useMemo(() => [...new Set((product?.skus || []).map((s) => s.size))], [product]);
  const skuMap = useMemo(() => Object.fromEntries((product?.skus || []).map((s) => [`${s.color}|${s.size}`, s])), [product]);

  const confirm = () => {
    const lines = Object.entries(qtys).filter(([, q]) => q > 0).map(([key, qty]) => ({ sku: skuMap[key], qty }));
    if (!lines.length) return message.warning('请输入数量');
    onAdd(lines);
    setQtys({});
    setProduct(null);
  };

  const cell = { border: '1px solid #f0f0f0', padding: 8, textAlign: 'center' };
  return (
    <>
      <AutoComplete style={{ width: '100%' }} options={opts} value={undefined} onSearch={doSearch}
        onSelect={(v, opt) => setProduct(opt.product)}>
        <Input prefix={<SearchOutlined />} allowClear placeholder={placeholder} />
      </AutoComplete>
      <Modal title={product && `选货 - ${product.code} ${product.name}（格内为数量，灰字为当前仓库存）`}
        open={!!product} onOk={confirm} onCancel={() => { setQtys({}); setProduct(null); }}
        width={Math.min(280 + sizes.length * 110, 1000)}>
        <table style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead><tr><th style={{ ...cell, background: '#fafafa' }}>颜色 \ 尺码</th>{sizes.map((s) => <th key={s} style={{ ...cell, background: '#fafafa' }}>{s || '-'}</th>)}</tr></thead>
          <tbody>
            {colors.map((c) => (
              <tr key={c}>
                <td style={cell}><b>{c || '-'}</b></td>
                {sizes.map((s) => {
                  const sku = skuMap[`${c}|${s}`];
                  const key = `${c}|${s}`;
                  return (
                    <td key={s} style={cell}>
                      {sku ? (
                        <div>
                          <InputNumber min={0} size="small" style={{ width: 70 }} value={qtys[key]} onChange={(v) => setQtys({ ...qtys, [key]: v })} />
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
    </>
  );
}
