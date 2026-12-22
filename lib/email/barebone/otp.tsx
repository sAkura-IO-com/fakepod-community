import { Heading, Section, Text } from "@react-email/components"

import { BareboneLayout } from "./layout"
import { COMPANY_NAME, colors, fontFamily, fontScale } from "./theme"

export type AuthOtpType =
  | "sign-in"
  | "email-verification"
  | "forget-password"
  | "change-email"

const OTP_COPY: Record<
  AuthOtpType,
  { subject: string; preview: string; title: string; lead: string }
> = {
  "sign-in": {
    subject: `${COMPANY_NAME} 登录验证码`,
    preview: "你的登录验证码",
    title: "登录验证码",
    lead: `使用下面的验证码登录 ${COMPANY_NAME}。`,
  },
  "email-verification": {
    subject: `验证你的 ${COMPANY_NAME} 邮箱`,
    preview: "验证你的邮箱地址",
    title: "就差一步了",
    lead: `感谢注册 ${COMPANY_NAME}。输入下面的验证码完成邮箱验证。`,
  },
  "forget-password": {
    subject: `重置你的 ${COMPANY_NAME} 密码`,
    preview: "重置密码",
    title: "重置密码",
    lead: "有人申请了重置密码。使用下面的验证码设置新密码。",
  },
  "change-email": {
    subject: `确认你的新 ${COMPANY_NAME} 邮箱`,
    preview: "确认你的新邮箱地址",
    title: "确认新邮箱",
    lead: `使用下面的验证码确认这是你在 ${COMPANY_NAME} 的新邮箱。`,
  },
}

export function otpSubject(type: AuthOtpType) {
  return OTP_COPY[type].subject
}

export function otpText({
  otp,
  type,
}: {
  otp: string
  type: AuthOtpType
}) {
  const copy = OTP_COPY[type]
  return [
    copy.title,
    copy.lead,
    `验证码: ${otp}`,
    "验证码 5 分钟内有效。",
    "如果不是你本人操作，请忽略这封邮件。",
  ].join("\n\n")
}

export function OtpEmail({ otp, type }: { otp: string; type: AuthOtpType }) {
  const copy = OTP_COPY[type]

  return (
    <BareboneLayout preview={copy.preview}>
      <Section style={{ marginBottom: 12 }}>
        <Heading
          as="h1"
          style={{
            ...fontScale[28],
            color: colors.fg,
            margin: 0,
            fontFamily,
          }}
        >
          {copy.title}
        </Heading>
      </Section>

      <Text
        style={{
          ...fontScale[16],
          color: colors["fg-2"],
          margin: "0 auto 32px",
          maxWidth: 380,
          textAlign: "center",
          fontFamily,
        }}
      >
        {copy.lead}
      </Text>

      <Text
        style={{
          ...fontScale[32],
          color: colors.fg,
          margin: "0 auto 24px",
          letterSpacing: "0.28em",
          textAlign: "center",
          fontFamily,
        }}
      >
        {otp}
      </Text>

      <Text
        style={{
          ...fontScale[13],
          color: colors["fg-3"],
          margin: "32px auto 0",
          maxWidth: 400,
          textAlign: "center",
          fontFamily,
        }}
      >
        验证码 5 分钟内有效。
        <br />
        如果不是你本人操作，请忽略这封邮件。
      </Text>
    </BareboneLayout>
  )
}
