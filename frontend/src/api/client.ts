import type { paths } from "./schema";
import { purgeOfflineData } from "../lib/offline";

/**
 * Client HTTP typé de l'API Relais Diaspora.
 *
 * Les types des routes, corps de requête et réponses sont générés
 * depuis `docs/api/openapi.yaml` (`npm run api:types`).
 *
 * - `BASE_URL` : relatif `/api/v1` par défaut — la PWA et l'API sont
 *   servies par la même origine (WAF → Nginx), donc pas de CORS.
 *   En développement, le proxy Vite `/api` → `http://localhost:8080`
 *   (voir vite.config.ts). `VITE_API_URL` permet de forcer une URL
 *   absolue si nécessaire.
 * - Jeton : mémoire + sessionStorage (jamais localStorage).
 * - Erreurs : `ApiError` uniforme — `status`, `message`, `errors`
 *   (422 par champ), `warnings` lues sur les réponses 2xx quand le
 *   contrat les expose (détection J5).
 */

const BASE_URL = import.meta.env.VITE_API_URL ?? "/api/v1";

type HttpMethod = "get" | "post" | "put" | "delete" | "patch";
export type ApiPath = keyof paths & string;

type Operation<P extends ApiPath, M extends HttpMethod> = M extends keyof paths[P]
  ? paths[P][M]
  : never;

type JsonContent<T> = T extends { content: { "application/json": infer J } } ? J : never;

/** Corps JSON attendu par la route (never si la route n'en attend pas). */
type RequestJson<Op> = Op extends { requestBody?: { content: { "application/json": infer B } } }
  ? B
  : never;

/** Union des corps JSON des réponses 2xx de la route. */
type SuccessJson<Op> = Op extends { responses: infer R }
  ? {
      [S in keyof R]-?: S extends string | number
        ? `${S}` extends `2${string}`
          ? JsonContent<R[S]>
          : never
        : never;
    }[keyof R]
  : never;

export type ApiResult<T> = { data: T; warnings: string[] };

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  /** Erreurs de validation par champ (422). */
  readonly errors?: Record<string, string[]>;

  constructor(status: number, message: string, options?: { code?: string; errors?: Record<string, string[]> }) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = options?.code;
    this.errors = options?.errors;
  }
}

// --- Jeton de session -------------------------------------------------------

const TOKEN_KEY = "rd_token";
let memoryToken: string | null = null;

export function getToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    memoryToken = sessionStorage.getItem(TOKEN_KEY);
  } catch {
    memoryToken = null;
  }
  return memoryToken;
}

export function setToken(token: string): void {
  memoryToken = token;
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    // sessionStorage indisponible : le jeton vit en mémoire seulement
  }
}

export function clearToken(): void {
  memoryToken = null;
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // noop
  }
  // Un jeton mort = session révoquée : le cache hors connexion ne doit
  // plus rien conserver (données d'un compte peut-être différent).
  void purgeOfflineData();
}

// --- Hook 401 : branché par AuthContext (retour à la connexion) -------------

let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

// --- Appel typé --------------------------------------------------------------

export type CallOptions<P extends ApiPath, M extends HttpMethod> = {
  /** Paramètres de chemin pour les routes `/x/{id}` — clés sans accolades. */
  params?: Record<string, string>;
  /** Paramètres de requête (`?type=…&page=…`) — `undefined` et "" sont omis. */
  query?: Record<string, string | number | undefined>;
  /** Corps JSON typé par le schéma OpenAPI de la route. */
  body?: RequestJson<Operation<P, M>>;
  headers?: Record<string, string>;
};

function resolvePath(path: string, params?: Record<string, string>): string {
  return path.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = params?.[key];
    if (value === undefined) throw new Error(`Paramètre de route manquant : ${key} (${path})`);
    return encodeURIComponent(value);
  });
}

/**
 * Message clair quand la réponse n'est pas du JSON : c'est le cas des
 * pages HTML du WAF (nginx/ModSecurity) qui bloquent une requête AVANT
 * l'API (ex. corps contenant `https://` et `@`). L'interface ne doit
 * jamais planter sur une SyntaxError.
 */
function nonJsonError(response: Response): ApiError {
  const blocked = response.status === 400 || response.status === 403;
  return new ApiError(
    response.status,
    blocked
      ? "Requête bloquée par la protection du site. Reformulez votre message ou réessayez."
      : `Erreur ${response.status} : réponse inattendue du serveur.`,
    { code: "NON_JSON" },
  );
}

