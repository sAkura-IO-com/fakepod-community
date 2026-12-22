import { Button, Heading, Section, Text } from "@react-email/components"

import { BareboneLayout } from "./layout"
import { COMPANY_NAME, colors, fontFamily, fontScale } from "./theme"

export const MAGIC_LINK_SUBJECT = `登录 ${COMPANY_NAME}`

export function magicLinkText(url: string) {
  return [
    "就差一步了",
    `点击下面的链接登录 ${COMPANY_NAME}。链接 10 分钟内有效，只能使用一次。`,
    url,
    "如果不是你本人操作，请忽略这封邮件。",
  ].join("\n\n")
}

export function MagicLinkEmail({ url }: { url: string }) {
  return (
    <BareboneLayout preview="登录链接">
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
          就差一步了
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
        点击下面的按钮登录 {COMPANY_NAME}。
        <br />
        链接 10 分钟内有效，只能使用一次。
      </Text>

      <Section style={{ marginBottom: 24, textAlign: "center" }}>
        <Button
          href={url}
          style={{
            backgroundColor: colors.fg,
            ...fontScale[16],
            color: colors["fg-inverted"],
            display: "inline-block",
            borderRadius: 8,
            padding: "16px 28px",
            textAlign: "center",
            fontFamily,
            lineHeight: "24px",
          }}
        >
          登录
        </Button>
      </Section>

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
        如果不是你本人操作，
        <br />
        请忽略这封邮件。
      </Text>
    </BareboneLayout>
  )
}
