import type { ReactNode } from "react"
import {
  Body,
  Column,
  Container,
  Head,
  Html,
  Preview,
  Row,
  Section,
  Text,
} from "@react-email/components"

import { BarebonesFonts } from "./theme-fonts"
import { COMPANY_NAME, colors, fontFamily, fontScale } from "./theme"

export function BareboneLayout({
  preview,
  children,
}: {
  preview: string
  children: ReactNode
}) {
  return (
    <Html>
      <Head>
        <BarebonesFonts />
      </Head>
      <Body
        style={{
          backgroundColor: colors["bg-2"],
          margin: 0,
          textAlign: "center",
          fontFamily,
        }}
      >
        <Preview>{preview}</Preview>
        <Container
          style={{
            margin: "32px auto 0",
            width: "100%",
            maxWidth: "640px",
          }}
        >
          <Section>
            <Section
              style={{
                backgroundColor: colors.bg,
                padding: "16px 24px",
              }}
            >
              <Section style={{ marginBottom: 12, padding: "0 24px" }}>
                <Row>
                  <Column
                    style={{
                      width: "50%",
                      padding: "7px 0",
                      verticalAlign: "middle",
                    }}
                  >
                    <Text
                      style={{
                        ...fontScale[13],
                        color: colors.fg,
                        margin: 0,
                        fontFamily,
                      }}
                    >
                      {COMPANY_NAME}
                    </Text>
                  </Column>
                  <Column
                    align="right"
                    style={{
                      width: "50%",
                      padding: "7px 0",
                      verticalAlign: "middle",
                    }}
                  >
                    <Text
                      style={{
                        ...fontScale[13],
                        margin: 0,
                        textAlign: "right",
                        fontFamily,
                      }}
                    >
                      <span style={{ color: colors["fg-3"] }}>
                        {COMPANY_NAME}
                      </span>
                    </Text>
                  </Column>
                </Row>
              </Section>

              <Section
                style={{
                  backgroundColor: colors["bg-2"],
                  borderRadius: 8,
                  padding: "64px 40px",
                  textAlign: "center",
                }}
              >
                {children}
              </Section>

              <Section style={{ backgroundColor: colors.bg }}>
                <Row>
                  <Column style={{ padding: "40px 24px", textAlign: "center" }}>
                    <Text
                      style={{
                        ...fontScale[13],
                        color: colors["fg-3"],
                        margin: "0 auto",
                        maxWidth: 280,
                        textAlign: "center",
                        fontFamily,
                      }}
                    >
                      If you didn&apos;t request this, please ignore this email.
                    </Text>
                  </Column>
                </Row>
              </Section>
            </Section>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}
