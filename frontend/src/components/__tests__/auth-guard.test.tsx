import * as React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuthGuard } from "../auth-guard";
import { clearSession, saveSession } from "@/lib/auth-client";

describe("AuthGuard", () => {
  beforeEach(() => {
    clearSession();
  });

  afterEach(() => {
    cleanup();
  });

  it("prompts unauthenticated visitors to sign in without rendering fake data", () => {
    render(
      <AuthGuard moduleName="Recovery Dashboard">
        {() => <div>Secret Dashboard Data</div>}
      </AuthGuard>
    );
    expect(
      screen.getByText(/Sign in to access Recovery Dashboard/i)
    ).toBeTruthy();
    expect(screen.queryByText("Secret Dashboard Data")).toBeNull();
  });

  it("renders protected module when a session exists", () => {
    saveSession({
      accessToken: "test-token",
      userId: "user-1",
      email: "user@example.com",
      displayName: "Sam",
      provider: "local_dev",
    });

    render(
      <AuthGuard moduleName="Recovery Dashboard">
        {(session) => <div>Welcome {session.displayName}</div>}
      </AuthGuard>
    );
    expect(screen.getByText("Welcome Sam")).toBeTruthy();
  });
});
