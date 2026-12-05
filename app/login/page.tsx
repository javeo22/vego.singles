import type { Metadata } from "next";
import AdminLoginForm from "@/components/admin/login-form";

export const metadata: Metadata = {
  title: "Inicio de sesión",
  robots: { index: false },
};

export default function Login() {
  return (
    <main id="main-content" className="login-page wide">
      <AdminLoginForm />
    </main>
  );
}
