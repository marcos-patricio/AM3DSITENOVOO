export interface CategoryReference {
  id: string;
  name: string;
  slug?: string | null;
}

/** Match legacy category names without depending on how a database slug was generated. */
export function normalizeCategoryName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** IDs and stored slugs take precedence over older links based on a display name. */
export function resolveCategoryReference<T extends CategoryReference>(
  categories: readonly T[],
  reference: string | null | undefined,
): T | null {
  const value = reference?.trim();
  if (!value) return null;
  const exact = categories.find((category) => category.id === value)
    || categories.find((category) => category.slug === value);
  if (exact) return exact;
  const normalized = normalizeCategoryName(value);
  if (!normalized) return null;
  return categories.find((category) => normalizeCategoryName(category.name) === normalized) || null;
}
