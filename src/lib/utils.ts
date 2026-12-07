import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(
  cents: number,
  currency: string = "CAD",
  locale: string = "en-CA"
): string {
  const safeCents = Number.isFinite(cents) ? cents : 0
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeCents / 100)
}

export function formatDollars(
  dollars: number,
  currency: string = "CAD",
  locale: string = "en-CA"
): string {
  return formatCurrency(Math.round((Number(dollars) || 0) * 100), currency, locale)
}
