import { MarketingNav } from "@/components/marketing/nav";
import { Hero } from "@/components/marketing/hero";
import { Expansion } from "@/components/marketing/expansion";
import { Modules } from "@/components/marketing/modules";
import { FeatureSplit } from "@/components/marketing/feature-split";
import { Principles } from "@/components/marketing/principles";
import { FinalCta } from "@/components/marketing/cta";

export default function Home() {
  return (
    <div className="relative overflow-x-clip bg-bg">
      <div className="noise pointer-events-none fixed inset-0 z-0 opacity-50" aria-hidden />
      <MarketingNav />
      <main className="relative">
        <Hero />
        <Expansion />
        <Modules />
        <FeatureSplit
          id="sesiones"
          eyebrow="Session Planner"
          title="Cada mercado, a su hora. Siempre."
          text="Define tus sesiones en la zona horaria del mercado. Penguin Companion las convierte a tu hora y ajusta automáticamente los cambios de horario de verano de Europa y EE. UU."
          bullets={["Cuenta regresiva y estado en vivo", "Checklist pre-sesión por mercado", "Aviso configurable antes de la apertura"]}
          image="/shots/sessions.jpg"
          alt="Session Planner con línea de tiempo de sesiones y checklists"
        />
        <FeatureSplit
          reverse
          eyebrow="Focus Mode"
          title="Menos pantalla. Más criterio."
          text="Un modo sin distracciones con temporizador, tu checklist activo y las reglas que más importan, para los momentos en que necesitas ejecutar tu plan."
          bullets={["Temporizador de bloques de foco", "Checklist de la sesión activa", "Tus reglas favoritas a la vista"]}
          image="/shots/focus.jpg"
          alt="Focus Mode con temporizador circular y reglas importantes"
        />
        <Principles />
        <FinalCta />
      </main>
    </div>
  );
}
