import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { isDemo } from "@/lib/demo";

export const metadata = { title: "Sign in" };

export default function Login() {
  if (isDemo()) redirect("/dashboard"); // demo mode has no accounts
  return (
    <div className="container py-12">
      <LoginForm />
    </div>
  );
}
