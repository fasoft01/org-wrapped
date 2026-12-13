/** Share-card choices, shared by the image route and the picker in the story. */

export const CARD_STYLES = [
  { id: "poster", label: "Poster" },
  { id: "bento", label: "Bento" },
  { id: "terminal", label: "Terminal" },
] as const;

export type CardStyle = (typeof CARD_STYLES)[number]["id"];

export interface CardColor {
  label: string;
  bg: string;
  fg: string;
  accent: string;
}

export const CARD_COLORS = {
  vermilion: { label: "Vermilion", bg: "#ff4a1c", fg: "#ffffff", accent: "#ffd84a" },
  cobalt: { label: "Cobalt", bg: "#1f3cff", fg: "#ffffff", accent: "#ffd84a" },
  sun: { label: "Sun", bg: "#ffd84a", fg: "#121110", accent: "#ff4a1c" },
  pink: { label: "Pink", bg: "#ff5c8a", fg: "#121110", accent: "#1f3cff" },
  ink: { label: "Ink", bg: "#121110", fg: "#f6f2ea", accent: "#ff4a1c" },
} satisfies Record<string, CardColor>;

export type CardColorId = keyof typeof CARD_COLORS;

export function parseCardOptions(params: URLSearchParams): { style: CardStyle; color: CardColorId } {
  const style = CARD_STYLES.find((s) => s.id === params.get("style"))?.id ?? "poster";
  const color = (params.get("color") ?? "") in CARD_COLORS ? (params.get("color") as CardColorId) : "vermilion";
  return { style, color };
}

/** Adds the chosen style and colour to a card URL that may already carry a query. */
export function withCardOptions(href: string, style: CardStyle, color: CardColorId): string {
  return `${href}${href.includes("?") ? "&" : "?"}style=${style}&color=${color}`;
}
