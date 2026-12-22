import type { CarSettings } from "@/types/domain";

export const CAR_NAME = "GT3 RS";
/** The model's licence (CC BY 4.0) requires this credit to stay visible. */
export const CAR_CREDIT = {
  text: "Modelo 3D «Porsche GT3 RS» de Black Snow, adaptado",
  source: "https://sketchfab.com/3d-models/porsche-gt3-rs-e738eae819c34d19a31dd066c45e0f3d",
  license: "https://creativecommons.org/licenses/by/4.0/",
};

export const DEFAULT_CAR: CarSettings = { visible: true, paint: "#e6e8ec", wheels: "#6b6e74", calipers: "#e01010", finish: "gloss", spin: true };

type Swatch = { label: string; hex: string };
export const PAINTS: Swatch[] = [
  { label: "Blanco", hex: "#e6e8ec" },
  { label: "Plata", hex: "#9aa0a8" },
  { label: "Grafito", hex: "#3a3e45" },
  { label: "Negro", hex: "#08090b" },
  { label: "Rojo", hex: "#c40a12" },
  { label: "Naranja", hex: "#f04e00" },
  { label: "Amarillo", hex: "#f5c400" },
  { label: "Verde", hex: "#35b51a" },
  { label: "Verde oscuro", hex: "#0b3d2a" },
  { label: "Azul", hex: "#0a3fc4" },
  { label: "Celeste", hex: "#4aa8e0" },
  { label: "Violeta", hex: "#6a35f0" },
  { label: "Rosa", hex: "#ec4a94" },
];
export const WHEELS: Swatch[] = [
  { label: "Titanio", hex: "#6b6e74" },
  { label: "Negro", hex: "#0c0d0f" },
  { label: "Plata", hex: "#c9ccd1" },
  { label: "Dorado", hex: "#b8862b" },
  { label: "Bronce", hex: "#7a4a26" },
  { label: "Rojo", hex: "#c40a12" },
  { label: "Azul", hex: "#0a3fc4" },
];
export const CALIPERS: Swatch[] = [
  { label: "Rojo", hex: "#e01010" },
  { label: "Amarillo", hex: "#f5c400" },
  { label: "Verde", hex: "#4fd11f" },
  { label: "Azul", hex: "#1465ff" },
  { label: "Blanco", hex: "#e6e8ec" },
  { label: "Negro", hex: "#0c0d0f" },
];

const HEX = /^#[0-9a-f]{6}$/i;
export function normalizeCar(c: Partial<CarSettings> | undefined | null): CarSettings {
  const d = DEFAULT_CAR;
  const hex = (v: unknown, f: string) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : f);
  return {
    visible: typeof c?.visible === "boolean" ? c.visible : d.visible,
    paint: hex(c?.paint, d.paint),
    wheels: hex(c?.wheels, d.wheels),
    calipers: hex(c?.calipers, d.calipers),
    finish: c?.finish === "metallic" || c?.finish === "matte" ? c.finish : "gloss",
    spin: typeof c?.spin === "boolean" ? c.spin : d.spin,
  };
}
