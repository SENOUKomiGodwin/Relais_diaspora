import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import AppShell from "./components/AppShell";
import OfflinePage from "./components/OfflinePage";
import { RedirectIfAuthed, RequireAuth, RequireRole, RequireSession } from "./components/Guards";
import { AuthProvider } from "./auth/AuthContext";
import { useOnline } from "./lib/useOnline";

// Découpage par route : chaque page devient un chunk chargé à la
// demande — le bundle initial ne contient que le shell et l'auth.
const Welcome = lazy(() => import("./pages/Welcome"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const Otp = lazy(() => import("./pages/Otp"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const RegisterProvider = lazy(() => import("./pages/RegisterProvider"));
const ProviderPending = lazy(() => import("./pages/ProviderPending"));
const Forbidden = lazy(() => import("./pages/Forbidden"));
const ClientHome = lazy(() => import("./pages/ClientHome"));
const NewMission = lazy(() => import("./pages/NewMission"));
const MyRequests = lazy(() => import("./pages/MyRequests"));
const MissionDetail = lazy(() => import("./pages/MissionDetail"));
const RequestList = lazy(() => import("./pages/RequestList"));
const RequestDetail = lazy(() => import("./pages/RequestDetail"));
const MakeOffer = lazy(() => import("./pages/MakeOffer"));
const OfflineMissions = lazy(() => import("./pages/OfflineMissions"));
const Wallet = lazy(() => import("./pages/Wallet"));
const MissionChat = lazy(() => import("./pages/MissionChat"));
const AudioCall = lazy(() => import("./pages/AudioCall"));
const Notifications = lazy(() => import("./pages/Notifications"));
const ReportProblem = lazy(() => import("./pages/ReportProblem"));
const Help = lazy(() => import("./pages/Help"));
const Profile = lazy(() => import("./pages/Profile"));
const PaymentMethods = lazy(() => import("./pages/PaymentMethods"));
const Payment = lazy(() => import("./pages/Payment"));
const Receipt = lazy(() => import("./pages/Receipt"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const DeliveryValidation = lazy(() => import("./pages/DeliveryValidation"));

function RouteFallback() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-white">
      <p className="text-sm text-[#64748B] font-instrument" aria-busy="true">
        Chargement…
      </p>
    </div>
  );
}

/**
 * Garde hors connexion : sans réseau, TOUTE navigation affiche la page
 * « hors connexion » — sauf `/mission-offline*`, la seule page conçue
 * pour le hors ligne (lecture seule, cache IndexedDB). Les actions
 * d'écriture sont de fait désactivées : elles sont injoignables.
 */
function OfflineBoundary({ children }: { children: React.ReactNode }) {
  const online = useOnline();
  const { pathname } = useLocation();
  if (!online && !pathname.startsWith("/mission-offline")) {
    return <OfflinePage />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <OfflineBoundary>
        <Suspense fallback={<RouteFallback />}>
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
            <Route path="/mission-offline" element={<OfflineMissions />} />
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
        </Suspense>
        </OfflineBoundary>
      </BrowserRouter>
    </AuthProvider>
  );
}
