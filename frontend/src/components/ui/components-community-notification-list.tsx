"use client";

import * as React from "react";
import {
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  CircleCheck,
  CircleX,
  Headphones,
  Heart,
  MessageCircle,
  Music2,
  Sparkles,
  Star,
  UserRoundPlus,
} from "lucide-react";
import { AnimatePresence, motion, type Transition } from "motion/react";
import "./components-community-notification-list.css";

type NotificationActor = {
  username?: string | null;
  handle?: string | null;
  avatar_url?: string | null;
} | null;

export type UnheardNotification = {
  id: string;
  type: string;
  actor_id: string | null;
  entity_type: string | null;
  entity_id: string | null;
  payload?: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
  actor?: NotificationActor;
};

type NotificationListProps = {
  supabase: any;
  userId?: string | null;
  language?: "ru" | "en";
  onSelect?: (notification: UnheardNotification) => void;
};

const spring: Transition = {
  type: "spring",
  stiffness: 300,
  damping: 26,
};

const cardVariants = (index: number) => ({
  collapsed: {
    marginTop: index === 0 ? 0 : -39,
    scaleX: 1 - Math.min(index, 5) * 0.018,
  },
  expanded: {
    marginTop: index === 0 ? 0 : 6,
    scaleX: 1,
  },
});

const textTransition: Transition = {
  duration: 0.22,
  ease: "easeInOut",
};

const collapsedLabel = {
  collapsed: { opacity: 1, y: 0 },
  expanded: { opacity: 0, y: -12 },
};

const expandedLabel = {
  collapsed: { opacity: 0, y: 12 },
  expanded: { opacity: 1, y: 0 },
};

const payloadText = (row: UnheardNotification, key: string) => {
  const value = row.payload?.[key];
  return typeof value === "string" ? value : "";
};

function relativeTime(value: string, language: "ru" | "en") {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "";
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(language === "en" ? "en" : "ru", { numeric: "auto" });
  if (Math.abs(seconds) < 60) return language === "en" ? "just now" : "только что";
  if (Math.abs(seconds) < 3600) return formatter.format(Math.round(seconds / 60), "minute");
  if (Math.abs(seconds) < 86400) return formatter.format(Math.round(seconds / 3600), "hour");
  return formatter.format(Math.round(seconds / 86400), "day");
}

function notificationCopy(row: UnheardNotification, language: "ru" | "en") {
  const actor = row.actor?.handle
    ? "@" + row.actor.handle
    : row.actor?.username || (language === "en" ? "A member" : "Участник");
  const release = payloadText(row, "release_title");
  const note = payloadText(row, "moderation_note");
  const review = payloadText(row, "review_title");
  const title = release ? "«" + release + "»" : (language === "en" ? "your release" : "твой релиз");

  switch (row.type) {
    case "new_follower":
      return {
        title: language === "en" ? actor + " started following you" : actor + " подписался на тебя",
        subtitle: language === "en" ? "Open their profile" : "Открой профиль нового подписчика",
      };
    case "track_approved":
      return {
        title: language === "en" ? "Your track is published" : "Твой трек опубликован",
        subtitle: release || (language === "en" ? "It is now available in the catalog" : "Теперь он доступен в каталоге"),
      };
    case "track_rejected":
      return {
        title: language === "en" ? "Track submission was rejected" : "Трек не прошёл модерацию",
        subtitle: note || release || (language === "en" ? "Open your submissions" : "Открой свои заявки"),
      };
    case "album_approved":
      return {
        title: language === "en" ? "Your release is published" : "Твой релиз опубликован",
        subtitle: release || (language === "en" ? "It is now available in the catalog" : "Теперь он доступен в каталоге"),
      };
    case "album_rejected":
      return {
        title: language === "en" ? "Release submission was rejected" : "Релиз не прошёл модерацию",
        subtitle: note || release || (language === "en" ? "Open your submissions" : "Открой свои заявки"),
      };
    case "track_rated":
    case "album_rated":
      return {
        title: language === "en" ? actor + " rated your release" : actor + " оценил твой релиз",
        subtitle: release || (language === "en" ? "A new community rating" : "Новая оценка сообщества"),
      };
    case "review_published":
      return {
        title: language === "en" ? actor + " published a review" : actor + " написал рецензию",
        subtitle: review ? review + " · " + title : title,
      };
    case "review_reaction":
      return {
        title: language === "en" ? actor + " reacted to your review" : actor + " отреагировал на твою рецензию",
        subtitle: review || release || (language === "en" ? "Open the review" : "Открой рецензию"),
      };
    case "album_discussion":
      return {
        title: language === "en" ? actor + " joined the discussion" : actor + " написал в обсуждении",
        subtitle: release || (language === "en" ? "New album discussion activity" : "Новое сообщение в обсуждении релиза"),
      };
    case "iq_reward": {
      const points = Number(row.payload?.points || 0);
      return {
        title: language === "en" ? "+" + points + " IQ earned" : "+" + points + " IQ",
        subtitle: payloadText(row, "reason") || (language === "en" ? "Community reward" : "Награда сообщества"),
      };
    }
    default:
      return {
        title: language === "en" ? "New UNHEARD activity" : "Новое событие UNHEARD",
        subtitle: release || (language === "en" ? "Open notifications" : "Открой уведомления"),
      };
  }
}

