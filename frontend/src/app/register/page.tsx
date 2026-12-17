import type { Metadata } from "next";
import { AuthPlaceholder } from "@/components/auth-placeholder";

export const metadata: Metadata = {
  title: "Register",
  description: "Create a BreakLoop account and start your quit plan.",
};

export default function RegisterPage() {
  return <AuthPlaceholder mode="register" />;
}
