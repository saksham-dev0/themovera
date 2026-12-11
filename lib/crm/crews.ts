/** Options for the Crews roster. Shared by the page and the server. */
export const CREW_ROLES = ["Mover", "Driver", "Team leader", "Packer"] as const;
export const EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Casual"] as const;
export const LICENCE_CLASSES = ["None", "C (car)", "LR", "MR", "HR", "HC"] as const;

/** How a roster entry is written on a job schedule. */
export function rosterLabel(m: { kind: "crew" | "subcontractor"; name: string; businessName: string }) {
  if (m.kind === "subcontractor" && m.businessName.trim()) return m.name.trim() ? `${m.businessName.trim()} (${m.name.trim()})` : m.businessName.trim();
  return m.name.trim();
}
