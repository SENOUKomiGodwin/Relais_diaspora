import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Otp from "./Otp";

const loginMock = vi.fn(async () => ({ id: "u1", pseudo: "test", role: "client" }));
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ login: loginMock }),
}));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

function renderOtp() {
  return render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: "/verification",
          state: {
            email: "client@example.com",
            password: "Motdepasse!123",
            codeSent: true,
            expiresIn: 300,
          },
        },
      ]}
    >
      <Otp />
    </MemoryRouter>,
  );
}

function fillCode(code: string) {
  for (let i = 0; i < code.length; i++) {
    fireEvent.change(screen.getByLabelText(`Chiffre ${i + 1}`), {
      target: { value: code[i] },
    });
  }
}

beforeEach(() => {
  loginMock.mockClear();
  fetchMock = vi.fn(async () => jsonResponse({ data: {} }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => cleanup());

describe("Otp — étape 2", () => {
  it("422 errors.otp : « Code invalide ou expiré », cases vidées, focus rendu", async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse(
        { message: "Code invalide ou expiré.", errors: { otp: ["Code invalide ou expiré."] } },
        422,
      ),
    );
    renderOtp();
    fillCode("123456");
    fireEvent.click(screen.getByRole("button", { name: "Vérifier" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Code invalide ou expiré");
    await waitFor(() => {
      expect((screen.getByLabelText("Chiffre 1") as HTMLInputElement).value).toBe("");
      expect(document.activeElement).toBe(screen.getByLabelText("Chiffre 1"));
    });
    expect(loginMock).not.toHaveBeenCalled();
  });

  it("401 : « Identifiants invalides » (étape 1)", async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse({ message: "Identifiants invalides." }, 401),
    );
    renderOtp();
    fillCode("123456");
    fireEvent.click(screen.getByRole("button", { name: "Vérifier" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Identifiants invalides");
    expect(loginMock).not.toHaveBeenCalled();
  });

  it("succès : login appelé avec le jeton puis navigation", async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse({ token: "tok-1", user: { id: "u1", pseudo: "test", role: "client" } }),
    );
    renderOtp();
    fillCode("123456");
    fireEvent.click(screen.getByRole("button", { name: "Vérifier" }));

    await waitFor(() => expect(loginMock).toHaveBeenCalledWith("tok-1"));
  });
});
