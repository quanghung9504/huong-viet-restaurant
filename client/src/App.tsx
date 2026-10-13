import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';

// Pages
import { HomePage } from './pages/HomePage';
import { ReservationPage } from './pages/ReservationPage';
import { LookupPage } from './pages/LookupPage';
import { MenuPage } from './pages/MenuPage';
import { QROrderPage } from './pages/QROrderPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ReceptionPage } from './pages/ReceptionPage';
import { WaiterPage } from './pages/WaiterPage';
import { KitchenKDSPage } from './pages/KitchenKDSPage';
import { CashierPage } from './pages/CashierPage';
import { InventoryPage } from './pages/InventoryPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AIForecastPage } from './pages/AIForecastPage';

export function App() {
  return (
    <BrowserRouter>
      <div className="flex flex-col min-h-screen">
        <Navbar />
        <main className="flex-grow">
          <Routes>
            {/* Public Customer Routes */}
            <Route path="/" element={<HomePage />} />
            <Route path="/reservation" element={<ReservationPage />} />
            <Route path="/lookup" element={<LookupPage />} />
            <Route path="/menu" element={<MenuPage />} />
            <Route path="/qr-order" element={<QROrderPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Operational & Staff Routes */}
            <Route path="/reception" element={<ReceptionPage />} />
            <Route path="/waiter" element={<WaiterPage />} />
            <Route path="/kitchen" element={<KitchenKDSPage />} />
            <Route path="/cashier" element={<CashierPage />} />
            <Route path="/inventory" element={<InventoryPage />} />

            {/* Admin & AI Forecast Routes */}
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/admin/forecast" element={<AIForecastPage />} />

            {/* Fallback */}
            <Route path="*" element={<HomePage />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  );
}

export default App;
