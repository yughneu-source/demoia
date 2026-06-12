import React, { useEffect, useRef } from 'react';
import { Modal, Button, InputNumber, Space } from 'antd';
import JsBarcode from 'jsbarcode';

// 条码标签打印: 每个SKU一张标签(品名/颜色尺码/价格/条码)
export default function BarcodePrint({ product, open, onClose }) {
  const ref = useRef(null);
  const [copies, setCopies] = React.useState(1);

  useEffect(() => {
    if (!open || !product || !ref.current) return;
    for (const svg of ref.current.querySelectorAll('svg[data-code]')) {
      try {
        JsBarcode(svg, svg.dataset.code, { format: 'CODE128', height: 36, width: 1.4, fontSize: 12, margin: 4 });
      } catch { /* 含非法字符的条码跳过 */ }
    }
  }, [open, product, copies]);

  if (!product) return null;
  const labels = [];
  for (const sku of product.skus || []) {
    for (let i = 0; i < copies; i++) labels.push({ ...sku, key: `${sku.id}-${i}` });
  }

  return (
    <Modal title={`条码标签 - ${product.code} ${product.name}`} open={open} onCancel={onClose} width={760}
      footer={<Space>每个SKU打印 <InputNumber min={1} max={50} value={copies} onChange={(v) => setCopies(v || 1)} size="small" /> 张
        <Button type="primary" onClick={() => window.print()}>打印标签</Button></Space>}>
      <div ref={ref} id="ticket" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {labels.map((sku) => (
          <div key={sku.key} style={{ border: '1px dashed #ccc', padding: '6px 10px', width: 215, textAlign: 'center' }}>
            <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{product.name}</div>
            <div style={{ fontSize: 11, color: '#555' }}>{[sku.color, sku.size].filter(Boolean).join(' / ') || product.code}　零售价 ¥{product.retail_price}</div>
            <svg data-code={sku.barcode || product.code} />
          </div>
        ))}
      </div>
    </Modal>
  );
}