function NotificationIcon({ type }: { type: string }) {
  const common = { size: 16, strokeWidth: 1.8 };
  switch (type) {
    case "new_follower":
      return <UserRoundPlus {...common} />;
    case "track_approved":
    case "album_approved":
      return <CircleCheck {...common} />;
    case "track_rejected":
    case "album_rejected":
      return <CircleX {...common} />;
    case "track_rated":
    case "album_rated":
      return <Star {...common} />;
    case "review_published":
    case "album_discussion":
      return <MessageCircle {...common} />;
    case "review_reaction":
      return <Heart {...common} />;
    case "iq_reward":
      return <Sparkles {...common} />;
    default:
      return <Music2 {...common} />;
  }
}

export function NotificationList({
  supabase,
  userId,
  language = "ru",
  onSelect,
}: NotificationListProps) {
  const [rows, setRows] = React.useState<UnheardNotification[]>([]);
  const [open, setOpen] = React.useState(false);
  const [showAll, setShowAll] = React.useState(false);
  const [hoverExpanded, setHoverExpanded] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!supabase || !userId) {
      setRows([]);
      setOpen(false);
      return undefined;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("notifications")
        .select("id,type,actor_id,entity_type,entity_id,payload,read_at,created_at,actor:profiles!notifications_actor_id_fkey(username,handle,avatar_url)")
        .eq("recipient_id", userId)
        .order("created_at", { ascending: false })
        .limit(30);

      if (!active) return;
      if (error) {
        console.warn("UNHEARD notifications:", error.message);
      } else {
        setRows((data || []) as UnheardNotification[]);
      }
      setLoading(false);
    };

    void load();
    const channel = supabase
      .channel("unheard-notifications-" + userId)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: "recipient_id=eq." + userId },
        () => { void load(); },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId]);

  React.useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setShowAll(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setShowAll(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!userId) return null;

  const unreadCount = rows.reduce((total, row) => total + (row.read_at ? 0 : 1), 0);
  const expanded = showAll || hoverExpanded;
  const visibleRows = rows.slice(0, expanded ? 30 : 3);

  const markRead = async (id: string) => {
    setRows((current) => current.map((row) => row.id === id
      ? { ...row, read_at: row.read_at || new Date().toISOString() }
      : row));
    const { error } = await supabase.rpc("mark_unheard_notification_read", { p_notification_id: id });
    if (error) console.warn("UNHEARD notification read state:", error.message);
  };

  const markAllRead = async () => {
    setRows((current) => current.map((row) => ({ ...row, read_at: row.read_at || new Date().toISOString() })));
    const { error } = await supabase.rpc("mark_all_unheard_notifications_read");
    if (error) console.warn("UNHEARD mark all notifications read:", error.message);
  };

  const selectNotification = (row: UnheardNotification) => {
    if (!row.read_at) void markRead(row.id);
    setOpen(false);
    setShowAll(false);
    onSelect?.(row);
  };

  return (
    <div className="unheard-notification-center" ref={containerRef}>
      <button
        type="button"
        className={"unheard-notification-trigger" + (open ? " is-open" : "")}
        aria-label={language === "en" ? "Open notifications" : "Открыть уведомления"}
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          setShowAll(false);
        }}
      >
        <Bell size={17} strokeWidth={1.8} />
        {unreadCount > 0 && (
          <span className="unheard-notification-count">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.section
            className="unheard-notification-popover"
            role="dialog"
            aria-label={language === "en" ? "Notifications" : "Уведомления"}
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            <div className="unheard-notification-heading">
              <div>
                <span className="unheard-notification-kicker">UNHEARD · ACTIVITY</span>
                <h2>{language === "en" ? "Notifications" : "Уведомления"}</h2>
              </div>
              <button
                type="button"
                className="unheard-notification-mark-all"
                onClick={() => void markAllRead()}
                disabled={unreadCount === 0}
              >
                <CheckCheck size={14} />
                {language === "en" ? "Read all" : "Прочитать всё"}
              </button>
            </div>

            {loading && rows.length === 0 ? (
              <div className="unheard-notification-empty">
                {language === "en" ? "Loading notifications…" : "Загружаем уведомления…"}
              </div>
            ) : rows.length === 0 ? (
              <div className="unheard-notification-empty">
                <Bell size={22} strokeWidth={1.5} />
                <strong>{language === "en" ? "All quiet here" : "Пока всё тихо"}</strong>
                <span>{language === "en" ? "Your activity will appear here." : "Здесь появятся подписки, оценки и новости релизов."}</span>
              </div>
            ) : (
              <motion.div
                className={"unheard-notification-stack" + (expanded ? " is-expanded" : "")}
                initial="collapsed"
                animate={expanded ? "expanded" : "collapsed"}
                whileHover="expanded"
                onHoverStart={() => setHoverExpanded(true)}
                onHoverEnd={() => setHoverExpanded(false)}
              >
                {visibleRows.map((row, index) => {
                  const copy = notificationCopy(row, language);
                  return (
                    <motion.button
                      type="button"
                      key={row.id}
                      className={"unheard-notification-card" + (row.read_at ? "" : " is-unread")}
                      variants={cardVariants(index)}
                      transition={spring}
                      style={{ zIndex: visibleRows.length - index }}
                      onClick={() => selectNotification(row)}
                    >
                      <span className={"unheard-notification-icon type-" + row.type}>
                        <NotificationIcon type={row.type} />
                      </span>
                      <span className="unheard-notification-card-copy">
                        <span className="unheard-notification-card-title">{copy.title}</span>
                        <span className="unheard-notification-card-subtitle">
                          <span>{relativeTime(row.created_at, language)}</span>
                          <span className="unheard-notification-separator">·</span>
                          <span>{copy.subtitle}</span>
                        </span>
                      </span>
                      {!row.read_at && <span className="unheard-notification-unread-dot" />}
                    </motion.button>
                  );
                })}
              </motion.div>
            )}

            {rows.length > 0 && (
              <div className="unheard-notification-footer">
                <span className="unheard-notification-total">{rows.length > 99 ? "99+" : rows.length}</span>
                <span className="unheard-notification-footer-label">
                  <motion.span variants={collapsedLabel} transition={textTransition}>
                    {language === "en" ? "Notifications" : "Уведомления"}
                  </motion.span>
                  <button
                    type="button"
                    className="unheard-notification-view-all"
                    onClick={() => {
                      setShowAll((value) => !value);
                      setHoverExpanded(false);
                    }}
                  >
                    {showAll
                      ? (language === "en" ? "Show less" : "Свернуть")
                      : (language === "en" ? "View all" : "Показать все")}
                    <ArrowUpRight size={14} />
                  </button>
                </span>
                {unreadCount > 0 && <span className="unheard-notification-unread-label">{unreadCount} {language === "en" ? "new" : "новых"}</span>}
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

export default NotificationList;
