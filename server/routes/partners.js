import { Router } from 'express';
import { db } from '../db.js';
import { permRequired } from '../auth.js';

const r = Router();

function listHandler(table) {
  return (req, res) => {
    const { keyword = '', page = 1, pageSize = 20, has_debt } = req.query;
    const conds = [];
    const args = [];
    if (keyword) { conds.push('(name LIKE ? OR phone LIKE ?)'); args.push(`%${keyword}%`, `%${keyword}%`); }
    if (has_debt === '1') conds.push('debt != 0');
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) c FROM ${table} ${where}`).get(...args).c;
    const sumDebt = db.prepare(`SELECT COALESCE(SUM(debt),0) s FROM ${table} ${where}`).get(...args).s;
    const rows = db.prepare(`SELECT * FROM ${table} ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...args, Number(pageSize), (Number(page) - 1) * Number(pageSize));
    res.json({ total, rows, sumDebt });
  };
}

// ---------- 客户 ----------
r.get('/customers', permRequired('partner:read'), listHandler('customers'));
r.post('/customers', permRequired('partner'), (req, res) => {
  const { name, phone, level, address, remark } = req.body || {};
  if (!name) return res.status(400).json({ message: '客户名称必填' });
  const info = db.prepare('INSERT INTO customers (name, phone, level, address, remark) VALUES (?,?,?,?,?)')
    .run(name, phone || '', level || 'retail', address || '', remark || '');
  res.json({ id: info.lastInsertRowid });
});
r.put('/customers/:id', permRequired('partner'), (req, res) => {
  const { name, phone, level, address, remark, status } = req.body || {};
  db.prepare('UPDATE customers SET name=?, phone=?, level=?, address=?, remark=?, status=? WHERE id=?')
    .run(name, phone || '', level || 'retail', address || '', remark || '', status ?? 1, req.params.id);
  res.json({ ok: true });
});

// 客户对账: 销售/退货/收款流水
r.get('/customers/:id/statement', permRequired('partner:read'), (req, res) => {
  const customer = db.prepare('SELECT * FROM customers WHERE id=?').get(req.params.id);
  if (!customer) return res.status(404).json({ message: '客户不存在' });
  const orders = db.prepare(`SELECT order_no AS no, type, final_amount AS amount, paid_amount, debt_amount, created_at
    FROM biz_orders WHERE partner_id=? AND type IN ('sale','sale_return') AND status=1`).all(req.params.id);
  const pays = db.prepare(`SELECT payment_no AS no, 'receive' AS type, amount, amount AS paid_amount, 0 AS debt_amount, created_at
    FROM payments WHERE partner_id=? AND type='receive' AND status=1`).all(req.params.id);
  const rows = [...orders, ...pays].sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json({ customer, rows });
});

// ---------- 供应商 ----------
r.get('/suppliers', permRequired('partner:read'), listHandler('suppliers'));
r.post('/suppliers', permRequired('partner'), (req, res) => {
  const { name, contact, phone, address, remark } = req.body || {};
  if (!name) return res.status(400).json({ message: '供应商名称必填' });
  const info = db.prepare('INSERT INTO suppliers (name, contact, phone, address, remark) VALUES (?,?,?,?,?)')
    .run(name, contact || '', phone || '', address || '', remark || '');
  res.json({ id: info.lastInsertRowid });
});
r.put('/suppliers/:id', permRequired('partner'), (req, res) => {
  const { name, contact, phone, address, remark, status } = req.body || {};
  db.prepare('UPDATE suppliers SET name=?, contact=?, phone=?, address=?, remark=?, status=? WHERE id=?')
    .run(name, contact || '', phone || '', address || '', remark || '', status ?? 1, req.params.id);
  res.json({ ok: true });
});

r.get('/suppliers/:id/statement', permRequired('partner:read'), (req, res) => {
  const supplier = db.prepare('SELECT * FROM suppliers WHERE id=?').get(req.params.id);
  if (!supplier) return res.status(404).json({ message: '供应商不存在' });
  const orders = db.prepare(`SELECT order_no AS no, type, final_amount AS amount, paid_amount, debt_amount, created_at
    FROM biz_orders WHERE partner_id=? AND type IN ('purchase','purchase_return') AND status=1`).all(req.params.id);
  const pays = db.prepare(`SELECT payment_no AS no, 'pay' AS type, amount, amount AS paid_amount, 0 AS debt_amount, created_at
    FROM payments WHERE partner_id=? AND type='pay' AND status=1`).all(req.params.id);
  const rows = [...orders, ...pays].sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json({ supplier, rows });
});

export default r;