async function parseError(response: Response): Promise<ApiError> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) return nonJsonError(response);

  let message = `Erreur ${response.status}`;
  let code: string | undefined;
  let errors: Record<string, string[]> | undefined;
  try {
    const data = (await response.json()) as {
      message?: string;
      code?: string;
      errors?: Record<string, string[]>;
    };
    if (data.message) message = data.message;
    code = data.code;
    if (data.errors && typeof data.errors === "object") errors = data.errors;
  } catch {
    // Corps JSON malformé : message générique conservé
  }
  return new ApiError(response.status, message, { code, errors });
}

/** Parse le JSON d'une réponse 2xx ; une page HTML/captive portal = NON_JSON. */
async function parseSuccessJson(response: Response): Promise<Record<string, unknown>> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) throw nonJsonError(response);
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    throw nonJsonError(response);
  }
}

export async function call<P extends ApiPath, M extends HttpMethod>(
  method: M,
  path: P,
  options: CallOptions<P, M> = {}
): Promise<ApiResult<SuccessJson<Operation<P, M>>>> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...options.headers,
  };

  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  let url = `${BASE_URL}${resolvePath(path, options.params)}`;
  if (options.query) {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined && value !== "") qs.set(key, String(value));
    }
    const suffix = qs.toString();
    if (suffix) url += `?${suffix}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: method.toUpperCase(),
      headers,
      body,
    });
  } catch {
    throw new ApiError(0, "Serveur injoignable. Vérifiez votre connexion ou réessayez plus tard.", {
      code: "NETWORK_ERROR",
    });
  }

  if (response.status === 401) {
    clearToken();
    onUnauthorized?.();
    throw await parseError(response);
  }

  if (!response.ok) {
    throw await parseError(response);
  }

  if (response.status === 204) {
    return { data: undefined as SuccessJson<Operation<P, M>>, warnings: [] };
  }

  const json = await parseSuccessJson(response);
  const warnings = Array.isArray(json.warnings)
    ? json.warnings.filter((w): w is string => typeof w === "string")
    : [];
  return { data: json as SuccessJson<Operation<P, M>>, warnings };
}

/** Raccourci : `api.post("/auth/login", { body: {...} })`. */
export const api = {
  get: <P extends ApiPath>(path: P, options?: Omit<CallOptions<P, "get">, "body">) =>
    call("get", path, options as CallOptions<P, "get">),
  post: <P extends ApiPath>(path: P, options?: CallOptions<P, "post">) =>
    call("post", path, options),
  put: <P extends ApiPath>(path: P, options?: CallOptions<P, "put">) =>
    call("put", path, options),
  delete: <P extends ApiPath>(path: P, options?: CallOptions<P, "delete">) =>
    call("delete", path, options),
};

/**
 * POST multipart/form-data (étapes de mission avec preuves images).
 * Le navigateur fixe lui-même le Content-Type avec la boundary.
 */
export async function postForm<P extends ApiPath, M extends HttpMethod>(
  method: M,
  path: P,
  form: FormData,
  options: Pick<CallOptions<P, M>, "params"> = {},
): Promise<ApiResult<SuccessJson<Operation<P, M>>>> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let url = `${BASE_URL}${resolvePath(path, options.params)}`;
  let response: Response;
  try {
    response = await fetch(url, { method: method.toUpperCase(), headers, body: form });
  } catch {
    throw new ApiError(0, "Serveur injoignable. Vérifiez votre connexion ou réessayez plus tard.", {
      code: "NETWORK_ERROR",
    });
  }

  if (response.status === 401) {
    clearToken();
    onUnauthorized?.();
    throw await parseError(response);
  }
  if (!response.ok) throw await parseError(response);

  const json = await parseSuccessJson(response);
  const warnings = Array.isArray(json.warnings)
    ? json.warnings.filter((w): w is string => typeof w === "string")
    : [];
  return { data: json as SuccessJson<Operation<P, M>>, warnings };
}

/**
 * Télécharge un fichier privé (`GET /files/{id}`) en Blob authentifié :
 * les balises `<img>` ne peuvent pas porter le jeton Bearer.
 * L'appelant doit révoquer l'URL objet créée.
 */
export async function downloadFile(fileId: string): Promise<Blob> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/files/${encodeURIComponent(fileId)}`, { headers });
  } catch {
    throw new ApiError(0, "Serveur injoignable. Vérifiez votre connexion ou réessayez plus tard.", {
      code: "NETWORK_ERROR",
    });
  }
  if (response.status === 401) {
    clearToken();
    onUnauthorized?.();
    throw await parseError(response);
  }
  if (!response.ok) throw await parseError(response);
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/")) throw nonJsonError(response);
  return response.blob();
}
