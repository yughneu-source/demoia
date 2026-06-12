import { Router } from 'express';
import { db } from '../db.js';
import { hashPassword, permRequired } from '../auth.js';

const r = Router();

// ---------- 店铺 ----------
r.get('/shop', (req, res) => res.json(db.prepare('SELECT * FROM shop WHERE id=1').get()));
r.put('/shop', permRequired('*'), (req, res) => {
  const { name, contact, phone, address, ticket_footer } = req.body || {};
  db.prepare('UPDATE shop SET name=?, contact=?, phone=?, address=?, ticket_footer=? WHERE id=1')
    .run(name || '我的店铺', contact || '', phone || '', address || '', ticket_footer || '');
  res.json({ ok: true });
});

// ---------- 仓库 ----------
r.get('/warehouses', (req, res) => res.json(db.prepare('SELECT * FROM warehouses ORDER BY id').all()));
r.post('/warehouses', permRequired('warehouse'), (req, res) => {
  const { name, remark } = req.body || {};
  if (!name) return res.status(400).json({ message: '仓库名称必填' });
  const info = db.prepare('INSERT INTO warehouses (name, remark) VALUES (?, ?)').run(name, remark || '');
  res.json({ id: info.lastInsertRowid });
});
r.put('/warehouses/:id', permRequired('warehouse'), (req, res) => {
  const { name, remark, status } = req.body || {};
  db.prepare('UPDATE warehouses SET name=?, remark=?, status=? WHERE id=?').run(name, remark || '', status ?? 1, req.params.id);
  res.json({ ok: true });
});

// ---------- 资金账户 ----------
r.get('/accounts', (req, res) => res.json(db.prepare('SELECT * FROM accounts ORDER BY id').all()));
r.post('/accounts', permRequired('finance'), (req, res) => {
  const { name, type, balance } = req.body || {};
  if (!name) return res.status(400).json({ message: '账户名称必填' });
  const info = db.prepare('INSERT INTO accounts (name, type, balance) VALUES (?, ?, ?)').run(name, type || 'cash', Number(balance) || 0);
  res.json({ id: info.lastInsertRowid });
});
r.put('/accounts/:id', permRequired('finance'), (req, res) => {
  const { name, type, status } = req.body || {};
  db.prepare('UPDATE accounts SET name=?, type=?, status=? WHERE id=?').run(name, type || 'cash', status ?? 1, req.params.id);
  res.json({ ok: true });
});

// ---------- 商品分类 ----------
r.get('/categories', (req, res) => res.json(db.prepare('SELECT * FROM categories ORDER BY sort, id').all()));
r.post('/categories', permRequired('product'), (req, res) => {
  const { name, parent_id } = req.body || {};
  if (!name) return res.status(400).json({ message: '分类名称必填' });
  const info = db.prepare('INSERT INTO categories (name, parent_id) VALUES (?, ?)').run(name, Number(parent_id) || 0);
  res.json({ id: info.lastInsertRowid });
});
r.put('/categories/:id', permRequired('product'), (req, res) => {
  db.prepare('UPDATE categories SET name=? WHERE id=?').run(req.body.name, req.params.id);
  res.json({ ok: true });
});
r.delete('/categories/:id', permRequired('product'), (req, res) => {
  const used = db.prepare('SELECT COUNT(*) c FROM products WHERE category_id=?').get(req.params.id).c;
  if (used) return res.status(400).json({ message: '该分类下存在商品，不能删除' });
  db.prepare('DELETE FROM categories WHERE id=? OR parent_id=?').run(req.params.id, req.params.id);
  res.json({ ok: true });
});

// ---------- 颜色 / 尺码 ----------
for (const t of ['colors', 'sizes']) {
  r.get(`/${t}`, (req, res) => res.json(db.prepare(`SELECT * FROM ${t} ORDER BY sort, id`).all()));
  r.post(`/${t}`, permRequired('product'), (req, res) => {
    const { name } = req.body || {};
    if (!name) return res.status(400).json({ message: '名称必填' });
    try {
      const info = db.prepare(`INSERT INTO ${t} (name) VALUES (?)`).run(name);
      res.json({ id: info.lastInsertRowid });
    } catch {
      res.status(400).json({ message: '名称已存在' });
    }
  });
  r.delete(`/${t}/:id`, permRequired('product'), (req, res) => {
    db.prepare(`DELETE FROM ${t} WHERE id=?`).run(req.params.id);
    res.json({ ok: true });
  });
}

// ---------- 操作日志 ----------
r.get('/oplogs', permRequired('*'), (req, res) => {
  const { page = 1, pageSize = 50 } = req.query;
  const total = db.prepare('SELECT COUNT(*) c FROM op_logs').get().c;
  const rows = db.prepare(`SELECT l.*, u.name AS user_name FROM op_logs l LEFT JOIN users u ON u.id=l.user_id
    ORDER BY l.id DESC LIMIT ? OFFSET ?`).all(Number(pageSize), (Number(page) - 1) * Number(pageSize));
  res.json({ total, rows });
});

// ---------- 员工管理 ----------
r.get('/users', permRequired('*'), (req, res) => {
  res.json(db.prepare('SELECT id, username, name, phone, role, status, created_at FROM users ORDER BY id').all());
});
r.post('/users', permRequired('*'), (req, res) => {
  const { username, password, name, phone, role } = req.body || {};
  if (!username || !password || !name) return res.status(400).json({ message: '用户名/密码/姓名必填' });
  try {
    const info = db.prepare('INSERT INTO users (username, password_hash, name, phone, role) VALUES (?,?,?,?,?)')
      .run(username, hashPassword(password), name, phone || '', role || 'clerk');
    res.json({ id: info.lastInsertRowid });
  } catch {
    res.status(400).json({ message: '用户名已存在' });
  }
});
r.put('/users/:id', permRequired('*'), (req, res) => {
  const { name, phone, role, status, password } = req.body || {};
  db.prepare('UPDATE users SET name=?, phone=?, role=?, status=? WHERE id=?')
    .run(name, phone || '', role || 'clerk', status ?? 1, req.params.id);
  if (password) db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(password), req.params.id);
  res.json({ ok: true });
});

export default r;
