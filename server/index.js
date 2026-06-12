import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import { hashPassword, authRequired } from './auth.js';
import authRoutes from './routes/auth.js';
import baseRoutes from './routes/base.js';
import productRoutes from './routes/products.js';
import partnerRoutes from './routes/partners.js';
import orderRoutes from './routes/orders.js';
import inventoryRoutes from './routes/inventory.js';
import financeRoutes from './routes/finance.js';
import reportRoutes from './routes/reports.js';
import backorderRoutes from './routes/backorders.js';
import exportRoutes from './routes/export.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// 首次启动初始化默认数据
function bootstrap() {
  if (!db.prepare('SELECT COUNT(*) c FROM users').get().c) {
    db.prepare("INSERT INTO users (username, password_hash, name, role) VALUES ('admin', ?, '老板', 'admin')").run(hashPassword('123456'));
  }
  if (!db.prepare('SELECT COUNT(*) c FROM shop').get().c) {
    db.prepare("INSERT INTO shop (id, name) VALUES (1, '我的店铺')").run();
  }
  if (!db.prepare('SELECT COUNT(*) c FROM warehouses').get().c) {
    db.prepare("INSERT INTO warehouses (name) VALUES ('总仓')").run();
  }
  if (!db.prepare('SELECT COUNT(*) c FROM accounts').get().c) {
    for (const [name, type] of [['现金', 'cash'], ['微信', 'wechat'], ['支付宝', 'alipay'], ['银行卡', 'bank']]) {
      db.prepare('INSERT INTO accounts (name, type) VALUES (?, ?)').run(name, type);
    }
  }
}
bootstrap();

app.use('/api/auth', authRoutes);
app.use('/api/base', authRequired, baseRoutes);
app.use('/api/products', authRequired, productRoutes);
app.use('/api/partners', authRequired, partnerRoutes);
app.use('/api/orders', authRequired, orderRoutes);
app.use('/api/inventory', authRequired, inventoryRoutes);
app.use('/api/finance', authRequired, financeRoutes);
app.use('/api/reports', authRequired, reportRoutes);
app.use('/api/backorders', authRequired, backorderRoutes);
app.use('/api/export', authRequired, exportRoutes);

// 生产模式: 托管前端构建产物
const dist = path.join(__dirname, '..', 'web', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// 统一错误处理
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ message: err.message || '服务器内部错误' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`生意通服务已启动: http://localhost:${PORT}`));
