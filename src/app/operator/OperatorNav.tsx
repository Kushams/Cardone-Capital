import Link from "next/link";
import type { ReactNode } from "react";
import { operatorKeyIsDefault } from "@/lib/operator";

export function OperatorBanner() {
  return (
    <div className="bg-[#fff3cd] border-b border-[#ffe69c] text-[#664d03] px-4 py-2 text-sm">
      <b>OPERATOR CONSOLE.</b> Not part of the client-facing portal.
      {operatorKeyIsDefault() && <b> Using the default dev passphrase — set OPERATOR_KEY.</b>}
    </div>
  );
}

const LINKS: { href: string; label: string; key: string }[] = [
  { href: "/operator", label: "Overview", key: "overview" },
  { href: "/operator/clients", label: "Clients", key: "clients" },
  { href: "/operator/payments", label: "Payments", key: "payments" },
  { href: "/operator/signatures", label: "Signatures", key: "signatures" },
  { href: "/operator/offerings", label: "Offerings", key: "offerings" },
];

export function OperatorNav({ active }: { active: string }) {
  return (
    <nav className="flex flex-wrap gap-2 mb-6">
      {LINKS.map((l) => (
        <Link
          key={l.key}
          href={l.href}
          className={l.key === active ? "btn btn-primary !py-1" : "btn btn-secondary !py-1"}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function OperatorShell({ active, title, children }: { active: string; title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white text-[#212529]">
      <OperatorBanner />
      <main className="max-w-[1000px] mx-auto p-6">
        <OperatorNav active={active} />
        <h1 className="text-3xl font-bold mb-6">{title}</h1>
        {children}
      </main>
    </div>
  );
}

export const th = "py-2 px-2 text-left";
export const td = "py-2 px-2";
