import type { CSSProperties } from "react";

const stepKeys = ["service", "date", "time", "details"] as const;
type Step = (typeof stepKeys)[number];
const layouts = ["split-form", "card-services", "minimal", "luxury", "photo-header"];
const animations = ["fade-up", "zoom", "slide-up"];
const defaults = {
  service: { title: "Choose a service", description: "Select the experience you want to book." },
  date: { title: "Select a date", description: "Choose the day that works best for you." },
  time: { title: "Select a time", description: "Choose an appointment time." },
  details: { title: "Enter booking details", description: "Complete your details to finish booking." },
};
function text(value: unknown) {
  return typeof value === "string" ? value : undefined;
}
export function designColor(value: unknown) {
  return typeof value === "string" && CSS.supports("color", value) &&
    !/\b(?:var|env|attr)\s*\(/i.test(value) ? value : undefined;
}
function background(value: unknown) {
  const solid = designColor(value);
  if (solid) return solid;
  if (typeof value === "string" && /^(?:linear|radial|conic)-gradient\(/i.test(value) &&
    !/\b(?:url|image-set|var|env|attr)\s*\(/i.test(value) &&
    CSS.supports("background-image", value)) return value;
}
function photo(value: unknown) {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value, window.location.origin);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password)
      return `url(${JSON.stringify(url.href)})`;
  } catch { /* Leave the background image unset. */ }
}
function radius(value: unknown) {
  if (typeof value !== "string" || !/^\d+(?:\.\d+)?(?:px|rem|%)?$/.test(value)) return;
  return /[a-z%]$/.test(value) ? value : `${value}px`;
}
export function publicDesign(value: unknown, accent: unknown) {
  const saved = value && typeof value === "object" ? value as Record<string, any> : {};
  const versioned = saved.version === 1;
  const design = versioned ? saved : {};
  const layout = layouts.includes(design.layout) ? design.layout as string : "split-form";
  const theme = design.theme ?? {};
  const settings = design.settings ?? {};
  const dark = theme.colorMode === "dark";
  const style = {
    "--ap-accent": designColor(theme.accentColor) ?? designColor(accent),
    "--ap-design-background": background(theme.bg),
    "--ap-design-font": typeof theme.font === "string" && CSS.supports("font-family", theme.font) &&
      !/\b(?:var|env|attr)\s*\(/i.test(theme.font) ? theme.font : undefined,
    "--ap-design-radius": radius(theme.borderRadius),
    "--ap-design-input-radius": Number.isFinite(theme.inputRadius) && theme.inputRadius >= 0 ? `${theme.inputRadius}px` : undefined,
    "--ap-design-photo": photo(design.bgImage),
  } as CSSProperties;
  return {
    versioned, layout, dark, style,
    category: text(design.category),
    animation: animations.includes(theme.animation) ? theme.animation as string : "",
    steps: Object.fromEntries(stepKeys.map(key => [key, {
      title: text(design.stepCopy?.[key]?.title)?.trim() || defaults[key].title,
      description: text(design.stepCopy?.[key]?.description) ?? defaults[key].description,
    }])) as Record<Step, { title: string; description: string }>,
    business: {
      name: text(design.business?.name),
      tagline: text(design.business?.tagline),
      logo: text(design.business?.logo),
      contact: ["phone", "email", "address", "hours"].map(key => [key, text(design.business?.[key])] as const),
    },
    serviceStyles: design.serviceStyles ?? {},
    requirePhone: settings.requirePhone === true,
    requireNotes: versioned && settings.requireNotes === true,
    allowNotes: settings.allowNotes !== false,
    showServiceSelector: settings.showServiceSelector !== false,
    showDuration: settings.showDuration !== false,
    buttonText: text(settings.buttonText)?.trim() || "Book appointment",
    confirmationMessage: text(settings.confirmationMessage),
  };
}
