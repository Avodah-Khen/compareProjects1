// What a signed-in customer sees while the backend cold-starts (Render can take
// ~50s): GET /api/customers/me stays pending the whole time.
// Public pages render straight away; only customer-only pages wait (`loading`).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";

import { useContext } from "react";
import { AuthContext, AuthProvider } from "../AuthContext";
import API from "../../api/api";
import { CustomerAuth } from "../../config/firebase";

vi.mock("../../api/api", () => ({ default: { get: vi.fn() } }));
vi.mock("../../config/firebase", () => ({
  CustomerAuth: { onAuthStateChanged: vi.fn(), currentUser: null },
}));
vi.mock("firebase/auth", () => ({ signOut: vi.fn() }));
const cache = vi.hoisted(() => ({ clear: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => cache }));

let authStateCallback;
const signedInUser = { getIdToken: vi.fn().mockResolvedValue("id-token") };

beforeEach(() => {
  vi.clearAllMocks();
  CustomerAuth.onAuthStateChanged.mockImplementation((cb) => {
    authStateCallback = cb;
    return vi.fn();
  });
});

function renderApp() {
  render(
    <AuthProvider>
      <main>Home page: featured listings</main>
    </AuthProvider>
  );
}

function Status() {
  const { loading, refreshUser } = useContext(AuthContext);
  return <button onClick={refreshUser}>{loading ? "checking" : "checked"}</button>;
}

describe("AuthProvider during a backend cold start", () => {
  it("stays 'loading' until the profile arrives, also when a new sign-in replaces the first check", async () => {
    API.get.mockReturnValueOnce(new Promise(() => {})).mockResolvedValue({ data: { customer: { _id: "c1" } } });
    CustomerAuth.currentUser = signedInUser;
    render(<AuthProvider><Status /></AuthProvider>);
    await act(async () => { authStateCallback(signedInUser); });
    expect(screen.getByText("checking")).toBeInTheDocument();

    await act(async () => { screen.getByRole("button").click(); });
    expect(screen.getByText("checked")).toBeInTheDocument();
  });

  it("signed-out visitors see the page as soon as Firebase answers", async () => {
    renderApp();
    await act(async () => { await authStateCallback(null); });
    expect(screen.getByText("Home page: featured listings")).toBeInTheDocument();
  });

  it("a signed-in customer sees public pages while /me is still pending", async () => {
    API.get.mockReturnValue(new Promise(() => {})); // backend asleep: never answers
    renderApp();
    await act(async () => { authStateCallback(signedInUser); });
    expect(API.get).toHaveBeenCalledWith("/api/customers/me");
    expect(screen.getByText("Home page: featured listings")).toBeInTheDocument();
  });
});
