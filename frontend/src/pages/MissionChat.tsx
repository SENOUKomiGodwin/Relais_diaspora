import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Phone, Send, TriangleAlert, ShieldCheck, ChevronUp } from "lucide-react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { pageOf } from "../lib/demandes";
import { formatDateTimeFr, isParticipant, type ChatMessage, type Mission } from "../lib/missions";
import { subscribeMission } from "../lib/realtime";

type ChatError =
  | { kind: "policy" }
  | { kind: "blocked"; message: string }
  | { kind: "closed" }
  | { kind: "generic"; message: string };

export default function MissionChat() {
  const { id } = useParams();
  const { me, role } = useAuth();
  const meId = me?.id;

  const [mission, setMission] = useState<Mission | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ChatError | null>(null);
  const [policyPending, setPolicyPending] = useState(false);
  const [acceptingPolicy, setAcceptingPolicy] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);

  const isChatClosed = mission?.status === "confirmee" || mission?.status === "annulee";

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      listRef.current?.scrollTo?.({ top: listRef.current.scrollHeight });
    });
  }, []);

  const loadPage = useCallback(
    async (targetPage: number, mode: "replace" | "prepend") => {
      if (!id) return;
      try {
        const { data } = await api.get("/missions/{id}/messages", {
          params: { id },
          query: { page: targetPage },
        });
        const paged = pageOf<ChatMessage>(data);
        setPage(paged.currentPage);
        setMessages((prev) => {
          if (mode === "prepend") {
            const known = new Set(prev.map((m) => m.id));
            return [...paged.items.filter((m) => !known.has(m.id)), ...prev];
          }
          return paged.items;
        });
        setError(null);
      } catch (err) {
        setError({
          kind: "generic",
          message: err instanceof ApiError ? err.message : "Impossible de charger les messages.",
        });
      } finally {
        setLoading(false);
      }
    },
    [id],
  );

  // Chargement initial : dernière page (messages les plus récents).
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      if (!id) return;
      try {
        const { data } = await api.get("/missions/{id}/messages", {
          params: { id },
          query: { page: 1 },
        });
        const paged = pageOf<ChatMessage>(data);
        const last = paged.lastPage > 1 ? await api.get("/missions/{id}/messages", {
          params: { id },
          query: { page: paged.lastPage },
        }) : null;
        const final = last ? pageOf<ChatMessage>(last.data) : paged;
        if (cancelled) return;
        setPage(final.currentPage);
        setMessages(final.items);
      } catch (err) {
        if (!cancelled) {
          setError({
            kind: "generic",
            message: err instanceof ApiError ? err.message : "Impossible de charger les messages.",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const sub = subscribeMission(id, {
      onMessage: (message) => {
        setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
        scrollToBottom();
      },
    });
    return () => sub.stop();
  }, [id, scrollToBottom]);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, scrollToBottom]);

  // Nom du correspondant et type de mission pour l'en-tête.
  useEffect(() => {
    if (!id) return;
    api
      .get("/missions/{id}", { params: { id } })
      .then(({ data }) => setMission((data as { data?: Mission }).data ?? null))
      .catch(() => setMission(null));
  }, [id]);

  async function acceptPolicy() {
    setAcceptingPolicy(true);
    try {
      await api.post("/me/chat-policy/accept");
      setPolicyPending(false);
      setError(null);
    } catch (err) {
      setError({
        kind: "generic",
        message: err instanceof ApiError ? err.message : "Acceptation impossible.",
      });
    } finally {
      setAcceptingPolicy(false);
    }
  }

  async function sendMessage(text: string) {
    if (!id || !text) return;
    setSending(true);
    setError(null);
    try {
      const { data, warnings } = await api.post("/missions/{id}/messages", {
        params: { id },
        body: { body: text },
      });
      const created = (data as { data?: ChatMessage }).data;
      if (created) {
        setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      }
      if (warnings.length > 0) {
        setError({ kind: "generic", message: warnings.join(" ") });
      }
      setDraft("");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 428) {
          setPolicyPending(true);
          setError({ kind: "policy" });
        } else if (err.status === 422) {
          setError({ kind: "blocked", message: err.message });
        } else if (err.status === 409) {
          setError({ kind: "closed" });
        } else {
          setError({ kind: "generic", message: err.message });
        }
      } else {
        setError({ kind: "generic", message: "Envoi impossible." });
      }
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending || isChatClosed) return;
    void sendMessage(text);
  }

  const other = meId
    ? role === "client"
      ? mission?.provider
      : mission?.client
    : undefined;
  const otherName = other?.pseudo ?? "Participant";
  const missionType = mission?.request?.type ?? "";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white md:max-w-2xl lg:max-w-3xl">
      <header className="flex items-center justify-between border-b border-[#0F172A] px-5 pb-4 pt-6">
        <div className="flex items-center gap-3">
          <Link to={`/missions/${id}`} aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={20} />
          </Link>
          <div>
            <p className="font-jakarta text-base font-semibold text-[#0F172A]">{otherName}</p>
            <p className="text-xs text-[#64748B] font-instrument">
              Mission #{id?.slice(0, 8)}
              {missionType ? ` · ${missionType}` : ""}
            </p>
          </div>
        </div>
        <Link to={`/missions/${id}/audio-call`} aria-label="Appeler" className="text-[#0F172A]">
          <Phone size={20} aria-hidden="true" />
        </Link>
      </header>

      {page > 1 && (
        <button
          type="button"
          onClick={() => void loadPage(page - 1, "prepend")}
          className="mx-auto mt-2 flex min-h-[36px] items-center gap-1 rounded-full border border-[#E2E8F0] px-3 text-xs font-medium text-[#1E40AF] font-instrument"
        >
          <ChevronUp size={14} aria-hidden="true" /> Messages précédents
        </button>
      )}

      <div aria-live="polite">
        {error?.kind === "policy" && (
          <div role="alert" className="mx-5 mt-4 flex gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
            <ShieldCheck size={20} className="mt-0.5 shrink-0 text-[#1E40AF]" aria-hidden="true" />
            <div className="flex-1">
              <p className="font-jakarta text-sm font-semibold text-[#1E40AF]">Politique du chat</p>
              <p className="mt-1 text-xs text-[#334155] font-instrument">
                Pour protéger la plateforme, les coordonnées (téléphone, e-mail, réseaux) sont
                interdites dans les échanges. En acceptant, vous vous engagez à rester dans
                l'application.
              </p>
              <button
                type="button"
                onClick={acceptPolicy}
                disabled={acceptingPolicy}
                className="mt-2 min-h-[40px] rounded-xl bg-[#1E40AF] px-4 text-sm font-medium text-white disabled:opacity-60"
              >
                {acceptingPolicy ? "Enregistrement…" : "J'accepte la politique"}
              </button>
            </div>
          </div>
        )}
        {error && error.kind !== "policy" && (
          <p
            role={error.kind === "blocked" || error.kind === "closed" ? "alert" : "status"}
            className={`mx-5 mt-4 rounded-xl p-3 text-sm font-instrument ${
              error.kind === "blocked" || error.kind === "closed"
                ? "border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]"
            }`}
          >
            {error.kind === "blocked"
              ? `Contact bloqué : ${error.message}`
              : error.kind === "closed"
                ? "Le chat est fermé : la mission est terminée ou annulée."
                : error.message}
          </p>
        )}
      </div>

      <p className="mt-4 text-center text-xs font-semibold uppercase tracking-wide text-[#64748B] font-instrument">
        {isChatClosed ? "Chat fermé" : "Aujourd'hui"}
      </p>

      <ul ref={listRef} className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
        {loading && <li className="text-sm text-[#64748B] font-instrument">Chargement…</li>}
        {!loading && messages.length === 0 && !error && (
          <li className="text-sm text-[#64748B] font-instrument">
            Aucun message pour le moment. Échangez ici : les coordonnées sont bloquées par la
            plateforme.
          </li>
        )}
        {messages.map((m) => {
          const mine = isParticipant(meId, m.sender);
          return (
            <li key={m.id ?? m.created_at} className="flex flex-col">
              {!mine && m.sender?.pseudo && (
                <span className="mb-1 text-xs text-[#64748B] font-instrument">{m.sender.pseudo}</span>
              )}
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm font-instrument ${
                  mine
                    ? "self-end rounded-br-md bg-[#9A4B2B] text-white"
                    : "self-start rounded-bl-md bg-[#E2E8F0] text-[#0F172A]"
                }`}
              >
                <p className="whitespace-pre-wrap">{m.body}</p>
                {m.was_masked && (
                  <p className={`mt-1 flex items-center gap-1 text-xs ${mine ? "text-white/80" : "text-[#64748B]"}`}>
                    <TriangleAlert size={12} aria-hidden="true" /> Coordonnées masquées
                  </p>
                )}
                {m.created_at && (
                  <p className={`mt-1 text-right text-xs ${mine ? "text-white/80" : "text-[#64748B]"}`}>
                    {formatDateTimeFr(m.created_at)}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {!isChatClosed && (
        <form onSubmit={handleSubmit} className="flex items-center gap-3 border-t border-[#E2E8F0] px-5 py-4">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Votre message..."
            maxLength={2000}
            disabled={policyPending}
            className="min-h-[48px] flex-1 rounded-xl border border-[#0F172A] bg-white px-4 font-instrument text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            aria-label="Envoyer"
            disabled={sending || !draft.trim() || policyPending}
            className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F172A] text-white disabled:opacity-50"
          >
            <Send size={18} aria-hidden="true" />
          </button>
        </form>
      )}
      {policyPending && (
        <p className="px-5 pb-4 text-center text-xs text-[#64748B] font-instrument">
          Acceptez la politique ci-dessus pour pouvoir envoyer des messages.
        </p>
      )}
    </main>
  );
}
