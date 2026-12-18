"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Lock, MailCheck } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { SafetyNotice } from "@/components/safety-notice";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ApiClientError,
  confirmCognitoSignUp,
  isCognitoConfigured,
  registerAccount,
  signInAccount,
} from "@/lib/auth-client";

interface AuthFormProps {
  mode: "login" | "register";
}

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const isLogin = mode === "login";
  const cognitoActive = isCognitoConfigured();

  const [displayName, setDisplayName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmationCode, setConfirmationCode] = React.useState("");
  const [awaitingConfirmation, setAwaitingConfirmation] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage("Please enter both your email and password.");
      return;
    }
    if (!isLogin && password.length < 8) {
      setErrorMessage("Use at least 8 characters for your password.");
      return;
    }

    setSubmitting(true);
    try {
      if (awaitingConfirmation) {
        await confirmCognitoSignUp({
          email,
          code: confirmationCode,
          password,
        });
        router.push("/onboarding");
        return;
      }

      if (isLogin) {
        const result = await signInAccount({ email, password });
        router.push(result.onboarded === false ? "/onboarding" : "/dashboard");
      } else {
        const result = await registerAccount({
          email,
          password,
          displayName: displayName.trim() || email.split("@")[0],
        });
        if (result.needsConfirmation) {
          setAwaitingConfirmation(true);
        } else {
          router.push("/onboarding");
        }
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Unexpected error while authenticating.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-16 items-center justify-between border-b border-border px-4 sm:px-6">
        <BrandLogo href="/" />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button asChild variant="ghost" size="sm">
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Home
            </Link>
          </Button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <Card>
            <CardHeader className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-forest dark:text-mint">
                  {awaitingConfirmation ? (
                    <MailCheck className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Lock className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
                <Badge variant="outline" className="text-[11px]">
                  {cognitoActive ? "Amazon Cognito" : "Local Dev Auth"}
                </Badge>
              </div>
              <CardTitle className="font-serif text-2xl">
                {awaitingConfirmation
                  ? "Verify your email"
                  : isLogin
                    ? "Welcome back to BreakLoop"
                    : "Start your quit journey"}
              </CardTitle>
              <CardDescription>
                {awaitingConfirmation
                  ? `Enter the verification code sent to ${email} to finish activating your account.`
                  : isLogin
                    ? "Sign in to view your recovery dashboard, quit plan, and check-ins."
                    : "Create a private account to map your smoking history and personalized quit plan."}
              </CardDescription>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {!awaitingConfirmation ? (
                  <>
                    {!isLogin ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="displayName">Preferred name</Label>
                        <Input
                          id="displayName"
                          name="displayName"
                          type="text"
                          autoComplete="name"
                          placeholder="How should BreakLoop greet you?"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          disabled={submitting}
                        />
                      </div>
                    ) : null}

                    <div className="space-y-1.5">
                      <Label htmlFor="email">Email address</Label>
                      <Input
                        id="email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={submitting}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="password">Password</Label>
                      <Input
                        id="password"
                        name="password"
                        type="password"
                        autoComplete={
                          isLogin ? "current-password" : "new-password"
                        }
                        required
                        placeholder={
                          isLogin
                            ? "Enter your password"
                            : "Minimum 8 characters"
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        disabled={submitting}
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="code">Verification code</Label>
                    <Input
                      id="code"
                      name="code"
                      type="text"
                      inputMode="numeric"
                      required
                      placeholder="6-digit code"
                      value={confirmationCode}
                      onChange={(e) => setConfirmationCode(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                )}

                {errorMessage ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                  >
                    {errorMessage}
                  </div>
                ) : null}

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Please wait...
                    </>
                  ) : awaitingConfirmation ? (
                    "Confirm & continue"
                  ) : isLogin ? (
                    "Sign in"
                  ) : (
                    "Create account"
                  )}
                </Button>
              </form>

              <div className="mt-5 border-t border-border pt-4 text-center text-xs text-muted-foreground">
                {isLogin ? (
                  <>
                    New to BreakLoop?{" "}
                    <Link
                      href="/register"
                      className="font-semibold text-forest hover:underline dark:text-mint"
                    >
                      Create an account
                    </Link>
                  </>
                ) : (
                  <>
                    Already have an account?{" "}
                    <Link
                      href="/login"
                      className="font-semibold text-forest hover:underline dark:text-mint"
                    >
                      Sign in
                    </Link>
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          <SafetyNotice />
        </div>
      </main>
    </div>
  );
}
