import type { Metadata } from "next";
import { AuthPlaceholder } from "@/components/auth-placeholder";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your BreakLoop smoking cessation workspace.",
};

export default function LoginPage() {
  return <AuthPlaceholder mode="login" />;
}
