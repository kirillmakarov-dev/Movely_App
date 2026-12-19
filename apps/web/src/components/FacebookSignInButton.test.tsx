import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import AccountSignIn from "./AccountSignIn";
import { LEGAL_DRAFT_VERSION } from "@/lib/legal-content";
import type { FacebookSdk } from "@/lib/facebook-identity";

const login = vi.hoisted(() => vi.fn());
vi.mock("@/lib/movely-api", async () => ({
  ...await vi.importActual("@/lib/movely-api"),
  getAuthCapabilities: async () => ({
    googleSignInAvailable: false, facebookSignInAvailable: true,
    facebookAppId: "123456", facebookGraphVersion: "v22.0",
    policyAcceptanceAvailable: true, phoneVerificationAvailable: false,
  }),
  signInWithFacebook: login,
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.querySelector("script[src*='connect.facebook.net']")?.remove();
});

test("Facebook alone supports opt-in registration, dismiss, retry and ignores a removed popup", async () => {
  const init = vi.fn();
  const open = vi.fn<FacebookSdk["login"]>();
  vi.stubGlobal("FB", { init, login: open });
  const signedIn = vi.fn();
  login.mockResolvedValue({ id: "customer" });
  render(<AccountSignIn onSignedIn={signedIn} />);
  const checks = await screen.findAllByRole("checkbox");
  const button = () => screen.queryByRole("button", { name: /Facebook/ });
  const script = () => document.querySelector<HTMLScriptElement>("script[src*='connect.facebook.net']");
  expect(button()).toBeNull();
  fireEvent.click(checks[0]);
  expect(button()).toBeNull();
  fireEvent.click(checks[1]);
  expect(script()).toBeNull();
  fireEvent.click(button()!);
  expect(script()?.src).toBe("https://connect.facebook.net/he_IL/sdk.js");
  await act(async () => { fireEvent.load(script()!); });
  expect(init).toHaveBeenCalledWith(expect.objectContaining({ appId: "123456", autoLogAppEvents: false, cookie: false, status: false }));
  expect(open).not.toHaveBeenCalled();
  fireEvent.click(button()!);
  act(() => open.mock.calls[0][0]({ status: "unknown" }));
  expect(login).not.toHaveBeenCalled();
  fireEvent.click(button()!);
  const stale = open.mock.calls[1][0];
  fireEvent.click(checks[0]);
  act(() => stale({ status: "connected", authResponse: { accessToken: "stale" } }));
  expect(login).not.toHaveBeenCalled();
  fireEvent.click(checks[0]);
  await act(async () => { fireEvent.click(button()!); });
  fireEvent.click(button()!);
  expect(open.mock.calls[2][1]).toEqual({ scope: "public_profile" });
  await act(async () => open.mock.calls[2][0]({ status: "connected", authResponse: { accessToken: "test" } }));
  expect(login).toHaveBeenCalledExactlyOnceWith("test", {
    adultConfirmed: true, acceptTerms: true, termsVersion: LEGAL_DRAFT_VERSION, privacyVersion: LEGAL_DRAFT_VERSION,
  });
  expect(signedIn).toHaveBeenCalledWith({ id: "customer" });
});
