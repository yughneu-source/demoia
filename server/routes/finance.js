import { Router } from 'express';
import { db, tx, genNo, changeAccountBalance } from '../db.js';
import { permRequired } from '../auth.js';

const r = Router();

// ---------- 收款/付款单(核销往来欠款) ----------
r.post('/payments', permRequired('finance'), (req, res) => {
  const { type, partner_id, account_id, amount, remark = '' } = req.body || {};
  if (!['receive', 'pay'].includes(type)) return res.status(400).json({ message: '类型错误' });
  if (!partner_id || !account_id || !Number(amount)) return res.status(400).json({ message: '往来单位/账户/金额必填' });
  const table = type === 'receive' ? 'customers' : 'suppliers';
  const result = tx(() => {
    const no = genNo(type);
    const info = db.prepare('INSERT INTO payments (payment_no, type, partner_id, account_id, amount, user_id, remark) VALUES (?,?,?,?,?,?,?)')
      .run(no, type, partner_id, account_id, Number(amount), req.user.id, remark);
    // 收客户款: 客户欠款减少, 账户增加; 付供应商款: 应付减少, 账户减少
    db.prepare(`UPDATE ${table} SET debt = debt - ? WHERE id=?`).run(Number(amount), partner_id);
    changeAccountBalance(account_id, type === 'receive' ? Number(amount) : -Number(amount));
    return { id: info.lastInsertRowid, payment_no: no };
  });
  res.json(result);
});

r.get('/payments', permRequired('finance'), (req, res) => {
  const { type, start, end, page = 1, pageSize = 20 } = req.query;
  const conds = ['p.status=1'];
  const args = [];
  if (type) { conds.push('p.type=?'); args.push(type); }
  if (start) { conds.push('p.created_at >= ?'); args.push(`${start} 00:00:00`); }
  if (end) { conds.push('p.created_at <= ?'); args.push(`${end} 23:59:59`); }
  const where = `WHERE ${conds.join(' AND ')}`;
  const base = `FROM payments p LEFT JOIN accounts a ON a.id=p.account_id LEFT JOIN users u ON u.id=p.user_id ${where}`;
  const total = db.prepare(`SELECT COUNT(*) c ${base}`).get(...args).c;
  const rows = db.prepare(`SELECT p.*, a.name AS account_name, u.name AS user_name,
    CASE p.type WHEN 'receive' THEN (SELECT name FROM customers WHERE id=p.partner_id) ELSE (SELECT name FROM suppliers WHERE id=p.partner_id) END AS partner_name
    ${base} ORDER BY p.id DESC LIMIT ? OFFSET ?`).all(...args, Number(pageSize), (Number(page) - 1) * Number(pageSize));
  res.json({ total, rows });
});

r.post('/payments/void/:id', permRequired('finance'), (req, res) => {
  const p = db.prepare('SELECT * FROM payments WHERE id=?').get(req.params.id);
  if (!p) return res.status(404).json({ message: '单据不存在' });
  if (!p.status) return res.status(400).json({ message: '单据已作废' });
  const table = p.type === 'receive' ? 'customers' : 'suppliers';
  tx(() => {
    db.prepare(`UPDATE ${table} SET debt = debt + ? WHERE id=?`).run(p.amount, p.partner_id);
    changeAccountBalance(p.account_id, p.type === 'receive' ? -p.amount : p.amount);
    db.prepare('UPDATE payments SET status=0 WHERE id=?').run(p.id);
  });
  res.json({ ok: true });
});

// ---------- 经营开支 ----------
r.post('/expenses', permRequired('finance'), (req, res) => {
  const { category, amount, account_id, expense_date, remark = '' } = req.body || {};
  if (!Number(amount) || !account_id) return res.status(400).json({ message: '金额/账户必填' });
  const result = tx(() => {
    const no = genNo('expense');
    const info = db.prepare('INSERT INTO expenses (expense_no, category, amount, account_id, user_id, expense_date, remark) VALUES (?,?,?,?,?,?,?)')
      .run(no, category || '其他', Number(amount), account_id, req.user.id, expense_date || new Date().toISOString().slice(0, 10), remark);
    changeAccountBalance(account_id, -Number(amount));
    return { id: info.lastInsertRowid, expense_no: no };
  });
  res.json(result);
});

r.get('/expenses', permRequired('finance'), (req, res) => {
  const { start, end, category, page = 1, pageSize = 20 } = req.query;
  const conds = ['e.status=1'];
  const args = [];
  if (category) { conds.push('e.category=?'); args.push(category); }
  if (start) { conds.push('e.expense_date >= ?'); args.push(start); }
  if (end) { conds.push('e.expense_date <= ?'); args.push(end); }
  const where = `WHERE ${conds.join(' AND ')}`;
  const base = `FROM expenses e LEFT JOIN accounts a ON a.id=e.account_id LEFT JOIN users u ON u.id=e.user_id ${where}`;
  const total = db.prepare(`SELECT COUNT(*) c ${base}`).get(...args).c;
  const sum = db.prepare(`SELECT COALESCE(SUM(e.amount),0) s ${base}`).get(...args).s;
  const rows = db.prepare(`SELECT e.*, a.name AS account_name, u.name AS user_name ${base}
    ORDER BY e.id DESC LIMIT ? OFFSET ?`).all(...args, Number(pageSize), (Number(page) - 1) * Number(pageSize));
  res.json({ total, rows, sum });
});

r.post('/expenses/void/:id', permRequired('finance'), (req, res) => {
  const e = db.prepare('SELECT * FROM expenses WHERE id=?').get(req.params.id);
  if (!e) return res.status(404).json({ message: '单据不存在' });
  if (!e.status) return res.status(400).json({ message: '单据已作废' });
  tx(() => {
    changeAccountBalance(e.account_id, e.amount);
    db.prepare('UPDATE expenses SET status=0 WHERE id=?').run(e.id);
  });
  res.json({ ok: true });
});

// ---------- 应收应付汇总 ----------
r.get('/summary', permRequired('finance'), (req, res) => {
  const receivable = db.prepare('SELECT COALESCE(SUM(debt),0) s FROM customers WHERE debt > 0').get().s;
  const payable = db.prepare('SELECT COALESCE(SUM(debt),0) s FROM suppliers WHERE debt > 0').get().s;
  const accounts = db.prepare('SELECT * FROM accounts WHERE status=1').all();
  const totalBalance = accounts.reduce((a, b) => a + b.balance, 0);
  res.json({ receivable, payable, accounts, totalBalance });
});

export default r;
