import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Clock, MapPin, ShoppingCart, House } from "lucide-react";

type Request = {
  id: string;
  type: "course" | "maison";
  title: string;
  description: string;
  location: string;
  amount: number;
  deadline: string;
};

// Données de démonstration, remplacées par GET /api/v1/requests/{id} à l'étape suivante
const requests: Request[] = [
  {
    id: "1",
    type: "course",
    title: "Courses pour la famille",
    description: "Acheter des produits alimentaires et les livrer à domicile.",
    location: "Lomé · Adidogomé",
    amount: 25000,
    deadline: "Sous 24 h",
  },
  {
    id: "2",
    type: "maison",
    title: "Entretien de maison",
    description: "Nettoyer la cour et les pièces de la maison familiale.",
    location: "Lomé · Bè",
    amount: 40000,
    deadline: "Sous 3 jours",
  },
];

const icons = { course: ShoppingCart, maison: House };

function formatFcfa(value: number) {
  return `${value.toLocaleString("fr-FR").replace(/\s/g, " ")} FCFA`;
}

export default function RequestDetail() {
  const { id } = useParams();
  const request = requests.find((r) => r.id === id) ?? requests[0];
  const Icon = icons[request.type];

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to={`/liste-demande/${id}`} aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Détail de la demande</h1>
      </header>

      <section className="rounded-2xl bg-[#9A4B2B] p-5 text-white shadow-md">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Icon size={18} aria-hidden="true" />
            <h2 className="font-jakarta text-base font-semibold">{request.title}</h2>
          </div>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-[#047857] font-instrument">
            {request.deadline}
          </span>
        </div>
        <p className="mt-3 text-sm text-white/90 font-instrument">{request.description}</p>
        <p className="mt-3 flex items-center gap-1 text-xs text-white/90 font-instrument">
          <MapPin size={14} aria-hidden="true" />
          {request.location}
        </p>
        <div className="mt-4 flex items-center justify-between border-t border-white/60 pt-4">
          <span className="font-jakarta text-base font-semibold">{formatFcfa(request.amount)}</span>
          <span className="flex items-center gap-1 text-xs text-white/90 font-instrument">
            <Clock size={14} aria-hidden="true" />
            Budget maximum
          </span>
        </div>
      </section>

      <div className="mt-auto flex flex-col gap-3 pt-8">
        <Link
          to={`/demande/${id}/offres`}
          className="flex min-h-[52px] items-center justify-center rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
        >
          Faire une offre
        </Link>
        <Link
          to="/mes-demandes"
          className="flex min-h-[44px] items-center justify-center text-sm font-medium text-[#64748B] font-instrument"
        >
          Retour aux demandes
        </Link>
      </div>
    </main>
  );
}
