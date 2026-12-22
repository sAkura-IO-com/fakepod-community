import { Resend } from "resend";
import type { ReactElement } from "react";

const DEFAULT_FROM = "FAKE POD NANO <noreply@sakura-io.com>";

let resend: Resend | null = null;

function getResend(apiKey: string) {
  if (!resend) {
    resend = new Resend(apiKey);
  }
  return resend;
}

export async function sendEmail({
  to,
  subject,
  react,
  text,
}: {
  to: string;
  subject: string;
  react: ReactElement;
  text: string;
}) {
  const from = process.env.EMAIL_FROM?.trim() || DEFAULT_FROM;
  const apiKey = process.env.RESEND_API_KEY?.trim();

  // 本地未配置 Resend 时把正文（含验证码 / 魔法链接）打到服务端日志，方便开发调试
  if (!apiKey) {
    console.info(`[email:dev] -> ${to} | ${subject}\n${text}`);
    return;
  }

  const { error } = await getResend(apiKey).emails.send({
    from,
    to,
    subject,
    react,
    text,
  });

  if (error) {
    throw new Error(error.message);
  }
}
