import { zh } from "@better-auth/i18n/locales"

/**
 * 简体中文鉴权错误文案，交给 `@better-auth/i18n` 改写 API 响应里的 `message`。
 * 内置 `zh` 覆盖核心错误码；这里再覆盖为更自然的表述，
 * 并补上邮箱验证码、注册关闭等插件/自定义错误码。
 */
export const zhAuthErrors: Record<string, string> = {
  ...zh,

  USER_NOT_FOUND: "找不到该账号",
  FAILED_TO_CREATE_USER: "创建账号失败，请稍后重试",
  FAILED_TO_CREATE_SESSION: "登录失败，请稍后重试",
  FAILED_TO_UPDATE_USER: "更新账号失败，请稍后重试",
  FAILED_TO_GET_SESSION: "获取登录状态失败，请稍后重试",
  INVALID_PASSWORD: "密码不正确",
  INVALID_EMAIL: "邮箱格式不正确",
  INVALID_EMAIL_OR_PASSWORD: "邮箱或密码不正确",
  INVALID_USER: "账号无效",
  SOCIAL_ACCOUNT_ALREADY_LINKED: "该第三方账号已绑定到其他用户",
  PROVIDER_NOT_FOUND: "不支持该登录方式",
  INVALID_TOKEN: "链接无效或已过期，请重新获取",
  TOKEN_EXPIRED: "链接已过期，请重新获取",
  ID_TOKEN_NOT_SUPPORTED: "当前登录方式不受支持",
  FAILED_TO_GET_USER_INFO: "获取第三方账号信息失败",
  USER_EMAIL_NOT_FOUND: "该第三方账号未提供邮箱",
  EMAIL_NOT_FOUND: "该第三方账号未提供邮箱，请重新授权并允许访问邮箱后再试",
  EMAIL_NOT_VERIFIED: "请先验证邮箱",
  PASSWORD_TOO_SHORT: "密码过短，至少需要 8 位",
  PASSWORD_TOO_LONG: "密码过长",
  USER_ALREADY_EXISTS: "该邮箱已被注册",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "该邮箱已被注册，请使用其他邮箱",
  EMAIL_CAN_NOT_BE_UPDATED: "无法修改邮箱",
  CHANGE_EMAIL_DISABLED: "暂不支持修改邮箱",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "该账号尚未设置密码",
  SESSION_EXPIRED: "登录已过期，请重新登录后再试",
  FAILED_TO_UNLINK_LAST_ACCOUNT: "至少需要保留一种登录方式",
  ACCOUNT_NOT_FOUND: "找不到该绑定账号",
  USER_ALREADY_HAS_PASSWORD: "该账号已设置密码",
  CROSS_SITE_NAVIGATION_LOGIN_BLOCKED: "登录请求被拦截，请从本站重新发起",
  VERIFICATION_EMAIL_NOT_ENABLED: "邮箱验证暂不可用",
  EMAIL_ALREADY_VERIFIED: "邮箱已完成验证",
  EMAIL_MISMATCH: "邮箱不匹配",
  SESSION_NOT_FRESH: "登录状态已过期，请重新登录后再试",
  LINKED_ACCOUNT_ALREADY_EXISTS: "该第三方账号已绑定",
  INVALID_ORIGIN: "请求来源不受信任",
  INVALID_CALLBACK_URL: "回调地址无效",
  INVALID_REDIRECT_URL: "跳转地址无效",
  INVALID_ERROR_CALLBACK_URL: "错误回调地址无效",
  INVALID_NEW_USER_CALLBACK_URL: "注册回调地址无效",
  MISSING_OR_NULL_ORIGIN: "缺少请求来源",
  CALLBACK_URL_REQUIRED: "缺少回调地址",
  FAILED_TO_CREATE_VERIFICATION: "验证信息创建失败，请稍后重试",
  FIELD_NOT_ALLOWED: "包含不允许修改的字段",
  ASYNC_VALIDATION_NOT_SUPPORTED: "不支持该校验方式",
  VALIDATION_ERROR: "提交的信息有误，请检查后重试",
  MISSING_FIELD: "请填写必填项",
  METHOD_NOT_ALLOWED_DEFER_SESSION_REQUIRED: "当前请求方式不受支持",
  BODY_MUST_BE_AN_OBJECT: "请求格式有误",
  PASSWORD_ALREADY_SET: "该账号已设置密码",

  OTP_EXPIRED: "验证码已过期，请重新获取",
  INVALID_OTP: "验证码不正确",
  TOO_MANY_ATTEMPTS: "尝试次数过多，请重新获取验证码",

  PHONE_NUMBER_NOT_VERIFIED: "请先验证手机号",
  INVALID_PHONE_NUMBER: "手机号格式不正确",
  PHONE_NUMBER_ALREADY_EXISTS: "该手机号已被其他账号绑定",
  PHONE_NUMBER_NOT_FOUND: "找不到该手机号对应的账号",
  PHONE_NUMBER_CANNOT_BE_UPDATED: "无法直接修改手机号，请通过验证码绑定",
  PHONE_NUMBER_CANNOT_BE_REMOVED: "无法解除手机号绑定",
  SMS_SEND_FAILED: "发送失败，请稍后尝试",
  INVALID_PHONE_NUMBER_OR_PASSWORD: "手机号或密码不正确",

  EMAIL_PASSWORD_SIGN_UP_DISABLED: "暂未开放注册",

  INVALID_OAUTH_CONFIGURATION: "第三方登录配置无效",
  TOKEN_URL_NOT_FOUND: "第三方登录配置不完整",

  CHALLENGE_NOT_FOUND: "通行密钥校验已过期，请重试",
  YOU_ARE_NOT_ALLOWED_TO_REGISTER_THIS_PASSKEY: "无法绑定该通行密钥",
  FAILED_TO_VERIFY_REGISTRATION: "通行密钥绑定失败，请重试",
  PASSKEY_NOT_FOUND: "找不到该通行密钥",
  AUTHENTICATION_FAILED: "通行密钥验证失败",
  UNABLE_TO_CREATE_SESSION: "登录失败，请稍后重试",
  FAILED_TO_UPDATE_PASSKEY: "更新通行密钥失败",
  PREVIOUSLY_REGISTERED: "该通行密钥已绑定",
  REGISTRATION_CANCELLED: "已取消绑定通行密钥",
  AUTH_CANCELLED: "已取消通行密钥登录",
  UNKNOWN_ERROR: "通行密钥操作失败，请稍后重试",
  SESSION_REQUIRED: "请先登录后再绑定通行密钥",
  RESOLVE_USER_REQUIRED: "无法完成通行密钥绑定",
  RESOLVED_USER_INVALID: "通行密钥绑定的账号无效",
  ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED: "该通行密钥已绑定",
  ERROR_CEREMONY_ABORTED: "已取消操作",
}

