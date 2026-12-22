export type IdentifierKind = "email" | "phone"

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CN_MOBILE_PATTERN = /^1[3-9]\d{9}$/

function stripPhoneInput(input: string): string {
  const trimmed = input.trim()
  if (trimmed.startsWith("+86")) {
    return trimmed.slice(3).replace(/\D/g, "")
  }
  if (trimmed.startsWith("86") && trimmed.length === 13) {
    return trimmed.slice(2)
  }
  return trimmed.replace(/\s+/g, "")
}

export function isValidCnMobile(input: string): boolean {
  return CN_MOBILE_PATTERN.test(stripPhoneInput(input))
}

export function detectIdentifier(input: string): IdentifierKind | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  if (EMAIL_PATTERN.test(trimmed)) return "email"
  if (isValidCnMobile(trimmed)) return "phone"
  return null
}

export function validateIdentifier(input: string): {
  ok: boolean
  kind?: IdentifierKind
  error?: string
} {
  const trimmed = input.trim()
  if (!trimmed) {
    return { ok: false, error: "请输入邮箱或手机号。" }
  }

  const kind = detectIdentifier(trimmed)
  if (!kind) {
    return { ok: false, error: "请输入有效的邮箱或手机号。" }
  }

  return { ok: true, kind }
}

/** 归一化为国内 11 位手机号，供入库与阿里云接口使用。 */
export function normalizePhoneNumber(input: string): string {
  return stripPhoneInput(input)
}

export function formatPhoneForAliyun(phone: string): {
  phoneNumber: string
  countryCode: "86"
} {
  return {
    phoneNumber: normalizePhoneNumber(phone),
    countryCode: "86",
  }
}

export function maskIdentifier(input: string, kind: IdentifierKind): string {
  if (kind === "email") return input
  const digits = normalizePhoneNumber(input)
  if (digits.length < 7) return digits
  return `${digits.slice(0, 3)}****${digits.slice(-4)}`
}

export { EMAIL_PATTERN }
