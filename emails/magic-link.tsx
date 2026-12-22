import { MagicLinkEmail } from "../lib/email/barebone/magic-link"

export default function Email(props: { url: string }) {
  return <MagicLinkEmail {...props} />
}

Email.PreviewProps = {
  url: "http://localhost:3000/api/auth/magic-link/verify?token=preview",
}
