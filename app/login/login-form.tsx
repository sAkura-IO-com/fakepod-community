"use client"

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { useRouter } from "next/navigation"
import { Eye, EyeOff, Fingerprint, Lock, Mail } from "lucide-react"
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
} from "motion/react"
import { toast } from "sonner"

import { authClient } from "@/lib/better-auth/auth-client"
import { isPasskeyCancelled } from "@/lib/better-auth/passkey"
import { authRedirectError } from "@/lib/better-auth/zh-errors"
import {
  maskIdentifier,
  validateIdentifier,
} from "@/lib/auth/identifier"
import { Button, StatefulButton } from "@/components/motion/button"
import { Input } from "@/components/motion/input"
import { OTPInput } from "@/components/motion/otp-input"
import {
  SignUpForm,
  type SignUpStatus,
  type SignUpValues,
} from "@/components/motion/signup-form"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs"
import { Separator } from "@/components/ui/separator"
import { EASE_OUT } from "@/lib/ease"
import { GitHubIcon } from "@/components/github-icon"
import { GiteeIcon } from "@/components/gitee-icon"

type Mode = "sign-in" | "sign-up"
type Method = "password" | "otp" | "magic-link"
type Step = "auth" | "verify-email" | "forgot-password" | "magic-sent"

const AUTH_METHODS: { value: Method; label: string }[] = [
  { value: "password", label: "密码" },
  { value: "otp", label: "验证码" },
  { value: "magic-link", label: "魔法链接" },
]

const EMPTY_VALUES: SignUpValues = {
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  terms: false,
}

const AUTH_CARD_CLASS =
  "flex w-full max-w-sm flex-col rounded-3xl border border-border p-6"

const SIGN_UP_NESTED_CLASS = "max-w-none rounded-none border-0 p-0"

const HEIGHT_TRANSITION = { duration: 0.22, ease: EASE_OUT } as const

const RATE_LIMIT_MESSAGE = "Too many requests. Please try again later."

function formAuthError(message: string | undefined, fallback: string) {
  if (message === RATE_LIMIT_MESSAGE) return "操作过于频繁，请稍后再试"
  return message || fallback
}

