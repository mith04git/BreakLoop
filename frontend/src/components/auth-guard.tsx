"use client";

import * as React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { useAuthSession } from "@/lib/auth-client";
import type { AuthSession } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface AuthGuardProps {
  children: (session: AuthSession) => React.ReactNode;
  moduleName: string;
}

export function AuthGuard({ children, moduleName }: AuthGuardProps) {
  const { session, hydrated } = useAuthSession();

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="h-8 w-56 animate-pulse rounded-xl bg-muted" />
        <div className="h-44 w-full animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-forest dark:text-mint">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle className="font-serif text-2xl">
              Sign in to access {moduleName}
            </CardTitle>
            <CardDescription>
              Your quit plan, dependence reflection, and check-ins are private
              and persisted per account. BreakLoop never displays fabricated
              recovery data while signed out.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/login" prefetch={false}>Sign in</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/register" prefetch={false}>Create account</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children(session)}</>;
}
