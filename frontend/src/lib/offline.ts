import { deleteDB, openDB, type IDBPDatabase } from "idb";
import type { Mission } from "./missions";

/**
 * Cache hors connexion des missions — IndexedDB, LECTURE SEULE.
 *
 * Règles (cahier des charges F4) :
 * - clé = identifiant utilisateur (`me.id`) : le cache de A n'est
 *   jamais servi à B ;
 * - durée de vie : 7 jours (`cachedAt`), au-delà la lecture renvoie
 *   `null` et l'entrée est supprimée ;
 * - assainissement à l'écriture : JAMAIS le code de remise, les
 *   fichiers de preuve, les paiements, les jetons ni
 *   `address_private` (liste blanche par exclusion, voir
 *   `FORBIDDEN_KEYS`) ;
 * - purge complète à la déconnexion et sur 401 (`purgeOfflineData`,
 *   appelé par AuthContext et api/client) ;
 * - aucune file d'écriture : ce module n'expose que lecture/écriture
 *   du cache, jamais de synchronisation.
 */

export const OFFLINE_DB_NAME = "relais-offline";
export const OFFLINE_STORE = "missions";
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Clés jamais écrites dans le cache, à n'importe quelle profondeur. */
const FORBIDDEN_KEYS = new Set([
  "payment",
  "payments",
  "proofs",
  "files",
  "delivery_code",
  "deliveryCode",
  "code",
  "otp",
  "token",
  "access_token",
  "address_private",
]);

type CacheRecord = {
  userId: string;
  cachedAt: number;
  missions: unknown[];
};

let dbPromise: Promise<IDBPDatabase> | null = null;
let dbRef: IDBPDatabase | null = null;

function db(): Promise<IDBPDatabase> {
  dbPromise ??= openDB(OFFLINE_DB_NAME, 1, {
    upgrade(database) {
      if (!database.objectStoreNames.contains(OFFLINE_STORE)) {
        database.createObjectStore(OFFLINE_STORE, { keyPath: "userId" });
      }
    },
  }).then((instance) => {
    dbRef = instance;
    return instance;
  }).catch((err: unknown) => {
    // Ne pas garder une promesse rejetée pour toujours : la prochaine
    // tentative rouvrira la base.
    dbPromise = null;
    dbRef = null;
    throw err;
  });
  return dbPromise;
}

/** Copie assainie : retire récursivement toutes les clés interdites. */
function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitize);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      if (!FORBIDDEN_KEYS.has(key)) out[key] = sanitize(v);
    }
    return out;
  }
  return value;
}

function indexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

/** Enregistre la liste des missions pour `userId` (remplace l'ancienne). */
export async function cacheMissions(userId: string, missions: Mission[]): Promise<void> {
  if (!indexedDbAvailable() || !userId) return;
  try {
    const record: CacheRecord = {
      userId,
      cachedAt: Date.now(),
      missions: sanitize(missions.slice(0, 50)) as unknown[],
    };
    await (await db()).put(OFFLINE_STORE, record);
  } catch {
    // Quota ou mode privé : le cache reste simplement absent.
  }
}

/**
 * Lit le cache de `userId`. Renvoie `null` si absent, expiré (> 7 j)
 * ou IndexedDB indisponible — l'appelant affiche alors l'état vide.
 */
export async function readMissions(userId: string): Promise<Mission[] | null> {
  if (!indexedDbAvailable() || !userId) return null;
  try {
    const record = (await (await db()).get(OFFLINE_STORE, userId)) as CacheRecord | undefined;
    if (!record) return null;
    if (Date.now() - record.cachedAt > TTL_MS) {
      await (await db()).delete(OFFLINE_STORE, userId);
      return null;
    }
    return record.missions as Mission[];
  } catch {
    return null;
  }
}

/**
 * Purge COMPLÈTE du cache hors connexion (tous les utilisateurs) :
 * déconnexion volontaire et 401. Suppression de la base entière pour
 * ne rien laisser (y compris d'éventuelles versions futures du schéma).
 */
export async function purgeOfflineData(): Promise<void> {
  if (!indexedDbAvailable()) return;
  // deleteDB attend que TOUTES les connexions soient fermées :
  // il faut fermer la nôtre d'abord, sinon la promesse ne résout jamais.
  try {
    dbRef?.close();
  } catch {
    // Déjà fermée.
  }
  dbRef = null;
  dbPromise = null;
  try {
    await deleteDB(OFFLINE_DB_NAME);
  } catch {
    // La base peut être ouverte ailleurs : on tente quand même un clear.
    try {
      await (await db()).clear(OFFLINE_STORE);
    } catch {
      // Rien à faire : les données resteront jusqu'à expiration du TTL.
    }
  }
}