export function LoginForm({
  callbackUrl = "/",
  error,
  initialMode = "sign-in",
  githubEnabled = true,
  giteeEnabled = true,
  embedded = false,
  onSuccess,
}: {
  callbackUrl?: string
  error?: string
  initialMode?: Mode
  githubEnabled?: boolean
  giteeEnabled?: boolean
  embedded?: boolean
  onSuccess?: () => void
}) {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>(initialMode)
  const [method, setMethod] = useState<Method>("password")
  const [step, setStep] = useState<Step>("auth")
  const [values, setValues] = useState<SignUpValues>(EMPTY_VALUES)
  const [otp, setOtp] = useState("")
  const [otpSent, setOtpSent] = useState(false)
  const [status, setStatus] = useState<SignUpStatus>("idle")
  const [githubStatus, setGithubStatus] = useState<SignUpStatus>("idle")
  const [giteeStatus, setGiteeStatus] = useState<SignUpStatus>("idle")
  const [passkeyStatus, setPasskeyStatus] = useState<SignUpStatus>("idle")
  const [errorMessage, setErrorMessage] = useState<string | undefined>(
    error
      ? authRedirectError(error, "魔法链接无效或已过期，请重新获取。")
      : undefined
  )
  const [emailError, setEmailError] = useState<string | undefined>()
  const [passwordError, setPasswordError] = useState<string | undefined>()
  const [confirmError, setConfirmError] = useState<string | undefined>()

  const isBusy =
    status === "loading" ||
    githubStatus === "loading" ||
    giteeStatus === "loading" ||
    passkeyStatus === "loading"

  function clearFieldErrors() {
    setEmailError(undefined)
    setPasswordError(undefined)
    setConfirmError(undefined)
  }

  function updateValues(next: SignUpValues) {
    setValues(next)
    if (status === "error" || status === "success") setStatus("idle")
    setErrorMessage(undefined)
    clearFieldErrors()
  }

  function goToAuth() {
    setStep("auth")
    setOtp("")
    setOtpSent(false)
    setStatus("idle")
    setErrorMessage(undefined)
    clearFieldErrors()
    setValues((current) => ({
      ...current,
      password: "",
      confirmPassword: "",
    }))
  }

  function switchMode(next: Mode) {
    setMode(next)
    setMethod("password")
    setStep("auth")
    setOtp("")
    setOtpSent(false)
    setStatus("idle")
    setErrorMessage(undefined)
    clearFieldErrors()
    setValues((current) => ({
      ...current,
      password: "",
      confirmPassword: "",
      terms: false,
    }))
  }


  function finishLogin() {
    setStatus("success")
    toast.success("登录成功")
    onSuccess?.()
    router.push(callbackUrl)
    router.refresh()
  }

  useEffect(() => {
    if (
      typeof PublicKeyCredential === "undefined" ||
      !PublicKeyCredential.isConditionalMediationAvailable
    ) {
      return
    }

    let cancelled = false

    void PublicKeyCredential.isConditionalMediationAvailable().then(
      (available) => {
        if (!available || cancelled) return
        void authClient.signIn.passkey({ autoFill: true }).then((result) => {
          if (cancelled || result.error || !result.data) return
          finishLogin()
        })
      }
    )

    return () => {
      cancelled = true
    }
    // Conditional UI is a one-shot browser prompt on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only WebAuthn autofill
  }, [])

  async function handleSignUp(next: SignUpValues) {
    setStatus("loading")
    setErrorMessage(undefined)
    const { error: signUpError } = await authClient.signUp.email({
      name: next.name.trim() || next.email.split("@")[0] || "User",
      email: next.email,
      password: next.password,
      callbackURL: callbackUrl,
    })
    if (signUpError) {
      setStatus("error")
      setErrorMessage(formAuthError(signUpError.message, "注册失败"))
      return
    }
    setValues(next)
    setOtp("")
    setOtpSent(true)
    setStatus("idle")
    setStep("verify-email")
    toast.success("验证码已发送，请查收邮箱")
  }

  async function handlePasswordSignIn() {
    const identifierResult = validateIdentifier(values.email)
    if (!identifierResult.ok || !identifierResult.kind) {
      setEmailError(identifierResult.error)
      return
    }
    if (!values.password) {
      setPasswordError("请输入密码。")
      return
    }

    setStatus("loading")
    setErrorMessage(undefined)


    const { error: signInError } = await authClient.signIn.email({
      email: values.email,
      password: values.password,
      callbackURL: callbackUrl,
    })
    if (signInError) {
      if (signInError.code === "EMAIL_NOT_VERIFIED") {
        setOtp("")
        setOtpSent(true)
        setStatus("idle")
        setStep("verify-email")
        toast.success("请先验证邮箱，验证码已发送")
        return
      }
      setStatus("error")
      setErrorMessage(formAuthError(signInError.message, "登录失败"))
      return
    }
    finishLogin()
  }

  async function handleSendOtp() {
    const identifierResult = validateIdentifier(values.email)
    if (!identifierResult.ok || !identifierResult.kind) {
      setEmailError(identifierResult.error)
      return
    }

    setStatus("loading")
    setErrorMessage(undefined)


    const { error: sendError } = await authClient.emailOtp.sendVerificationOtp({
      email: values.email,
      type: "sign-in",
    })
    if (sendError) {
      setStatus("error")
      setErrorMessage(formAuthError(sendError.message, "验证码发送失败"))
      return
    }
    setOtp("")
    setOtpSent(true)
    setStatus("idle")
    toast.success("验证码已发送，请查收邮箱")
  }

  async function handleOtpSignIn() {
    const identifierResult = validateIdentifier(values.email)
    if (!identifierResult.ok || !identifierResult.kind) {
      setEmailError(identifierResult.error)
      return
    }

    setStatus("loading")
    setErrorMessage(undefined)


    const { error: otpError } = await authClient.signIn.emailOtp({
      email: values.email,
      otp,
      name: values.name.trim() || values.email.split("@")[0] || "User",
    })
    if (otpError) {
      setStatus("error")
      setErrorMessage(formAuthError(otpError.message, "验证码登录失败"))
      return
    }
    finishLogin()
  }

  async function handleMagicLink() {
    const identifierResult = validateIdentifier(values.email)
    if (!identifierResult.ok || identifierResult.kind !== "email") {
      setEmailError(identifierResult.error ?? "请输入邮箱。")
      return
    }

    setStatus("loading")
    setErrorMessage(undefined)
    const { error: magicError } = await authClient.signIn.magicLink({
      email: values.email,
      name: values.name.trim() || values.email.split("@")[0] || "User",
      callbackURL: callbackUrl,
      errorCallbackURL: "/login",
    })
    if (magicError) {
      setStatus("error")
      setErrorMessage(formAuthError(magicError.message, "魔法链接发送失败"))
      return
    }
    setStatus("idle")
    setStep("magic-sent")
  }

  async function handleVerifyEmail() {
    setStatus("loading")
    setErrorMessage(undefined)
    const { error: verifyError } = await authClient.emailOtp.verifyEmail({
      email: values.email,
      otp,
    })
    if (verifyError) {
      setStatus("error")
      setErrorMessage(formAuthError(verifyError.message, "验证失败"))
      return
    }

    const { error: signInError } = await authClient.signIn.email({
      email: values.email,
      password: values.password,
      callbackURL: callbackUrl,
    })
    if (signInError) {
      setMode("sign-in")
      setMethod("password")
      goToAuth()
      setStatus("error")
      setErrorMessage(
        formAuthError(signInError.message, "验证成功，但自动登录失败，请重新登录")
      )
      return
    }
    finishLogin()
  }

  async function handleResendVerification() {
    setStatus("loading")
    setErrorMessage(undefined)
    const { error: sendError } = await authClient.emailOtp.sendVerificationOtp({
      email: values.email,
      type: "email-verification",
    })
    if (sendError) {
      setStatus("error")
      setErrorMessage(formAuthError(sendError.message, "验证码发送失败"))
      return
    }
    setStatus("idle")
    toast.success("验证码已重新发送")
  }

  async function handleRequestPasswordReset() {
    const identifierResult = validateIdentifier(values.email)
    if (!identifierResult.ok || !identifierResult.kind) {
      setEmailError(identifierResult.error)
      return
    }

    setStatus("loading")
    setErrorMessage(undefined)


    const { error: resetError } =
      await authClient.emailOtp.requestPasswordReset({ email: values.email })
    if (resetError) {
      setStatus("error")
      setErrorMessage(formAuthError(resetError.message, "验证码发送失败"))
      return
    }
    setOtp("")
    setOtpSent(true)
    setStatus("idle")
    toast.success("验证码已发送，请查收邮箱")
  }

  async function handleResetPassword() {
    if (!values.password) {
      setPasswordError("请设置新密码。")
      return
    }
    if (values.password.length < 8) {
      setPasswordError("密码至少 8 位。")
      return
    }
    if (!values.confirmPassword) {
      setConfirmError("请确认新密码。")
      return
    }
    if (values.password !== values.confirmPassword) {
      setConfirmError("两次密码不一致。")
      return
    }

    const identifierResult = validateIdentifier(values.email)
    if (!identifierResult.ok || !identifierResult.kind) {
      setEmailError(identifierResult.error)
      return
    }

    setStatus("loading")
    setErrorMessage(undefined)


    const { error: resetError } = await authClient.emailOtp.resetPassword({
      email: values.email,
      otp,
      password: values.password,
    })
    if (resetError) {
      setStatus("error")
      setErrorMessage(formAuthError(resetError.message, "重置密码失败"))
      return
    }
    toast.success("密码已重置，请登录")
    setMode("sign-in")
    setMethod("password")
    goToAuth()
  }

  async function handlePasskeySignIn() {
    setPasskeyStatus("loading")
    setErrorMessage(undefined)
    const { data, error: passkeyError } = await authClient.signIn.passkey()
    if (passkeyError) {
      if (isPasskeyCancelled(passkeyError)) {
        setPasskeyStatus("idle")
        return
      }
      setPasskeyStatus("error")
      setErrorMessage(formAuthError(passkeyError.message, "通行密钥登录失败"))
      return
    }
    if (data) {
      setPasskeyStatus("success")
      finishLogin()
    }
  }

  async function handleGithubSignIn() {
    setGithubStatus("loading")
    const { error: githubError } = await authClient.signIn.social({
      provider: "github",
      callbackURL: callbackUrl,
      errorCallbackURL: "/account-link",
    })
    if (githubError) {
      setGithubStatus("error")
      setErrorMessage(formAuthError(githubError.message, "GitHub 登录失败"))
      return
    }
  }

  async function handleGiteeSignIn() {
    setGiteeStatus("loading")
    const { error: giteeError } = await authClient.signIn.social({
      provider: "gitee",
      callbackURL: callbackUrl,
      errorCallbackURL: "/account-link",
    })
    if (giteeError) {
      setGiteeStatus("error")
      setErrorMessage(formAuthError(giteeError.message, "Gitee 登录失败"))
      return
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (step === "verify-email") {
      void handleVerifyEmail()
      return
    }
    if (step === "forgot-password") {
      if (!otpSent) {
        void handleRequestPasswordReset()
        return
      }
      void handleResetPassword()
      return
    }
    if (method === "password") {
      void handlePasswordSignIn()
      return
    }
    if (method === "otp") {
      if (!otpSent) {
        void handleSendOtp()
        return
      }
      void handleOtpSignIn()
      return
    }
    void handleMagicLink()
  }

  const maskedIdentifier = maskIdentifier(values.email, "email")

  const identifierLabel = "邮箱"

  const identifierIcon = <Mail />

  const title = {
    auth: "登录",
    "verify-email": "验证邮箱",
    "forgot-password": "重置密码",
    "magic-sent": "查收邮件",
  }[step]

  const description = {
    auth: undefined,
    "verify-email": `验证码已发送到 ${maskedIdentifier}，5 分钟内有效。`,
    "forgot-password": otpSent
      ? `输入发到 ${maskedIdentifier} 的验证码，并设置新密码。`
      : "输入注册邮箱，我们会发送重置验证码。",
    "magic-sent": `登录链接已发送到 ${maskedIdentifier}，10 分钟内有效。`,
  }[step]

  const showSignUp = mode === "sign-up" && step === "auth"

  const viewId = showSignUp
    ? "signup"
    : step === "magic-sent"
      ? "magic-sent"
      : "signin"

  return (
    <AuthCard viewId={viewId} embedded={embedded}>
      {showSignUp ? (
        <SignUpForm
          className={SIGN_UP_NESTED_CLASS}
          values={values}
          onValuesChange={updateValues}
          status={status}
          errorMessage={errorMessage}
          onSubmit={handleSignUp}
          footer={
            <AuthFooter
              passkeyStatus={passkeyStatus}
              onPasskey={handlePasskeySignIn}
              githubStatus={githubStatus}
              onGithub={handleGithubSignIn}
              githubEnabled={githubEnabled}
              giteeStatus={giteeStatus}
              onGitee={handleGiteeSignIn}
              giteeEnabled={giteeEnabled}
              disabled={isBusy}
              prompt="已有账号？"
              actionLabel="登录"
              onAction={() => switchMode("sign-in")}
            />
          }
          classNames={{ footer: "flex flex-col gap-4" }}
        />
      ) : step === "magic-sent" ? (
        <div className="flex flex-col gap-5">
          <AuthHeader title={title} description={description} />
          <Button type="button" variant="outline" size="lg" onClick={goToAuth}>
            返回登录
          </Button>
        </div>
      ) : (
        <form noValidate onSubmit={handleSubmit} className="flex flex-col">
          <AuthHeader title={title} description={description} />

          <HeightReveal show={Boolean(errorMessage)} id="error">
            {errorMessage ? <FormBanner message={errorMessage} /> : null}
          </HeightReveal>

          <HeightReveal show={step === "auth"} id="method-toggle">
            <AuthMethodToggle
              value={method}
              disabled={isBusy}
              onChange={(next) => {
                if (next === method) return
                setMethod(next)
                setOtp("")
                setOtpSent(false)
                setStatus("idle")
                setErrorMessage(undefined)
                clearFieldErrors()
              }}
            />
          </HeightReveal>

          <HeightReveal show={step !== "verify-email"} id="email">
            <Input
              label={identifierLabel}
              type="email"
              inputMode="email"
              autoComplete={step === "auth" ? "username webauthn" : "email"}
              placeholder="请输入邮箱"
              leftIcon={identifierIcon}
              disabled={isBusy || (step === "forgot-password" && otpSent)}
              value={values.email}
              onChange={(email) => {
                updateValues({ ...values, email })
                setOtpSent(false)
              }}
              error={emailError}
            />
          </HeightReveal>

          <HeightReveal
            show={step === "auth" && method === "password"}
            id="password"
          >
            <div className="flex flex-col gap-2">
              <PasswordField
                label="密码"
                autoComplete="current-password webauthn"
                placeholder="输入密码"
                disabled={isBusy}
                value={values.password}
                onChange={(password) => updateValues({ ...values, password })}
                error={passwordError}
              />
              <button
                type="button"
                className="self-start px-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                onClick={() => {
                  setStep("forgot-password")
                  setOtp("")
                  setOtpSent(false)
                  setStatus("idle")
                  setErrorMessage(undefined)
                  clearFieldErrors()
                  setValues((current) => ({
                    ...current,
                    password: "",
                    confirmPassword: "",
                  }))
                }}
              >
                忘记密码？
              </button>
            </div>
          </HeightReveal>

          <HeightReveal
            show={step === "forgot-password" && otpSent}
            id="reset-fields"
          >
            <div className="flex flex-col gap-5">
              <OtpField otp={otp} onOtpChange={setOtp} disabled={isBusy} />
              <PasswordField
                label="新密码"
                autoComplete="new-password"
                placeholder="至少 8 位"
                disabled={isBusy}
                value={values.password}
                onChange={(password) => updateValues({ ...values, password })}
                error={passwordError}
              />
              <PasswordField
                label="确认新密码"
                autoComplete="new-password"
                placeholder="再输入一次新密码"
                disabled={isBusy}
                value={values.confirmPassword}
                onChange={(confirmPassword) =>
                  updateValues({ ...values, confirmPassword })
                }
                error={confirmError}
              />
            </div>
          </HeightReveal>

          <HeightReveal
            show={
              step === "verify-email" ||
              (step === "auth" && method === "otp" && otpSent)
            }
            id="otp"
          >
            <OtpField otp={otp} onOtpChange={setOtp} disabled={isBusy} />
          </HeightReveal>

          <div className="pt-5">
            <StatefulButton
              type="submit"
              size="lg"
              state={status}
              loadingText="请稍候"
              successText="完成"
              errorText="请重试"
              disabled={
                (step === "verify-email" && otp.length !== 6) ||
                (step === "auth" &&
                  method === "otp" &&
                  otpSent &&
                  otp.length !== 6) ||
                (step === "forgot-password" && otpSent && otp.length !== 6)
              }
              className="w-full"
            >
              {submitLabel({ step, method, otpSent })}
            </StatefulButton>
          </div>

          <HeightReveal show={step === "verify-email"} id="verify-actions">
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="ghost"
                size="lg"
                disabled={isBusy}
                onClick={() => void handleResendVerification()}
              >
                重新发送验证码
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={isBusy}
                onClick={goToAuth}
              >
                返回
              </Button>
            </div>
          </HeightReveal>

          <HeightReveal show={step === "forgot-password"} id="forgot-back">
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={isBusy}
              onClick={goToAuth}
            >
              返回登录
            </Button>
          </HeightReveal>

          <HeightReveal show={step === "auth"} id="footer">
            <AuthFooter
              passkeyStatus={passkeyStatus}
              onPasskey={handlePasskeySignIn}
              githubStatus={githubStatus}
              onGithub={handleGithubSignIn}
              githubEnabled={githubEnabled}
              giteeStatus={giteeStatus}
              onGitee={handleGiteeSignIn}
              giteeEnabled={giteeEnabled}
              disabled={isBusy}
              prompt="还没有账号？"
              actionLabel="注册"
              onAction={() => switchMode("sign-up")}
            />
          </HeightReveal>
        </form>
      )}
    </AuthCard>
  )
}

