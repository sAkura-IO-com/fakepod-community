import type { Metadata } from "next";
import Link from "next/link";

import {
  LegalList,
  LegalPage,
  LegalSection,
} from "@/components/legal-page";

export const metadata: Metadata = {
  title: "隐私政策",
  description: "FAKE POD NANO 社区隐私政策",
};

const linkClass =
  "text-foreground underline underline-offset-4 hover:text-accent";

export default function PrivacyPage() {
  return (
    <LegalPage title="隐私政策" effectiveDate="2026 年 12 月 20 日">
      <section className="flex flex-col gap-3 text-sm leading-relaxed text-muted">
        <p>
          本政策说明 FAKE POD NANO 社区（fakepods31.sakura-io.com）如何收集、使用、存储和保护你的个人信息。本平台由个人爱好者
          sAkura-IO 运营，请结合
          <Link href="/terms" className={linkClass}>
            《服务条款》
          </Link>
          一起阅读。
        </p>
      </section>

      <LegalSection title="一、我们收集的信息">
        <LegalList
          items={[
            "账号信息：邮箱、昵称、头像（可选上传）、邮箱验证状态、账号角色、注册与更新时间。密码只保存不可逆哈希，不保存明文。",
            "第三方登录信息：使用 GitHub 或 Gitee 登录时，我们会获取你授权范围内的账号标识、昵称、头像与邮箱（取决于你的授权范围），并保存访问令牌以维持绑定关系。是否绑定由你决定。",
            "通行密钥：注册 passkey 时只保存公钥凭据、设备类型等元数据，不接触也不保存指纹、面容等生物特征。",
            "登录与会话：会话令牌（保存于 Cookie）、IP 地址、浏览器 User-Agent、签发与过期时间，用于维持登录与基本安全风控。",
            "你发布的内容：项目与固件、README、仓库链接、封面与画廊图片、工具附件、评论、分类，以及项目令牌的名称、前缀、哈希与最近使用时间。这些内容会公开展示（评论显示发表时的昵称，邮箱不会公开展示）。",
            "服务日志与统计：访问请求的常规服务器日志，以及匿名化的页面访问量与性能统计（Vercel Analytics、Speed Insights，不使用 Cookie 识别个人）。",
          ]}
        />
      </LegalSection>

      <LegalSection title="二、我们如何使用信息">
        <p>
          用于注册登录与身份验证；发送验证码、魔法链接与邮箱变更通知；展示与分发你发布的内容；提供在线烧录所需的固件下载；提供项目令牌
          API；维护安全、排查故障、处理举报与违规行为；汇总匿名统计以改进服务。
          我们不会将你的个人信息用于广告投放，也不会出售给第三方。
        </p>
      </LegalSection>

      <LegalSection title="三、Cookie 与本地存储">
        <LegalList
          items={[
            "登录会话 Cookie：维持登录状态所必需，无法关闭。",
            "主题偏好保存在浏览器本地存储（localStorage）。",
            "站点离线缓存（Service Worker）会缓存公开页面与静态资源，不缓存需要登录的页面，你可以在浏览器中清除。",
            "本站不使用第三方广告追踪 Cookie。",
          ]}
        />
      </LegalSection>

      <LegalSection title="四、共享、委托处理与公开">
        <LegalList
          items={[
            "公开内容：昵称、头像、项目、固件、图片、附件与评论对所有访问者可见。请勿在公开内容中填写个人敏感信息。",
            "基础设施服务商：我们使用 Vercel（站点托管）、Neon（PostgreSQL 数据库）、Cloudflare R2（对象存储）与 Resend（发送邮件），这些服务商按其隐私政策在境外处理并存储数据。",
            "第三方登录：GitHub、Gitee 会按你发起的授权向我们提供账号资料，用于登录本平台。",
            "除法律要求或为保护本平台与用户合法权益所必需外，我们不会向其他人共享你的个人信息。",
          ]}
        />
      </LegalSection>

      <LegalSection title="五、存储地点与期限">
        <LegalList
          items={[
            "数据存储在服务商位于中华人民共和国境外的服务器上，使用本平台即表示你了解并同意该跨境存储。",
            "账号信息在账号存续期间保存；服务日志按运维需要短期保存，随后删除或匿名化。",
            "注销账号后，账号资料、登录会话、你发布的项目及随项目上传的固件、图片、附件、评论将被删除；已发表的评论会保留并显示发表时的昵称快照，以维持讨论完整，如需一并删除可在注销前自行删除或联系我们。备份中的副本会在备份周期内逐步清除。",
          ]}
        />
      </LegalSection>

      <LegalSection title="六、安全">
        <LegalList
          items={[
            "全站使用 HTTPS；密码、验证码与登录凭据只保存哈希；项目令牌只保存哈希与前缀；服务端操作逐次校验登录态与权限。",
            "但没有任何系统能保证绝对安全。如发生数据安全事件，我们会按法律要求告知并向主管部门报告。",
          ]}
        />
      </LegalSection>

      <LegalSection title="七、你的权利">
        <LegalList
          items={[
            "你可以随时在「个人设置」查看和修改昵称、头像、邮箱、密码、通行密钥与绑定的登录方式，也可以退出登录。",
            "你可以要求查阅、复制、更正或删除你的个人信息，或撤回同意（撤回不影响此前的基于同意的处理）。注销账号及删除数据请通过本页末尾的联系方式提出，我们会在核实身份后处理。",
            "未满 14 周岁的儿童请在监护人同意和指导下使用本平台；如发现未经监护人同意收集了儿童个人信息，我们会尽快删除。",
          ]}
        />
      </LegalSection>

      <LegalSection title="八、政策更新">
        <p>
          本政策更新后会在本页面公布并注明生效日期；重大变化会通过站内提示或邮件方式告知。
        </p>
      </LegalSection>

      <LegalSection title="九、联系我们">
        <p>
          对个人信息处理有任何疑问或请求，可以通过{" "}
          <a
            href="https://github.com/sAkura-IO-com/fakepod-community/issues"
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            GitHub Issues
          </a>{" "}
          或{" "}
          <a
            href="https://space.bilibili.com/358071887"
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            B 站私信
          </a>{" "}
          联系运营者 sAkura-IO。
        </p>
      </LegalSection>
    </LegalPage>
  );
}
