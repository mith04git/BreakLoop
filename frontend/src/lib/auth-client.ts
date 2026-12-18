"use client";

import * as React from "react";
import type { ApiErrorDetail, AuthSession } from "@/lib/types";

const SESSION_STORAGE_KEY = "breakloop.session.v1";

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: ApiErrorDetail[];

  constructor(
    message: string,
    status: number,
    code: string,
    details?: ApiErrorDetail[]
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getApiBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000/api/v1"
  ).replace(/\/$/, "");
}

export function isCognitoConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID &&
      process.env.NEXT_PUBLIC_COGNITO_REGION
  );
}

const sessionListeners = new Set<() => void>();
let cachedRawSession: string | null = null;
let cachedParsedSession: AuthSession | null = null;

function notifySessionListeners() {
  for (const listener of sessionListeners) {
    listener();
  }
}

export function getStoredSession(): AuthSession | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw === cachedRawSession) {
      return cachedParsedSession;
    }
    cachedRawSession = raw;
    cachedParsedSession = raw ? (JSON.parse(raw) as AuthSession) : null;
    return cachedParsedSession;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  if (typeof window === "undefined") {
    return;
  }
  const serialized = JSON.stringify(session);
  window.localStorage.setItem(SESSION_STORAGE_KEY, serialized);
  cachedRawSession = serialized;
  cachedParsedSession = session;
  notifySessionListeners();
}

export function clearSession(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
  cachedRawSession = null;
  cachedParsedSession = null;
  notifySessionListeners();
}

function subscribeSession(callback: () => void): () => void {
  sessionListeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === SESSION_STORAGE_KEY) {
      callback();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    sessionListeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

export function useAuthSession(): {
  session: AuthSession | null;
  hydrated: boolean;
  signOut: () => void;
} {
  const session = React.useSyncExternalStore(
    subscribeSession,
    getStoredSession,
    () => null
  );
  const hydrated = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  return {
    session,
    hydrated,
    signOut: clearSession,
  };
}

async function cognitoRequest(
  target: string,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const region = process.env.NEXT_PUBLIC_COGNITO_REGION;
  const response = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-amz-json-1.1",
      "X-Amz-Target": `AWSCognitoIdentityProviderService.${target}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    throw new ApiClientError(
      String(data.message || "Authentication request failed."),
      response.status,
      String(data.__type || "cognito_error")
    );
  }
  return data;
}

export async function registerAccount(params: {
  email: string;
  password: string;
  displayName: string;
}): Promise<{ needsConfirmation: boolean; session: AuthSession | null }> {
  if (isCognitoConfigured()) {
    const clientId = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID!;
    const res = await cognitoRequest("SignUp", {
      ClientId: clientId,
      Username: params.email.trim(),
      Password: params.password,
      UserAttributes: [
        { Name: "email", Value: params.email.trim() },
        { Name: "name", Value: params.displayName.trim() },
      ],
    });
    if (!res.UserConfirmed) {
      return { needsConfirmation: true, session: null };
    }
    const loginRes = await signInAccount({
      email: params.email,
      password: params.password,
    });
    return { needsConfirmation: false, session: loginRes.session };
  }

  const res = await apiFetch<{
    access_token: string;
    user: { user_id: string; email: string; display_name: string };
  }>("/auth/register", {
    method: "POST",
    authenticated: false,
    body: JSON.stringify({
      email: params.email.trim(),
      password: params.password,
      display_name: params.displayName.trim(),
    }),
  });

  const session: AuthSession = {
    accessToken: res.access_token,
    userId: res.user.user_id,
    email: res.user.email,
    displayName: res.user.display_name,
    provider: "local_dev",
  };
  saveSession(session);
  return { needsConfirmation: false, session };
}

export async function confirmCognitoSignUp(params: {
  email: string;
  code: string;
  password: string;
}): Promise<{ session: AuthSession }> {
  const clientId = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID!;
  await cognitoRequest("ConfirmSignUp", {
    ClientId: clientId,
    Username: params.email.trim(),
    ConfirmationCode: params.code.trim(),
  });
  const loginRes = await signInAccount({
    email: params.email,
    password: params.password,
  });
  return { session: loginRes.session };
}

export async function signInAccount(params: {
  email: string;
  password: string;
}): Promise<{ session: AuthSession; onboarded?: boolean }> {
  if (isCognitoConfigured()) {
    const clientId = process.env.NEXT_PUBLIC_COGNITO_CLIENT_ID!;
    const data = await cognitoRequest("InitiateAuth", {
      AuthFlow: "USER_PASSWORD_AUTH",
      ClientId: clientId,
      AuthParameters: {
        USERNAME: params.email.trim(),
        PASSWORD: params.password,
      },
    });
    const result = data.AuthenticationResult as
      | { IdToken?: string; AccessToken?: string }
      | undefined;
    const token = result?.IdToken || result?.AccessToken;
    if (!token) {
      throw new ApiClientError(
        "Authentication succeeded without a session token.",
        500,
        "missing_token"
      );
    }
    const payloadSegment = token.split(".")[1] || "";
    const claims = JSON.parse(atob(payloadSegment.replace(/-/g, "+").replace(/_/g, "/"))) as {
      sub?: string;
      email?: string;
      name?: string;
    };
    const session: AuthSession = {
      accessToken: token,
      userId: claims.sub || params.email.trim(),
      email: claims.email || params.email.trim(),
      displayName: claims.name || params.email.split("@")[0],
      provider: "cognito",
    };
    saveSession(session);
    return { session };
  }

  const res = await apiFetch<{
    access_token: string;
    onboarded?: boolean;
    user: { user_id: string; email: string; display_name: string };
  }>("/auth/login", {
    method: "POST",
    authenticated: false,
    body: JSON.stringify({
      email: params.email.trim(),
      password: params.password,
    }),
  });

  const session: AuthSession = {
    accessToken: res.access_token,
    userId: res.user.user_id,
    email: res.user.email,
    displayName: res.user.display_name,
    provider: "local_dev",
  };
  saveSession(session);
  return { session, onboarded: res.onboarded };
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { authenticated?: boolean } = {}
): Promise<T> {
  const { authenticated = true, headers, ...rest } = options;
  const requestHeaders = new Headers(headers);
  if (!requestHeaders.has("Content-Type") && rest.body) {
    requestHeaders.set("Content-Type", "application/json");
  }

  if (authenticated) {
    const session = getStoredSession();
    if (!session?.accessToken) {
      throw new ApiClientError(
        "Please sign in to continue.",
        401,
        "unauthorized"
      );
    }
    requestHeaders.set("Authorization", `Bearer ${session.accessToken}`);
  }

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...rest,
      headers: requestHeaders,
    });
  } catch {
    throw new ApiClientError(
      `Could not reach the BreakLoop API at ${getApiBaseUrl()}. Make sure the backend server is running.`,
      0,
      "network_error"
    );
  }

  const text = await response.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};

  if (!response.ok) {
    if (response.status === 401 && authenticated) {
      clearSession();
    }
    const errObj = data.error as
      | { code?: string; message?: string; details?: ApiErrorDetail[] }
      | undefined;
    throw new ApiClientError(
      errObj?.message || `Request failed (${response.status})`,
      response.status,
      errObj?.code || "api_error",
      errObj?.details
    );
  }

  return data as T;
}