function AuthCard({
  children,
  viewId,
  embedded,
}: {
  children: ReactNode
  viewId: string
  embedded: boolean
}) {
  return (
    <div className={embedded ? "flex w-full flex-col" : AUTH_CARD_CLASS}>
      <AutoHeight id={viewId}>{children}</AutoHeight>
    </div>
  )
}

function AutoHeight({ id, children }: { id: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  const innerRef = useRef<HTMLDivElement>(null)
  const prevHeightRef = useRef(0)
  const isFirst = useRef(true)
  const heightMv = useMotionValue(0)
  const [clip, setClip] = useState(false)

  useLayoutEffect(() => {
    const el = innerRef.current
    if (!el) return

    const next = el.getBoundingClientRect().height
    if (isFirst.current) {
      isFirst.current = false
      prevHeightRef.current = next
      heightMv.set(next)
      return
    }

    const from = prevHeightRef.current
    if (reduce || Math.abs(from - next) < 0.5) {
      prevHeightRef.current = next
      heightMv.set(next)
      setClip(false)
      return
    }

    prevHeightRef.current = next
    heightMv.set(from)
    setClip(true)
    const controls = animate(heightMv, next, {
      ...HEIGHT_TRANSITION,
      onComplete: () => {
        setClip(false)
        prevHeightRef.current =
          innerRef.current?.getBoundingClientRect().height ?? next
      },
    })
    return () => {
      controls.stop()
      prevHeightRef.current = heightMv.get()
    }
  }, [heightMv, id, reduce])

  useLayoutEffect(() => {
    if (clip) return
    const el = innerRef.current
    if (!el) return
    prevHeightRef.current = el.getBoundingClientRect().height
  })

  return (
    <motion.div
      style={{
        height: clip ? heightMv : "auto",
        overflow: clip ? "hidden" : undefined,
      }}
    >
      <div ref={innerRef}>{children}</div>
    </motion.div>
  )
}

function HeightReveal({
  show,
  id,
  children,
}: {
  show: boolean
  id: string
  children: ReactNode
}) {
  const reduce = useReducedMotion()

  return (
    <AnimatePresence initial={false}>
      {show ? (
        <motion.div
          key={id}
          initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
          animate={reduce ? { opacity: 1 } : { height: "auto", opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
          transition={reduce ? { duration: 0 } : HEIGHT_TRANSITION}
          style={{ overflow: "hidden" }}
        >
          <div className="px-1.5 pt-5">{children}</div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

function AuthHeader({
  title,
  description,
}: {
  title: string
  description?: string
}) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-lg font-semibold tracking-tight text-foreground">
        {title}
      </h2>
      {description ? (
        <p className="text-sm text-muted-foreground">{description}</p>
      ) : null}
    </div>
  )
}

function FormBanner({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-2xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
    >
      {message}
    </p>
  )
}

function AuthDivider() {
  return (
    <div className="flex items-center gap-3">
      <Separator className="flex-1" />
      <span className="text-xs text-muted-foreground">或</span>
      <Separator className="flex-1" />
    </div>
  )
}

function PasskeySignInButton({
  status,
  onClick,
  disabled,
}: {
  status: SignUpStatus
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full"
      disabled={disabled || status === "loading"}
      onClick={onClick}
    >
      {status === "loading" ? <Spinner /> : <Fingerprint className="size-4" />}
      使用通行密钥登录
    </Button>
  )
}

function GithubSignInButton({
  status,
  onClick,
  disabled,
}: {
  status: SignUpStatus
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full"
      disabled={disabled || status === "loading"}
      onClick={onClick}
    >
      {status === "loading" ? <Spinner /> : <GitHubIcon />}
      使用 GitHub 登录
    </Button>
  )
}

function GiteeSignInButton({
  status,
  onClick,
  disabled,
}: {
  status: SignUpStatus
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full"
      disabled={disabled || status === "loading"}
      onClick={onClick}
    >
      {status === "loading" ? <Spinner /> : <GiteeIcon />}
      使用 Gitee 登录
    </Button>
  )
}

function AuthFooter({
  passkeyStatus,
  onPasskey,
  githubStatus,
  onGithub,
  githubEnabled = true,
  giteeStatus,
  onGitee,
  giteeEnabled = true,
  disabled,
  prompt,
  actionLabel,
  onAction,
}: {
  passkeyStatus: SignUpStatus
  onPasskey: () => void
  githubStatus: SignUpStatus
  onGithub: () => void
  githubEnabled?: boolean
  giteeStatus: SignUpStatus
  onGitee: () => void
  giteeEnabled?: boolean
  disabled?: boolean
  prompt?: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <div className="flex flex-col gap-4">
      <AuthDivider />
      <PasskeySignInButton
        status={passkeyStatus}
        onClick={onPasskey}
        disabled={disabled}
      />
      {githubEnabled ? (
        <GithubSignInButton
          status={githubStatus}
          onClick={onGithub}
          disabled={disabled}
        />
      ) : null}
      {giteeEnabled ? (
        <GiteeSignInButton
          status={giteeStatus}
          onClick={onGitee}
          disabled={disabled}
        />
      ) : null}
      {prompt && actionLabel && onAction ? (
        <p className="text-center text-sm text-muted-foreground">
          {prompt}{" "}
          <button
            type="button"
            className="font-medium text-foreground underline-offset-4 hover:underline"
            onClick={onAction}
          >
            {actionLabel}
          </button>
        </p>
      ) : null}
    </div>
  )
}

function AuthMethodToggle({
  value,
  onChange,
  disabled,
}: {
  value: Method
  onChange: (value: Method) => void
  disabled?: boolean
}) {
  return (
    <Tabs
      variant="pill"
      value={value}
      onValueChange={(next) => {
        if (next === "password" || next === "otp" || next === "magic-link") {
          onChange(next)
        }
      }}
      className="w-full"
    >
      <TabsList className="w-full bg-surface-secondary">
        {AUTH_METHODS.map((item) => (
          <TabsTrigger
            key={item.value}
            value={item.value}
            disabled={disabled}
            className="flex-1"
          >
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

function PasswordField({
  label,
  value,
  onChange,
  disabled,
  autoComplete,
  error,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  autoComplete: string
  error?: string
  placeholder?: string
}) {
  const [reveal, setReveal] = useState(false)

  return (
    <Input
      label={label}
      type={reveal ? "text" : "password"}
      autoComplete={autoComplete}
      placeholder={placeholder}
      leftIcon={<Lock />}
      rightIcon={
        <button
          type="button"
          disabled={disabled}
          onClick={() => setReveal((current) => !current)}
          aria-label={reveal ? "隐藏密码" : "显示密码"}
          className="text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:text-foreground"
        >
          {reveal ? <EyeOff /> : <Eye />}
        </button>
      }
      disabled={disabled}
      value={value}
      onChange={onChange}
      error={error}
    />
  )
}

function OtpField({
  otp,
  onOtpChange,
  disabled,
}: {
  otp: string
  onOtpChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <OTPInput
      length={6}
      value={otp}
      onChange={onOtpChange}
      disabled={disabled}
      autoFocus
      label="验证码"
      aria-label="验证码"
      className="w-full items-center"
    />
  )
}

function submitLabel({
  step,
  method,
  otpSent,
}: {
  step: Step
  method: Method
  otpSent: boolean
}) {
  if (step === "verify-email") return "验证并登录"
  if (step === "forgot-password") {
    return otpSent ? "重置密码" : "发送验证码"
  }
  if (method === "otp") {
    return otpSent ? "登录" : "发送验证码"
  }
  if (method === "magic-link") return "发送登录链接"
  return "登录"
}
