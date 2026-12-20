import { formatIstDateTime, type AppNotification } from "@raahrakshak/shared";
import { Bell, Bus, Mail, OctagonAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useNotifications } from "../../lib/queries";
import { EMAIL_STATUS_TEXT } from "../../lib/styles";
import { Button } from "../../components/ui";

const SEEN_STORAGE = "raahrakshak.notificationsSeenAt";

function readSeen(): string {
  try {
    return localStorage.getItem(SEEN_STORAGE) ?? "";
  } catch {
    return "";
  }
}

function writeSeen(value: string): void {
  try {
    localStorage.setItem(SEEN_STORAGE, value);
  } catch {
    // Storage blocked: the count simply resets on reload.
  }
}

export function NotificationBell() {
  const { data } = useNotifications();
  const [open, setOpen] = useState(false);
  const [seenAt, setSeenAt] = useState(readSeen);
  const notifications = data?.notifications ?? [];
  const unread = notifications.filter((notification) => notification.createdAt > seenAt).length;

  const openPanel = () => {
    setOpen(true);
    const newest = notifications[0]?.createdAt;
    if (newest) {
      writeSeen(newest);
      setSeenAt(newest);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openPanel}
        className="relative rounded-lg p-2 text-ink hover:bg-mist"
        aria-label={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 min-w-5 rounded-full bg-high px-1 text-center text-[11px] leading-5 font-bold text-white">
            {unread}
          </span>
        ) : null}
      </button>
      {open ? <NotificationPanel notifications={notifications} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function NotificationPanel({ notifications, onClose }: { notifications: AppNotification[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[1000] flex justify-end bg-ink/30" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Notification centre"
        className="flex h-full w-full max-w-md flex-col bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-semibold">Notification centre</h2>
          <Button variant="ghost" onClick={onClose} aria-label="Close notifications" autoFocus>
            <X className="size-4" aria-hidden />
          </Button>
        </div>
        {notifications.length === 0 ? (
          <p className="p-4 text-sm text-ink-soft">
            No notifications yet. A stretch turning HIGH or a bus status change appears here and is emailed to the in-charge.
          </p>
        ) : (
          <ul className="flex-1 overflow-y-auto px-4">
            {notifications.map((notification) => (
              <li key={notification.notificationId} className="border-b border-line py-3 last:border-0">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  {notification.type === "HIGH_RISK" ? (
                    <OctagonAlert className="size-4 shrink-0 text-high" aria-hidden />
                  ) : (
                    <Bus className="size-4 shrink-0 text-ink-soft" aria-hidden />
                  )}
                  {notification.title}
                </p>
                <p className="mt-1 text-sm text-ink-soft">{notification.message}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-ink-soft">
                  <span>
                    {formatIstDateTime(notification.clockTime)} IST{notification.mode === "REPLAY" ? " (replay)" : ""}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Mail className="size-3.5" aria-hidden />
                    {EMAIL_STATUS_TEXT[notification.emailStatus]}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
