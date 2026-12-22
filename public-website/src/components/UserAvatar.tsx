import { useTelegramWebApp } from "@/hooks/use-telegram-webapp";
import { useSession } from "@/hooks/use-session";

export function UserAvatar({ size = "sm" }: { size?: "sm" | "md" }) {
  const { user: tgUser } = useTelegramWebApp();
  const { data: session } = useSession();

  const photoUrl = tgUser?.photo_url || session?.user?.photoUrl;
  const firstName = tgUser?.first_name || session?.user?.firstName || "U";
  const lastName = tgUser?.last_name || session?.user?.lastName || "";
  const initials = `${firstName[0] || ""}${lastName[0] || ""}`.toUpperCase() || "U";

  const dim = size === "md" ? "h-9 w-9 text-xs" : "h-8 w-8 text-[11px]";

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={firstName}
        className={`${dim} shrink-0 rounded-full border border-border object-cover ring-1 ring-brand/30`}
      />
    );
  }

  return (
    <div
      title={firstName}
      className={`${dim} shrink-0 grid place-content-center rounded-full border border-border bg-brand/15 font-semibold text-brand`}
    >
      {initials}
    </div>
  );
}