const REDIRECT_ERROR_ALIASES: Record<string, string> = {
  signup_disabled: zhAuthErrors.EMAIL_PASSWORD_SIGN_UP_DISABLED,
  new_user_signup_disabled: zhAuthErrors.EMAIL_PASSWORD_SIGN_UP_DISABLED,
  invalid_token: zhAuthErrors.INVALID_TOKEN,
  token_expired: zhAuthErrors.TOKEN_EXPIRED,
  user_not_found: zhAuthErrors.USER_NOT_FOUND,
  failed_to_create_user: zhAuthErrors.FAILED_TO_CREATE_USER,
  failed_to_create_session: zhAuthErrors.FAILED_TO_CREATE_SESSION,
  account_not_linked:
    "该第三方账号对应的邮箱已注册，但尚未绑定。请先用已有方式登录后再绑定。",
  unable_to_link_account: "无法完成账号绑定，请先登录后再试。",
  email_does_not_match:
    "该第三方账号的邮箱与当前账号不一致，无法绑定。",
  account_already_linked_to_different_user:
    "该第三方账号已绑定到其他账号。",
  oauth_provider_not_found: "不支持该登录方式。",
  no_code: "第三方登录未返回授权码，请重试。",
  invalid_code: "授权码无效或已过期，请重新发起登录。",
  state_not_found: "登录请求已失效，请重新发起登录。",
  invalid_callback_request: "回调请求无效，请重新发起登录。",
  unable_to_get_user_info: "获取第三方账号信息失败，请稍后重试。",
}

/**
 * 翻译 OAuth / 魔法链接回调 URL 上的 `error` 参数。
 * `authClient` / `auth.api` 返回的 JSON 错误已由 i18n 插件改写 `message`，不必再走这里。
 */
export function authRedirectError(
  code: string,
  fallback = "操作失败，请稍后重试"
): string {
  return (
    zhAuthErrors[code] ??
    zhAuthErrors[code.toUpperCase()] ??
    REDIRECT_ERROR_ALIASES[code] ??
    fallback
  )
}
