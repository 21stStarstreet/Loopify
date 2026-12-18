// The UI is in English, so numbers use English grouping and decimals
// regardless of the browser's locale (a Turkish locale would render 87.6
// as "87,6" and 37853 as "37.853", which reads as 37.8 in English).
const LOCALE = 'en-US'

export function fmt(n: number, maxDigits = 0): string {
  return n.toLocaleString(LOCALE, { maximumFractionDigits: maxDigits })
}

export function money(n: number, digits = 0): string {
  return `$${n.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}
