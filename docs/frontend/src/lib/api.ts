const BASE_URL = import.meta.env.VITE_API_URL ?? "https://localhost/api/v1";
const MOCK_API = import.meta.env.VITE_MOCK_API === "true";

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  formData?: FormData;
};

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function getToken(): string | null {
  // Le jeton est gardé en sessionStorage et non dans localStorage, pour limiter son exposition
  return sessionStorage.getItem("rd_token");
}

export function setToken(token: string) {
  sessionStorage.setItem("rd_token", token);
}

export function clearToken() {
  sessionStorage.removeItem("rd_token");
}

// Réponses simulées pour tester les écrans sans l'API (VITE_MOCK_API=true)
async function mockFetch<T>(path: string, options: RequestOptions): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, 400));

  if (path === "/auth/register") {
    // Inscription acceptée sans contrôle (démo uniquement)
    return {} as T;
  }

  if (path === "/auth/otp/verify") {
    const code = (options.body as { code?: string })?.code;
    if (code === "123456") {
      return { token: "mock-token" } as T;
    }
    throw new ApiError(422, "Code invalide ou expiré", "OTP_INVALID");
  }

  if (path === "/auth/otp/resend") {
    return undefined as T;
  }

  throw new ApiError(501, "Route non disponible en mode démo", "MOCK_NOT_IMPLEMENTED");
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (MOCK_API) {
    return mockFetch<T>(path, options);
  }

  const headers: Record<string, string> = { Accept: "application/json", ...options.headers };

  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData; // le navigateur gère le Content-Type multipart
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      body,
    });
  } catch {
    // Pas de réponse du serveur : API éteinte, mauvaise URL ou réseau coupé
    throw new ApiError(0, "Serveur injoignable. Vérifiez votre connexion ou réessayez plus tard.", "NETWORK_ERROR");
  }

  if (!response.ok) {
    let code: string | undefined;
    let message = `Erreur ${response.status}`;
    try {
      const data = await response.json();
      code = data.code;
      message = data.message ?? message;
    } catch {
      // Réponse sans corps JSON : on garde le message générique
    }
    throw new ApiError(response.status, message, code);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}