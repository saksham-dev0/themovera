/**
 * Australian phone number validation, shared by the public forms (client side)
 * and the Convex mutations / HTTP endpoints (server side), so an incomplete
 * number like "+61 413 778 60" can never reach a lead.
 *
 * Accepted:
 *   - Mobiles:    04XX XXX XXX / 05XX XXX XXX       (10 digits)
 *   - Landlines:  0[2378] XXXX XXXX                 (10 digits)
 *   - Either of the above written with +61 / 61 in place of the leading 0
 *     (a stray 0 after the country code, "+61 04…", is tolerated)
 *   - 1300 / 1800 numbers (10 digits) and 13 XX XX numbers (6 digits)
 */

export const PHONE_ERROR = "Please enter a complete Australian phone number, e.g. 0412 345 678.";

/** Returns the number in tidy national format, or null when it is not a complete, valid AU number. */
export function normalizeAuPhone(input: string): string | null {
  const raw = input.trim();
  // Only digits, spaces and common separators; a "+" is allowed only at the start.
  if (!raw || !/^\+?[\d\s\-().]+$/.test(raw)) return null;

  let digits = raw.replace(/\D/g, "");

  if (raw.startsWith("+") || (digits.startsWith("61") && digits.length >= 11)) {
    if (!digits.startsWith("61")) return null; // international, not Australian
    digits = digits.slice(2);
    if (digits.startsWith("0")) digits = digits.slice(1);
    if (digits.length !== 9) return null;
    digits = `0${digits}`;
  }

  // 13 XX XX
  if (/^13\d{4}$/.test(digits)) return `${digits.slice(0, 2)} ${digits.slice(2, 4)} ${digits.slice(4)}`;
  // 1300 / 1800
  if (/^1[38]00\d{6}$/.test(digits)) return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;

  if (!/^0[234578]\d{8}$/.test(digits)) return null;
  // Reject obvious placeholders such as 0400 000 000 or 0411 111 111.
  if (/^(\d)\1+$/.test(digits.slice(2))) return null;

  if (digits[1] === "4" || digits[1] === "5") {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return `${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`;
}

export function isValidAuPhone(input: string): boolean {
  return normalizeAuPhone(input) !== null;
}

/**
 * onChange/onInput helper for <input type="tel">: sets the browser's custom
 * validity so the native "required"-style bubble blocks submit and points at
 * the field. Empty values are left to the `required` attribute.
 */
export function checkPhoneValidity(el: HTMLInputElement) {
  const value = el.value.trim();
  el.setCustomValidity(value && !isValidAuPhone(value) ? PHONE_ERROR : "");
}
