import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { db } from './db.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'syt-dev-secret-change-me';

export function hashPassword(pwd) {
  const salt = crypto.randomBytes(8).toString('hex');
  const h = crypto.scryptSync(String(pwd), salt, 32).toString('hex');
  return `${salt}:${h}`;
}

export function verifyPassword(pwd, stored) {
  const [salt, h] = String(stored).split(':');
  if (!salt || !h) return false;
  const h2 = crypto.scryptSync(String(pwd), salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(h), Buffer.from(h2));
}

// 角色权限矩阵: admin 全部; manager 除员工/店铺设置外全部; clerk 仅开单+基础查询
const ROLE_PERMS = {
  admin: ['*'],
  manager: ['dashboard', 'sale', 'purchase', 'product', 'inventory', 'partner', 'finance', 'report', 'warehouse'],
  clerk: ['dashboard', 'sale', 'product:read', 'inventory:read', 'partner:read'],
};

export function hasPerm(role, perm) {
  const perms = ROLE_PERMS[role] || [];
  if (perms.includes('*')) return true;
  if (perms.includes(perm)) return true;
  // 拥有模块完整权限则含其 read 权限
  if (perm.endsWith(':read') && perms.includes(perm.split(':')[0])) return true;
  return false;
}

export function authRequired(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ message: '未登录' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id, username, name, role, status FROM users WHERE id=?').get(payload.uid);
    if (!user || !user.status) return res.status(401).json({ message: '账号不存在或已停用' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: '登录已过期，请重新登录' });
  }
}

export function permRequired(perm) {
  return (req, res, next) => {
    if (!hasPerm(req.user.role, perm)) return res.status(403).json({ message: '无权限执行此操作' });
    next();
  };
}
