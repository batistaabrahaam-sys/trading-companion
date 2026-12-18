import type { Metadata } from "next";
import { SocialShell } from "@/components/social/social-shell";

export const metadata: Metadata = {
  title: { default: "Social Hub", template: "%s · Social Hub" },
};

export default function SocialLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SocialShell>{children}</SocialShell>;
}
