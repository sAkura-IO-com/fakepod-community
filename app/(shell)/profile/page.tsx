import { Suspense } from "react";
import { headers } from "next/headers";

import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getPasskeyAuthenticatorIcon,
  getPasskeyAuthenticatorName,
  isCustomPasskeyName,
} from "@/lib/better-auth/passkey-authenticator";
import { auth } from "@/lib/auth";
import { requireUser } from "@/lib/session";

import { ProfileSettings, type ProfilePasskeyData } from "./profile-settings";

function toProfilePasskey(passkey: {
  id: string;
  name?: string | null;
  aaguid?: string | null;
  createdAt?: Date | string | null;
  backedUp?: boolean | null;
  deviceType?: string | null;
}): ProfilePasskeyData {
  const authenticator = getPasskeyAuthenticatorName(passkey.aaguid);
  const storedName = passkey.name?.trim() ?? "";
  const customName = isCustomPasskeyName(storedName, passkey.aaguid)
    ? storedName
    : null;
  const createdAt =
    passkey.createdAt instanceof Date
      ? passkey.createdAt.toISOString().slice(0, 10)
      : typeof passkey.createdAt === "string"
        ? passkey.createdAt.slice(0, 10)
        : null;

  return {
    id: passkey.id,
    name: customName,
    authenticator,
    iconSrc: getPasskeyAuthenticatorIcon(passkey.aaguid) ?? null,
    createdAt,
    synced: Boolean(passkey.backedUp),
    deviceBound: passkey.deviceType === "singleDevice",
  };
}

function ProfileFallback() {
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-5">
      <Skeleton className="h-28 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
    </div>
  );
}

async function ProfileContent() {
  const session = await requireUser("/profile");
  const requestHeaders = await headers();
  const [accounts, passkeys] = await Promise.all([
    auth.api.listUserAccounts({
      headers: requestHeaders,
    }),
    auth.api.listPasskeys({
      headers: requestHeaders,
    }),
  ]);

  const hasCredential = accounts.some(
    (account: { providerId: string }) => account.providerId === "credential",
  );
  const linkedAccounts = accounts
    .filter(
      (account: { providerId: string }) => account.providerId !== "credential",
    )
    .map((account: { id: string; providerId: string }) => ({
      id: account.id,
      providerId: account.providerId,
    }));

  return (
    <div className="p-4 sm:p-5">
      <ProfileSettings
        name={session.user.name}
        email={session.user.email}
        emailVerified={Boolean(session.user.emailVerified)}
        image={session.user.image ?? null}
        hasCredential={hasCredential}
        passkeys={passkeys.map(toProfilePasskey)}
        linkedAccounts={linkedAccounts}
        githubEnabled={Boolean(
          process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET,
        )}
        giteeEnabled={Boolean(
          process.env.GITEE_CLIENT_ID && process.env.GITEE_CLIENT_SECRET,
        )}
      />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <PageShell>
      <PageHeader title="个人设置" />
      <Suspense fallback={<ProfileFallback />}>
        <ProfileContent />
      </Suspense>
    </PageShell>
  );
}
