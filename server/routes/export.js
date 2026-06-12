import { Router } from 'express';
import { db } from '../db.js';
import { permRequired } from '../auth.js';

const r = Router();

// CSV 生成(带BOM, Excel直接打开不乱码)
function sendCsv(res, filename, headers, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map((h) => esc(h.title)).join(',')];
  for (const row of rows) lines.push(headers.map((h) => esc(typeof h.value === 'function' ? h.value(row) : row[h.value])).join(','));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}.csv`);
  res.send('﻿' + lines.join('\r\n'));
}

// 商品导出(SKU级, 可直接用于再导入)
r.get('/products', permRequired('product:read'), (req, res) => {
  const rows = db.prepare(`
    SELECT p.code, p.name, c.name AS category, p.unit, p.retail_price, p.wholesale_price, p.vip_price, p.cost_price,
      k.color, k.size, k.barcode, COALESCE((SELECT SUM(qty) FROM stocks WHERE sku_id=k.id),0) AS stock
    FROM product_skus k JOIN products p ON p.id=k.product_id LEFT JOIN categories c ON c.id=p.category_id
    ORDER BY p.id, k.id`).all();
  sendCsv(res, '商品资料', [
    { title: '货号', value: 'code' }, { title: '品名', value: 'name' }, { title: '分类', value: 'category' },
    { title: '单位', value: 'unit' }, { title: '零售价', value: 'retail_price' }, { title: '批发价', value: 'wholesale_price' },
    { title: '大客户价', value: 'vip_price' }, { title: '成本价', value: 'cost_price' },
    { title: '颜色', value: 'color' }, { title: '尺码', value: 'size' }, { title: '条码', value: 'barcode' }, { title: '库存', value: 'stock' },
  ], rows);
});

// 库存导出
r.get('/stocks', permRequired('inventory:read'), (req, res) => {
  const rows = db.prepare(`
    SELECT p.code, p.name, k.color, k.size, w.name AS warehouse, s.qty, p.cost_price, s.qty * p.cost_price AS cost
    FROM stocks s JOIN product_skus k ON k.id=s.sku_id JOIN products p ON p.id=k.product_id JOIN warehouses w ON w.id=s.warehouse_id
    WHERE s.qty != 0 ORDER BY p.id, k.id`).all();
  sendCsv(res, '库存明细', [
    { title: '货号', value: 'code' }, { title: '品名', value: 'name' }, { title: '颜色', value: 'color' },
    { title: '尺码', value: 'size' }, { title: '仓库', value: 'warehouse' }, { title: '数量', value: 'qty' },
    { title: '成本单价', value: 'cost_price' }, { title: '库存成本', value: 'cost' },
  ], rows);
});

// 单据导出(销售/采购等)
r.get('/orders', permRequired('report'), (req, res) => {
  const { type = 'sale', start, end } = req.query;
  const partnerTable = type.startsWith('sale') ? 'customers' : 'suppliers';
  const conds = ['o.type=?'];
  const args = [type];
  if (start) { conds.push('o.created_at >= ?'); args.push(`${start} 00:00:00`); }
  if (end) { conds.push('o.created_at <= ?'); args.push(`${end} 23:59:59`); }
  const rows = db.prepare(`
    SELECT o.order_no, o.created_at, pt.name AS partner, w.name AS warehouse, u.name AS handler,
      p.code, p.name AS product_name, k.color, k.size, i.qty, i.price, i.amount,
      o.final_amount, o.paid_amount, o.debt_amount, CASE o.status WHEN 1 THEN '有效' ELSE '已作废' END AS status
    FROM biz_order_items i JOIN biz_orders o ON o.id=i.order_id
    LEFT JOIN ${partnerTable} pt ON pt.id=o.partner_id
    JOIN products p ON p.id=i.product_id JOIN product_skus k ON k.id=i.sku_id
    JOIN warehouses w ON w.id=o.warehouse_id JOIN users u ON u.id=o.user_id
    WHERE ${conds.join(' AND ')} ORDER BY o.id DESC, i.id`).all(...args);
  const names = { sale: '销货明细', sale_return: '销售退货明细', purchase: '进货明细', purchase_return: '采购退货明细' };
  sendCsv(res, names[type] || '单据明细', [
    { title: '单号', value: 'order_no' }, { title: '时间', value: 'created_at' }, { title: '往来单位', value: (x) => x.partner || '散客' },
    { title: '仓库', value: 'warehouse' }, { title: '经手人', value: 'handler' },
    { title: '货号', value: 'code' }, { title: '品名', value: 'product_name' }, { title: '颜色', value: 'color' }, { title: '尺码', value: 'size' },
    { title: '数量', value: 'qty' }, { title: '单价', value: 'price' }, { title: '金额', value: 'amount' },
    { title: '整单金额', value: 'final_amount' }, { title: '实收付', value: 'paid_amount' }, { title: '欠款', value: 'debt_amount' }, { title: '状态', value: 'status' },
  ], rows);
});

// 客户/供应商导出
r.get('/customers', permRequired('partner:read'), (req, res) => {
  const rows = db.prepare('SELECT * FROM customers ORDER BY id').all();
  const levels = { retail: '零售客户', wholesale: '批发客户', vip: '大客户' };
  sendCsv(res, '客户资料', [
    { title: '名称', value: 'name' }, { title: '等级', value: (x) => levels[x.level] || x.level }, { title: '电话', value: 'phone' },
    { title: '地址', value: 'address' }, { title: '欠款', value: 'debt' }, { title: '备注', value: 'remark' },
  ], rows);
});

r.get('/suppliers', permRequired('partner:read'), (req, res) => {
  const rows = db.prepare('SELECT * FROM suppliers ORDER BY id').all();
  sendCsv(res, '供应商资料', [
    { title: '名称', value: 'name' }, { title: '联系人', value: 'contact' }, { title: '电话', value: 'phone' },
    { title: '地址', value: 'address' }, { title: '应付欠款', value: 'debt' }, { title: '备注', value: 'remark' },
  ], rows);
});

export default r;
