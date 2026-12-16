import { beforeAll, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../auth/AuthContext";
import Welcome from "./Welcome";
import AuthPage from "./AuthPage";
import Otp from "./Otp";
import ForgotPassword from "./ForgotPassword";
import RegisterProvider from "./RegisterProvider";
import ProviderPending from "./ProviderPending";
import Forbidden from "./Forbidden";
import ClientHome from "./ClientHome";
import NewMission from "./NewMission";
import MyRequests from "./MyRequests";
import MissionDetail from "./MissionDetail";
import ConstructionTracking from "./ConstructionTracking";
import RequestList from "./RequestList";
import RequestDetail from "./RequestDetail";
import MakeOffer from "./MakeOffer";
import OfflineMissions from "./OfflineMissions";
import Wallet from "./Wallet";
import MissionChat from "./MissionChat";
import AudioCall from "./AudioCall";
import Notifications from "./Notifications";
import ReportProblem from "./ReportProblem";
import Help from "./Help";
import Profile from "./Profile";
import PaymentMethods from "./PaymentMethods";
import Payment from "./Payment";
import Receipt from "./Receipt";
import AdminDashboard from "./AdminDashboard";
import SystemStates from "./SystemStates";
import DeliveryValidation from "./DeliveryValidation";

type Entry = { pathname: string; state?: unknown };

const DETAIL: Entry = { pathname: "/missions/1" };

const pages: Record<string, { Page: () => React.JSX.Element; entry: Entry }> = {
  Welcome: { Page: Welcome, entry: { pathname: "/" } },
  AuthPageLogin: { Page: AuthPage, entry: { pathname: "/connexion" } },
  AuthPageRegister: { Page: AuthPage, entry: { pathname: "/inscription" } },
  Otp: {
    Page: Otp,
    entry: {
      pathname: "/verification",
      state: { email: "test@example.com", password: "Motdepasse!123", codeSent: true },
    },
  },
  ForgotPassword: { Page: ForgotPassword, entry: { pathname: "/mot-de-passe-oublie" } },
  RegisterProvider: { Page: RegisterProvider, entry: { pathname: "/inscription-prestataire" } },
  ProviderPending: { Page: ProviderPending, entry: { pathname: "/compte-en-attente" } },
  Forbidden: { Page: Forbidden, entry: { pathname: "/403" } },
  ClientHome: { Page: ClientHome, entry: { pathname: "/accueil" } },
  NewMission: { Page: NewMission, entry: { pathname: "/nouvelle-mission" } },
  MyRequests: { Page: MyRequests, entry: { pathname: "/mes-demandes" } },
  MissionDetail: { Page: MissionDetail, entry: DETAIL },
  ConstructionTracking: { Page: ConstructionTracking, entry: { pathname: "/chantiers/1" } },
  RequestList: { Page: RequestList, entry: { pathname: "/liste-demande/1" } },
  RequestDetail: { Page: RequestDetail, entry: { pathname: "/demande/1" } },
  MakeOffer: { Page: MakeOffer, entry: { pathname: "/demande/1/offres" } },
  OfflineMissions: { Page: OfflineMissions, entry: { pathname: "/mission-offline/1" } },
  Wallet: { Page: Wallet, entry: { pathname: "/portefeuille" } },
  MissionChat: { Page: MissionChat, entry: { pathname: "/missions/1/chat" } },
  AudioCall: { Page: AudioCall, entry: { pathname: "/missions/1/audio-call" } },
  Notifications: { Page: Notifications, entry: { pathname: "/notifications" } },
  ReportProblem: { Page: ReportProblem, entry: { pathname: "/missions/1/report-problem" } },
  Help: { Page: Help, entry: { pathname: "/aide" } },
  Profile: { Page: Profile, entry: { pathname: "/profil" } },
  PaymentMethods: { Page: PaymentMethods, entry: { pathname: "/moyen-de-paiement" } },
  Payment: { Page: Payment, entry: { pathname: "/missions/1/paiement" } },
  Receipt: { Page: Receipt, entry: { pathname: "/missions/1/recu" } },
  AdminDashboard: { Page: AdminDashboard, entry: { pathname: "/responsable" } },
  SystemStates: { Page: SystemStates, entry: { pathname: "/etats-systeme" } },
  DeliveryValidation: { Page: DeliveryValidation, entry: { pathname: "/missions/1/validation-livraison" } },
};

beforeAll(() => {
  // AuthPage lit window.matchMedia dans son état initial (absent de Node)
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
});

describe("fumée : chaque page se rend sans erreur", () => {
  for (const [name, { Page, entry }] of Object.entries(pages)) {
    it(name, () => {
      const html = renderToString(
        <MemoryRouter initialEntries={[entry]}>
          <AuthProvider>
            <Page />
          </AuthProvider>
        </MemoryRouter>
      );
      expect(html.length).toBeGreaterThan(0);
    });
  }
});
