import type { Metadata } from "next";
import Link from "next/link";

import {
  LegalList,
  LegalPage,
  LegalSection,
} from "@/components/legal-page";

export const metadata: Metadata = {
  title: "服务条款",
  description: "FAKE POD NANO 社区服务条款",
};

const linkClass =
  "text-foreground underline underline-offset-4 hover:text-accent";

export default function TermsPage() {
  return (
    <LegalPage title="服务条款" effectiveDate="2026 年 12 月 20 日">
      <section className="flex flex-col gap-3 text-sm leading-relaxed text-muted">
        <p>
          欢迎使用 FAKE POD NANO
          社区（以下简称「本平台」或「我们」）。本平台是第三方爱好者社区，提供
          FakePodNano 固件分享、项目展示与在线烧录服务，由个人爱好者 sAkura-IO
          运营，与硬件设计者「萨那兰的黄昏」没有隶属或授权关系，也不代表其官方立场。
        </p>
        <p>
          请在注册或使用前仔细阅读本条款。你勾选同意或使用本平台服务，即表示你已阅读并接受本条款以及
          <Link href="/privacy" className={linkClass}>
            《隐私政策》
          </Link>
          。
        </p>
      </section>

      <LegalSection title="一、服务内容">
        <p>
          本平台提供项目与固件分享、README 与图片附件展示、评论交流、浏览器内在线烧录（Web
          Serial）以及项目令牌 API（用于 CI 自动发布）等功能。
        </p>
        <LegalList
          items={[
            "在线烧录由你的浏览器直接连接设备并写入固件，固件文件从本平台下载后在你自己的浏览器与设备之间传输，本平台无法控制也无法保证烧录结果。",
            "我们可能根据运营需要调整、暂停或终止部分或全部服务，并会在合理范围内提前公告；紧急维护或安全事件除外。",
          ]}
        />
      </LegalSection>

      <LegalSection title="二、账号">
        <LegalList
          items={[
            "注册需使用有效邮箱并完成邮箱验证；你也可以使用 GitHub、Gitee、通行密钥（passkey）或邮箱魔法链接登录。",
            "请妥善保管密码、通行密钥、邮箱验证码与项目令牌，不得出租、出借或转让账号。因保管不当造成的损失由你自行承担。",
            "发现账号被盗用或存在安全漏洞，请及时通知我们。",
            "注册信息（尤其是邮箱）应真实有效；昵称、头像等资料不得冒充他人，不得包含违法或侵权内容。",
          ]}
        />
      </LegalSection>

      <LegalSection title="三、用户内容">
        <LegalList
          items={[
            "你发布的项目资料、README、固件、图片、附件、评论等内容（「用户内容」）的权利归你或原权利人所有。",
            "为运营、展示与分发本平台，你授予我们一项全球范围、非独占、免费、可转授权的许可，用于存储、复制、展示和提供下载你公开发布的用户内容。你删除内容后，我们会在合理期限内停止展示并从存储中清除，备份与缓存除外。",
            "你承诺对用户内容拥有合法权利，发布内容不侵犯他人知识产权、隐私权等权益，不含恶意代码、违法信息，也不得误导他人将第三方固件当作官方固件。",
            "固件与工具由用户上传分享，我们不对其安全性、可用性、合法性作保证。下载、烧录和使用任何固件均由你自行判断并承担风险，包括设备变砖、数据丢失等。",
          ]}
        />
      </LegalSection>

      <LegalSection title="四、使用规范">
        <p>不得利用本平台从事以下行为：</p>
        <LegalList
          items={[
            "违反法律法规或侵害他人合法权益；",
            "上传病毒、木马或其他恶意固件、文件，或未经授权访问他人设备、账号或平台系统；",
            "未经授权抓取、爬取本平台数据，滥用 API 或项目令牌，绕过容量与频率限制，或干扰服务正常运行；",
            "冒充硬件作者、官方或他人发布内容；",
            "发布垃圾广告、恶意引流，或与平台主题无关的内容。",
          ]}
        />
        <p>
          违反上述规范的，我们可以删除内容、限制功能、吊销令牌、暂停或注销账号，并保留追究法律责任的权利。
        </p>
      </LegalSection>

      <LegalSection title="五、知识产权">
        <LegalList
          items={[
            "本平台的名称、界面与代码归运营者或相应权利人所有；平台源码开源于 github.com/sAkura-IO-com/fakepod-community。",
            "FakePodNano 的硬件设计、名称及相关内容的版权归原作者「萨那兰的黄昏」所有。",
          ]}
        />
      </LegalSection>

      <LegalSection title="六、免责与责任限制">
        <LegalList
          items={[
            "本平台按「现状」提供，不作明示或默示保证，包括内容准确、不侵权、服务不中断等。",
            "在适用法律允许的最大范围内，我们不对因使用或无法使用本平台造成的间接、附带、特殊或惩罚性损失负责，也不对用户上传的固件、文件或评论承担责任。",
            "因不可抗力、网络故障或第三方服务（云托管、数据库、对象存储、邮件服务等）中断导致的服务不可用，我们会尽力恢复，但不承担由此产生的赔偿责任。",
          ]}
        />
      </LegalSection>

      <LegalSection title="七、服务变更与终止">
        <LegalList
          items={[
            "你可以随时停止使用本平台；如需注销账号，可通过本页末尾的联系方式联系我们。",
            "本条款可能因功能或法律变化而更新，更新后会在本页面公布并注明生效日期，重大变更会通过站内提示或邮件告知。更新生效后继续使用本平台，视为接受更新后的条款。",
          ]}
        />
      </LegalSection>

      <LegalSection title="八、其他">
        <LegalList
          items={[
            "本条款适用中华人民共和国法律。发生争议应先友好协商；协商不成的，提交运营者所在地有管辖权的人民法院解决。",
            "本条款任何条目被认定无效或不可执行，不影响其他条目的效力。",
            <>
              联系方式：通过{" "}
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
            </>,
          ]}
        />
      </LegalSection>
    </LegalPage>
  );
}
