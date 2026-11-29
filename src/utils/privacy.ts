/**
 * Privacy & Data Protection Utility (Digital Personal Data Protection Act compliance)
 * Masks personally identifiable information (PII) including phone numbers, email addresses,
 * exact apartment numbers, and precise residential street addresses.
 */

/**
 * Masks phone numbers to show country code and last 4 digits (e.g., "+91 98450 12345" -> "+91 •••• ••2345" or "+91 •••• ••1234")
 */
export function maskPhone(phone?: string | null): string {
  if (!phone) return '•••• ••••••';
  const trimmed = phone.trim();
  // If it's a standard Indian phone like +91 98450 12345
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 10) {
    const last4 = digits.slice(-4);
    const countryPrefix = trimmed.startsWith('+91') ? '+91 ' : (trimmed.startsWith('+') ? trimmed.slice(0, 3) + ' ' : '');
    return `${countryPrefix}•••• ••${last4}`;
  }
  return '•••• ••••••';
}

/**
 * Masks email addresses (e.g., "priya.sharma@example.com" -> "p•••••@••••.com")
 */
export function maskEmail(email?: string | null): string {
  if (!email) return '••••@••••.com';
  const [user, domain] = email.split('@');
  if (!user || !domain) return '••••@••••.com';
  const firstChar = user[0] || 'u';
  const domainParts = domain.split('.');
  const tld = domainParts.length > 1 ? `.${domainParts[domainParts.length - 1]}` : '.com';
  return `${firstChar}••••@••••${tld}`;
}

/**
 * Masks residential address to keep general ward/society while protecting exact flat/tower/cross info
 * e.g., "Flat 402, Green Glen Apartments, 12th Main" -> "Green Glen Apartments [Protected]"
 * or "#45, 6th Cross, CMH Road" -> "CMH Road Area [Protected]"
 */
export function maskAddress(address?: string | null, ward?: string | null): string {
  if (!address) return ward ? `${ward} [Protected]` : 'Residential Address [Protected]';
  const trimmed = address.trim();

  // If address contains society name or comma
  const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    // Usually part 0 is Flat/Door no., part 1 is Society or Road
    const nonFlatPart = parts.find(
      (p) => !/^(flat|tower|#|door|villa|apt|room|no\.)/i.test(p)
    ) || parts[1] || parts[0];
    return `${nonFlatPart} [Unit Protected]`;
  }

  // Fallback
  return `${trimmed.slice(0, 10)}••• [Protected]`;
}

/**
 * Masks flat or apartment specific identifiers
 * e.g., "Flat 402" -> "Unit •••", "#402" -> "#•••"
 */
export function maskApartment(apartment?: string | null): string {
  if (!apartment) return 'Unit •••';
  return 'Unit ••• (Protected)';
}
