export const normalizeComparableText = (value: string): string =>
  value
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase("en")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");

export const normalizeDomain = (value: string | null): string | null => {
  if (value === null) {
    return null;
  }

  const candidate = value.includes("://") ? value : `https://${value}`;
  try {
    return new URL(candidate).hostname
      .toLocaleLowerCase("en")
      .replace(/^www\./, "");
  } catch {
    return value
      .trim()
      .toLocaleLowerCase("en")
      .replace(/^www\./, "");
  }
};

export const normalizeUrl = (value: string | null): string | null => {
  if (value === null) {
    return null;
  }

  try {
    const parsed = new URL(value);
    parsed.hash = "";
    parsed.hostname = parsed.hostname.toLocaleLowerCase("en");
    parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return value.trim().toLocaleLowerCase("en").replace(/\/+$/, "");
  }
};

export const normalizePhone = (value: string | null): string | null =>
  value === null ? null : value.replace(/[^\d+]/g, "");
