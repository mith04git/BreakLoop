import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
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

interface AuthPlaceholderProps {
  mode: "login" | "register";
}

export function AuthPlaceholder({ mode }: AuthPlaceholderProps) {
  const isLogin = mode === "login";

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

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-5">
          <Card>
            <CardHeader className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-forest dark:text-mint">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </div>
                <Badge variant="mint">Scheduled · Phase 2</Badge>
              </div>
              <CardTitle className="font-serif text-2xl">
                {isLogin
                  ? "Sign in to BreakLoop"
                  : "Create your BreakLoop account"}
              </CardTitle>
              <CardDescription>
                {isLogin
                  ? "Amazon Cognito authentication and session verification will be wired in Phase 2."
                  : "Account registration, Cognito verification, and onboarding handoff will be enabled in Phase 2."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border border-dashed border-border bg-background/70 p-4 text-xs leading-relaxed text-muted-foreground">
                Phase 1 intentionally omits mock sign-in forms or simulated JWT
                tokens. You can inspect the authenticated workspace shell
                directly while backend auth is pending.
              </div>

              <div className="flex flex-col gap-2.5">
                <Button asChild>
                  <Link href="/dashboard">Preview Authenticated Shell</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={isLogin ? "/register" : "/login"}>
                    {isLogin
                      ? "Need an account? View Register route"
                      : "Already registered? View Sign in route"}
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <SafetyNotice />
        </div>
      </main>
    </div>
  );
}
