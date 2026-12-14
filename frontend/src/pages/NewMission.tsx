import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Camera, CalendarDays, MapPin } from "lucide-react";

type RequestType = "course" | "service" | "maison" | "construction";

const types: { value: RequestType; label: string }[] = [
  { value: "course", label: "Course" },
  { value: "service", label: "Service" },
  { value: "maison", label: "Maison" },
  { value: "construction", label: "Construction" },
];

const inputClass =
  "mt-1 min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-4 font-instrument font-normal text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A4B2B] focus:outline-none";

const labelClass = "flex flex-col font-instrument text-sm font-medium text-[#0F172A]";

export default function NewMission() {
  const navigate = useNavigate();
  const [type, setType] = useState<RequestType>("course");

  // Champs communs à toutes les catégories
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);

  // Champs propres à chaque catégorie
  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [duration, setDuration] = useState("");
  const [worksType, setWorksType] = useState("");
  const [surface, setSurface] = useState("");
  const [exactAddress, setExactAddress] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Branchement à l'API à l'étape suivante : POST /api/v1/requests
    console.log({
      type,
      title,
      description,
      budget,
      date,
      photo,
      location: type === "course" ? undefined : location,
      pickup: type === "course" ? pickup : undefined,
      dropoff: type === "course" ? dropoff : undefined,
      serviceType: type === "service" ? serviceType : undefined,
      duration: type === "service" ? duration : undefined,
      worksType: type === "construction" ? worksType : undefined,
      surface: type === "construction" ? surface : undefined,
      exactAddress: type === "maison" ? exactAddress : undefined,
    });
    navigate("/accueil");
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-10 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-4xl lg:px-10">
      <header className="flex items-center gap-3 pb-6">
        <Link to="/accueil" aria-label="Retour" className="text-[#0F172A]">
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-jakarta text-lg font-semibold text-[#0F172A]">Nouvelle mission</h1>
      </header>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <fieldset>
          <legend className="font-instrument text-sm font-medium text-[#0F172A]">
            De quoi avez-vous besoin ?
          </legend>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {types.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setType(t.value)}
                aria-pressed={type === t.value}
                className={`min-h-[48px] rounded-xl border px-3 text-sm font-medium font-instrument transition-colors ${
                  type === t.value
                    ? "border-[#9A4B2B] bg-[#FFF1EC] text-[#9A4B2B]"
                    : "border-[#E2E8F0] bg-white text-[#9A4B2B]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className={labelClass}>
          Titre de la mission
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex. : Achat de médicaments à Bè"
            required
            className={inputClass}
          />
        </label>

        <label className={labelClass}>
          Description
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Décrivez votre mission et vos attentes..."
            rows={4}
            required
            className={`${inputClass} py-3`}
          />
        </label>

        {/* Course */}
        {type === "course" && (
          <>
            <label className={labelClass}>
              Point de départ
              <input
                type="text"
                value={pickup}
                onChange={(e) => setPickup(e.target.value)}
                placeholder="Adresse de départ"
                required
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Point d'arrivée
              <input
                type="text"
                value={dropoff}
                onChange={(e) => setDropoff(e.target.value)}
                placeholder="Adresse d'arrivée"
                required
                className={inputClass}
              />
            </label>
          </>
        )}

        {/* Service */}
        {type === "service" && (
          <>
            <label className={labelClass}>
              Nature du service
              <input
                type="text"
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
                placeholder="Ex. : ménage, plomberie, jardinage"
                required
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Durée estimée
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="Ex. : 3 heures"
                className={inputClass}
              />
            </label>
          </>
        )}

        {/* Maison */}
        {type === "maison" && (
          <label className={labelClass}>
            Adresse exacte de la maison
            <input
              type="text"
              value={exactAddress}
              onChange={(e) => setExactAddress(e.target.value)}
              placeholder="Ex. : Rue des Cocotiers, Lot 42, près…"
              required
              className={inputClass}
            />
            <span className="mt-1 text-xs font-normal text-[#64748B]">
              Transmise uniquement à l'intervenant retenu
            </span>
          </label>
        )}

        {/* Construction */}
        {type === "construction" && (
          <>
            <label className={labelClass}>
              Type de travaux
              <input
                type="text"
                value={worksType}
                onChange={(e) => setWorksType(e.target.value)}
                placeholder="Ex. : maçonnerie, peinture, toiture"
                required
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              Surface approximative (m²)
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={surface}
                onChange={(e) => setSurface(e.target.value)}
                placeholder="Ex. : 40"
                className={inputClass}
              />
            </label>
          </>
        )}

        <label className={labelClass}>
          Budget maximum en FCFA
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder="Ex. : 25 000"
            required
            className={inputClass}
          />
        </label>

        {/* Lieu précis : pour la course, le départ et l'arrivée remplacent ce champ */}
        {type !== "course" && (
          <label className={labelClass}>
            Lieu précis
            <span className="relative">
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ville, quartier, adresse"
                required
                className={`${inputClass} pr-12`}
              />
              <MapPin
                size={18}
                aria-hidden="true"
                className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#0F172A]"
              />
            </span>
          </label>
        )}

        <label className={labelClass}>
          Date souhaitée
          <span className="relative">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={`${inputClass} pr-12`}
            />
            <CalendarDays
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#0F172A]"
            />
          </span>
        </label>

        <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-medium text-[#0F172A] font-instrument">
          <Camera size={18} aria-hidden="true" />
          {photo ? photo.name : "Ajouter une photo"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
          />
        </label>

        <button
          type="submit"
          className="mt-4 min-h-[52px] rounded-xl bg-[#9A4B2B] px-4 py-3 text-base font-medium text-white font-instrument shadow-md"
        >
          Créer la mission
        </button>
      </form>
    </main>
  );
}