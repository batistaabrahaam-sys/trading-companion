import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginCard } from "@/components/auth/login-card";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="app-backdrop relative grid min-h-dvh place-items-center px-4 py-10">
      <div className="bg-grid pointer-events-none fixed inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <Suspense>
        <LoginCard />
      </Suspense>
    </main>
  );
}
