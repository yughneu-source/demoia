import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login.jsx';
import MainLayout from './components/MainLayout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import OrderForm from './pages/OrderForm.jsx';
import OrderList from './pages/OrderList.jsx';
import Products from './pages/Products.jsx';
import Categories from './pages/Categories.jsx';
import Stocks from './pages/Stocks.jsx';
import Flows from './pages/Flows.jsx';
import Transfers from './pages/Transfers.jsx';
import Stocktakes from './pages/Stocktakes.jsx';
import Partners from './pages/Partners.jsx';
import Payments from './pages/Payments.jsx';
import Expenses from './pages/Expenses.jsx';
import Accounts from './pages/Accounts.jsx';
import SalesReport from './pages/SalesReport.jsx';
import ProfitReport from './pages/ProfitReport.jsx';
import Movers from './pages/Movers.jsx';
import Users from './pages/Users.jsx';
import Warehouses from './pages/Warehouses.jsx';
import ShopSettings from './pages/ShopSettings.jsx';
import Backorders from './pages/Backorders.jsx';
import OpLogs from './pages/OpLogs.jsx';

function RequireAuth({ children }) {
  return localStorage.getItem('token') ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<RequireAuth><MainLayout /></RequireAuth>}>
          <Route index element={<Dashboard />} />
          <Route path="sale/new" element={<OrderForm key="sale" type="sale" />} />
          <Route path="sale/list" element={<OrderList key="sale" type="sale" />} />
          <Route path="sale/return" element={<OrderForm key="sale_return" type="sale_return" />} />
          <Route path="sale/return-list" element={<OrderList key="sale_return" type="sale_return" />} />
          <Route path="sale/backorders" element={<Backorders />} />
          <Route path="purchase/new" element={<OrderForm key="purchase" type="purchase" />} />
          <Route path="purchase/list" element={<OrderList key="purchase" type="purchase" />} />
          <Route path="purchase/return" element={<OrderForm key="purchase_return" type="purchase_return" />} />
          <Route path="purchase/return-list" element={<OrderList key="purchase_return" type="purchase_return" />} />
          <Route path="products" element={<Products />} />
          <Route path="categories" element={<Categories />} />
          <Route path="stocks" element={<Stocks />} />
          <Route path="flows" element={<Flows />} />
          <Route path="transfers" element={<Transfers />} />
          <Route path="stocktakes" element={<Stocktakes />} />
          <Route path="customers" element={<Partners key="customers" kind="customers" />} />
          <Route path="suppliers" element={<Partners key="suppliers" kind="suppliers" />} />
          <Route path="finance/payments" element={<Payments />} />
          <Route path="finance/expenses" element={<Expenses />} />
          <Route path="finance/accounts" element={<Accounts />} />
          <Route path="reports/sales" element={<SalesReport />} />
          <Route path="reports/profit" element={<ProfitReport />} />
          <Route path="reports/movers" element={<Movers />} />
          <Route path="settings/users" element={<Users />} />
          <Route path="settings/warehouses" element={<Warehouses />} />
          <Route path="settings/shop" element={<ShopSettings />} />
          <Route path="settings/oplogs" element={<OpLogs />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
