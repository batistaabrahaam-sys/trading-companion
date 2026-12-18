import { ShieldAlert } from "lucide-react";

const FLAG_TEXT: Record<string, string> = {
  profit_promise: "promete ganancias o rentabilidad",
  paid_signals: "ofrece señales o cuentas de pago",
  external_contact: "invita a hablar por otras apps",
  crypto_address: "incluye una dirección de criptomonedas",
};

/** Warning shown on content that matched the anti-scam rules. */
export function SafetyNote({ flags }: { flags: string[] }) {
  if (!flags.length) return null;
  const why = flags
    .map((f) => FLAG_TEXT[f])
    .filter(Boolean)
    .join(", ");
  return (
    <div
      className="flex gap-2.5 rounded-xl border border-orange/30 bg-orange/10 px-3 py-2.5 text-[12.5px] text-fg/85"
      role="note"
      data-testid="safety-note"
    >
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-orange" />
      <p>
        <span className="font-semibold text-orange">Cuidado:</span> este
        contenido {why}. Nadie puede garantizar beneficios en trading. No envíes
        dinero ni datos de tu cuenta, y denúncialo si parece una estafa.
      </p>
    </div>
  );
}
