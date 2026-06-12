import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';
import { JWT_SECRET, verifyPassword, hashPassword, authRequired } from '../auth.js';

const r = Router();

r.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE username=?').get(String(username || ''));
  if (!user || !verifyPassword(password || '', user.password_hash)) {
    return res.status(400).json({ message: '用户名或密码错误' });
  }
  if (!user.status) return res.status(400).json({ message: '账号已停用' });
  const token = jwt.sign({ uid: user.id }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, username: user.username, name: user.name, role: user.role } });
});

r.get('/me', authRequired, (req, res) => res.json(req.user));

r.post('/change-password', authRequired, (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!verifyPassword(oldPassword || '', user.password_hash)) return res.status(400).json({ message: '原密码错误' });
  if (!newPassword || String(newPassword).length < 4) return res.status(400).json({ message: '新密码至少4位' });
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(newPassword), req.user.id);
  res.json({ ok: true });
});

export default r;
