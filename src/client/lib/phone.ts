import { z } from 'zod'

const STORAGE_KEY = 'pg:phone'

/** Mirrors the API: an Indonesian mobile, spaces and dashes allowed. */
export const phoneSchema = z
  .string()
  .trim()
  .min(1, 'Enter your WhatsApp or mobile number.')
  .transform((v) => v.replace(/[\s-]/g, ''))
  .pipe(
    z
      .string()
      .regex(
        /^(\+62|62|0)8\d{7,12}$/,
        'Use an Indonesian mobile number, like 0812 3456 7890 or +62 812 3456 7890.',
      ),
  )

export function readSavedPhone(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function savePhone(phone: string) {
  try {
    window.localStorage.setItem(STORAGE_KEY, phone)
  } catch {
    // Storage can be unavailable (private mode, blocked site data): not needed to buy.
  }
}
