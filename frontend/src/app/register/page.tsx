import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = {
  title: "Register",
  description: "Create a BreakLoop account and start your quit plan.",
};

export default function RegisterPage() {
  return <AuthForm mode="register" />;
}
