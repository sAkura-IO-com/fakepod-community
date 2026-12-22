import { sendEmail } from "./resend"
import {
  MagicLinkEmail,
  MAGIC_LINK_SUBJECT,
  magicLinkText,
} from "./barebone/magic-link"
import {
  OtpEmail,
  otpSubject,
  otpText,
  type AuthOtpType,
} from "./barebone/otp"

export type { AuthOtpType }

export async function sendAuthOtp({
  email,
  otp,
  type,
}: {
  email: string
  otp: string
  type: AuthOtpType
}) {
  await sendEmail({
    to: email,
    subject: otpSubject(type),
    react: <OtpEmail otp={otp} type={type} />,
    text: otpText({ otp, type }),
  })
}

export async function sendMagicLinkEmail({
  email,
  url,
}: {
  email: string
  url: string
}) {
  await sendEmail({
    to: email,
    subject: MAGIC_LINK_SUBJECT,
    react: <MagicLinkEmail url={url} />,
    text: magicLinkText(url),
  })
}
