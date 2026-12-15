import type { ParsedEmail } from "./types";

// Opt-in for Gmail installations using a downstream filing service. The
// processor can recommend filing, never infer permission from a category.
export const filingLabel = "bye_emails/file";
export function delegated(gmail: boolean, after = process.env.GMAIL_FILING_AFTER, now = Date.now()) {
  if (!gmail || !after) return false;
  const cutoff = Date.parse(after);
  if (!Number.isFinite(cutoff)) throw new Error("Invalid GMAIL_FILING_AFTER");
  return now >= cutoff;
}

export function productMail(
  email: Pick<ParsedEmail, "to" | "cc" | "headers" | "from">,
  domains = process.env.GMAIL_PRODUCT_DOMAINS ?? ""
): boolean {
  const owned = new Set(domains.toLowerCase().split(",").map(d => d.trim()).filter(Boolean));
  if (!owned.size) return false;
  // Keep the existing OTP, travel and operational notifications for services
  // sending automated mail to an alias. Filing still belongs to the owner.
  if (/^(?:no-?reply|do-?not-?reply|notifications?|alerts?|security|billing)[+._@-]/i.test(email.from.address))
    return false;
  const addresses = [
    ...email.to.map(t => t.address), ...(email.cc ?? []),
    email.headers["delivered-to"], email.headers["x-original-to"],
  ];
  return addresses.some(a => {
    const address = a?.trim().toLowerCase();
    if (!address) return false;
    return owned.has(address) || owned.has(address.split("@").pop()!);
  });
}
