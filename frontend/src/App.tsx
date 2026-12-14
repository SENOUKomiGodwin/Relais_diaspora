import { BrowserRouter, Routes, Route } from "react-router-dom";
import AppShell from "./components/AppShell";
import Welcome from "./pages/Welcome";
import AuthPage from "./pages/AuthPage";
import Otp from "./pages/Otp";
import ForgotPassword from "./pages/ForgotPassword";
import RegisterProvider from "./pages/RegisterProvider";
import ClientHome from "./pages/ClientHome";
import NewMission from "./pages/NewMission";
import MyRequests from "./pages/MyRequests";
import MissionDetail from "./pages/MissionDetail";
import ConstructionTracking from "./pages/ConstructionTracking";
import RequestList from "./pages/RequestList";
import RequestDetail from "./pages/RequestDetail";
import MakeOffer from "./pages/MakeOffer";
import OfflineMissions from "./pages/OfflineMissions";
import Wallet from "./pages/Wallet";
import MissionChat from "./pages/MissionChat";
import AudioCall from "./pages/AudioCall";
import Notifications from "./pages/Notifications";
import ReportProblem from "./pages/ReportProblem";
import Help from "./pages/Help";
import Profile from "./pages/Profile";
import PaymentMethods from "./pages/PaymentMethods";
import Payment from "./pages/Payment";
import Receipt from "./pages/Receipt";
import AdminDashboard from "./pages/AdminDashboard";
import SystemStates from "./pages/SystemStates";
import DeliveryValidation from "./pages/DeliveryValidation";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Pages publiques d'authentification : pas de shell applicatif */}
        <Route path="/" element={<Welcome />} />
        <Route path="/connexion" element={<AuthPage />} />
        <Route path="/inscription" element={<AuthPage />} />
        <Route path="/verification" element={<Otp />} />
        <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
        <Route path="/inscription-prestataire" element={<RegisterProvider />} />

        {/* Pages connectées : shell avec sidebar Desktop et bottom nav mobile */}
        <Route element={<AppShell />}>
          <Route path="/accueil" element={<ClientHome />} />
          <Route path="/nouvelle-mission" element={<NewMission />} />
          <Route path="/mes-demandes" element={<MyRequests />} />
          <Route path="/missions/:id" element={<MissionDetail />} />
          <Route path="/chantiers/:id" element={<ConstructionTracking />} />
          <Route path="/liste-demande/:id" element={<RequestList />} />
          <Route path="/demande/:id" element={<RequestDetail />} />
          <Route path="/demande/:id/offres" element={<MakeOffer />} />
          <Route path="/mission-offline/:id" element={<OfflineMissions />} />
          <Route path="/portefeuille" element={<Wallet />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/missions/:id/report-problem" element={<ReportProblem />} />
          <Route path="/aide" element={<Help />} />
          <Route path="/profil" element={<Profile />} />
          <Route path="/moyen-de-paiement" element={<PaymentMethods />} />
          <Route path="/missions/:id/paiement" element={<Payment />} />
          <Route path="/missions/:id/recu" element={<Receipt />} />
          <Route path="/responsable" element={<AdminDashboard />} />
          <Route path="/etats-systeme" element={<SystemStates />} />
          <Route path="/missions/:id/validation-livraison" element={<DeliveryValidation />} />
        </Route>

        {/* Pages immersives : shell allégé, sans bottom nav */}
        <Route element={<AppShell variant="focus" />}>
          <Route path="/missions/:id/chat" element={<MissionChat />} />
          <Route path="/missions/:id/audio-call" element={<AudioCall />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
