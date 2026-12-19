import { BrowserRouter, Routes, Route } from "react-router-dom";
import AppShell from "./components/AppShell";
import { RedirectIfAuthed, RequireAuth, RequireRole, RequireSession } from "./components/Guards";
import { AuthProvider } from "./auth/AuthContext";
import Welcome from "./pages/Welcome";
import AuthPage from "./pages/AuthPage";
import Otp from "./pages/Otp";
import ForgotPassword from "./pages/ForgotPassword";
import RegisterProvider from "./pages/RegisterProvider";
import ProviderPending from "./pages/ProviderPending";
import Forbidden from "./pages/Forbidden";
import ClientHome from "./pages/ClientHome";
import NewMission from "./pages/NewMission";
import MyRequests from "./pages/MyRequests";
import MissionDetail from "./pages/MissionDetail";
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
import DeliveryValidation from "./pages/DeliveryValidation";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Pages publiques : un utilisateur connecté est renvoyé vers son accueil */}
          <Route path="/" element={<RedirectIfAuthed><Welcome /></RedirectIfAuthed>} />
          <Route path="/connexion" element={<RedirectIfAuthed><AuthPage /></RedirectIfAuthed>} />
          <Route path="/inscription" element={<RedirectIfAuthed><AuthPage /></RedirectIfAuthed>} />
          <Route path="/verification" element={<Otp />} />
          <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
          <Route path="/inscription-prestataire" element={<RegisterProvider />} />
          <Route path="/compte-en-attente" element={<RequireSession><ProviderPending /></RequireSession>} />
          <Route path="/403" element={<Forbidden />} />

          {/* Pages connectées : session requise, shell avec sidebar/bottom nav */}
          <Route
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route
              path="/accueil"
              element={
                <RequireRole roles={["client", "intervenant"]}>
                  <ClientHome />
                </RequireRole>
              }
            />
            <Route
              path="/nouvelle-mission"
              element={
                <RequireRole roles={["client"]}>
                  <NewMission />
                </RequireRole>
              }
            />
            <Route
              path="/mes-demandes"
              element={
                <RequireRole roles={["client"]}>
                  <MyRequests />
                </RequireRole>
              }
            />
            <Route path="/missions/:id" element={<MissionDetail />} />
            {/* ConstructionTracking fusionné : l'API n'a pas de jalons
                chiffrés ni de photos de chantier — la vue construction
                est MissionDetail (étapes + preuves). */}
            <Route path="/chantiers/:id" element={<MissionDetail />} />
            <Route
              path="/demandes"
              element={
                <RequireRole roles={["intervenant"]}>
                  <RequestList />
                </RequireRole>
              }
            />
            <Route
              path="/demande/:id"
              element={
                <RequireRole roles={["client", "intervenant"]}>
                  <RequestDetail />
                </RequireRole>
              }
            />
            <Route
              path="/demande/:id/offres"
              element={
                <RequireRole roles={["intervenant"]}>
                  <MakeOffer />
                </RequireRole>
              }
            />
            <Route path="/mission-offline/:id" element={<OfflineMissions />} />
            <Route path="/portefeuille" element={<Wallet />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/missions/:id/report-problem" element={<ReportProblem />} />
            <Route path="/aide" element={<Help />} />
            <Route path="/profil" element={<Profile />} />
            <Route path="/moyen-de-paiement" element={<PaymentMethods />} />
            <Route path="/missions/:id/paiement" element={<Payment />} />
            <Route path="/missions/:id/recu" element={<Receipt />} />
            <Route
              path="/responsable"
              element={
                <RequireRole roles={["responsable", "admin"]}>
                  <AdminDashboard />
                </RequireRole>
              }
            />
            {/* SystemStates retiré : le contrat n'expose que GET /health,
                pas d'endpoint d'état détaillé — la page montrait des
                données fictives (hors périmètre, voir carte-ecrans.md). */}
            <Route path="/missions/:id/validation-livraison" element={<DeliveryValidation />} />
          </Route>

          {/* Pages immersives : session requise, shell allégé */}
          <Route
            element={
              <RequireAuth>
                <AppShell variant="focus" />
              </RequireAuth>
            }
          >
            <Route path="/missions/:id/chat" element={<MissionChat />} />
            <Route path="/missions/:id/audio-call" element={<AudioCall />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
