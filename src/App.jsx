import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { Leaf } from 'lucide-react';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import LandingPage from './pages/LandingPage';
import AuthPage from './pages/AuthPage';
import DonorDashboard from './pages/DonorDashboard';
import AIMagicPostPage from './pages/AIMagicPostPage';
import RescueRadar from './pages/RescueRadar';
import MyReservations from './pages/MyReservations';
import MyOrdersPage from './pages/MyOrdersPage';
import OrderTrackingPage from './pages/OrderTrackingPage';
import DeliveryPartnerDashboard from './pages/DeliveryPartnerDashboard';
import RescueIQDashboard from './pages/RescueIQDashboard';
import PickupVerificationPage from './pages/PickupVerificationPage';
import ImpactDashboard from './pages/ImpactDashboard';
import NgoBulkRescuePage from './pages/NgoBulkRescuePage';
import ConcurrencyLabPage from './pages/ConcurrencyLabPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen flex flex-col bg-[#F8FAF5] text-[#17251C]">
          <Navbar />
          <main className="flex-1 animate-fade-slide">
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/donor" element={<DonorDashboard />} />
              <Route path="/ai-post" element={<AIMagicPostPage />} />
              <Route path="/radar" element={<RescueRadar />} />
              <Route path="/orders" element={<MyOrdersPage />} />
              <Route path="/orders/:orderId/track" element={<OrderTrackingPage />} />
              <Route path="/delivery" element={<DeliveryPartnerDashboard />} />
              <Route path="/reservations" element={<MyReservations />} />
              <Route path="/passport" element={<MyReservations />} />
              <Route path="/rescueiq" element={<RescueIQDashboard />} />
              <Route path="/verify" element={<PickupVerificationPage />} />
              <Route path="/impact" element={<ImpactDashboard />} />
              <Route path="/ngo-rescue" element={<NgoBulkRescuePage />} />
              <Route path="/concurrency-lab" element={<ConcurrencyLabPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <footer className="border-t border-[#E2E8F0] bg-white py-8">
            <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#102A1C] text-[#BDF567]">
                  <Leaf className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#17251C]">Feed One — Rescue Before Zero</p>
                  <p className="text-xs text-[#475569]">Powered by RescueIQ Artificial Intelligence</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-[#475569]">
                <Link to="/rescueiq" className="hover:text-[#17251C]">RescueIQ</Link>
                <Link to="/radar" className="hover:text-[#17251C]">Rescue Radar</Link>
                <Link to="/ngo-rescue" className="hover:text-[#17251C]">NGO Bulk Rescue</Link>
                <Link to="/concurrency-lab" className="hover:text-[#17251C]">Concurrency Lab</Link>
                <Link to="/impact" className="hover:text-[#17251C]">Impact Wall</Link>
                <Link to="/auth" className="hover:text-[#17251C]">Sign In</Link>
              </div>
            </div>
          </footer>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
