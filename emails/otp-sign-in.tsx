import { OtpEmail } from "../lib/email/barebone/otp"

export default function Email(props: { otp: string; type: "sign-in" }) {
  return <OtpEmail {...props} />
}

Email.PreviewProps = {
  otp: "482913",
  type: "sign-in",
}
