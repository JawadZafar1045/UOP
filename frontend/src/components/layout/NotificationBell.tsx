"use client";

import { useEffect, useRef } from "react";
import { Bell, Check, Info, AlertTriangle, XCircle, CheckCircle2 } from "lucide-react";
import { useNotificationStore } from "@/store/notificationStore";
import { formatDistanceToNow } from "date-fns";

export default function NotificationBell() {
  const {
    notifications,
    unreadCount,
    isOpen,
    toggleOpen,
    closeOpen,
    markRead,
    markAllRead,
    fetchNotifications,
    isLoading
  } = useNotificationStore();

  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // We fetch notifications initially when dashboard layout mounts, but we can also
    // do a background refresh here if needed or rely on the layout mount.
    // The layout will handle the initial fetch and socket setup.
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        closeOpen();
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, closeOpen]);

  const handleNotificationClick = (id: string, isRead: boolean) => {
    if (!isRead) {
      markRead(id);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'success': return <CheckCircle2 className="w-4 h-4 text-[#4A6B1A]" />;
      case 'warning': return <AlertTriangle className="w-4 h-4 text-[#FFC31F]" />;
      case 'error': return <XCircle className="w-4 h-4 text-red-500" />;
      case 'info':
      default:
        return <Info className="w-4 h-4 text-[#4A6B1A]" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={toggleOpen}
        className="relative p-2 text-slate-600 hover:text-[#2F4A10] transition-colors rounded-full hover:bg-[#EAF9C8]"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-0 right-0 inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold text-[#1A1A1A] bg-[#FFC31F] rounded-full border-2 border-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-[380px] bg-white rounded-xl shadow-xl border border-[#C6E870] overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="px-4 py-3 border-b border-[#C6E870]/60 flex items-center justify-between bg-[#EAF9C8]/40">
            <h3 className="font-bold text-slate-800">Notifications</h3>
            {unreadCount > 0 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  markAllRead();
                }}
                className="text-xs font-medium text-[#4A6B1A] hover:text-[#2F4A10] transition-colors flex items-center gap-1"
              >
                <Check className="w-3 h-3" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[400px] overflow-y-auto">
            {isLoading && notifications.length === 0 ? (
              // Skeletons
              <div className="p-4 space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="animate-pulse flex gap-3">
                    <div className="w-8 h-8 bg-[#EAF9C8] rounded-full shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 bg-[#EAF9C8] rounded w-3/4" />
                      <div className="h-2 bg-[#EAF9C8] rounded w-full" />
                      <div className="h-2 bg-[#EAF9C8] rounded w-5/6" />
                    </div>
                  </div>
                ))}
              </div>
            ) : notifications.length > 0 ? (
              <div className="divide-y divide-[#C6E870]/40">
                {notifications.map((notif) => (
                  <div
                    key={notif._id}
                    onClick={() => handleNotificationClick(notif._id, notif.isRead)}
                    className={`p-4 cursor-pointer hover:bg-[#EAF9C8]/30 transition-colors flex gap-3 ${
                      !notif.isRead ? "bg-[#EAF9C8]/40" : "bg-white"
                    }`}
                  >
                    <div className={`mt-0.5 w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                       !notif.isRead ? "bg-white shadow-sm border border-[#C6E870]" : "bg-[#EAF9C8]/40"
                    }`}>
                      {getIcon(notif.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-[13px] mb-0.5 ${!notif.isRead ? "font-bold text-slate-900" : "font-medium text-slate-700"}`}>
                        {notif.title}
                      </p>
                      <p className={`text-[13px] line-clamp-2 ${!notif.isRead ? "text-slate-600" : "text-slate-600"}`}>
                        {notif.message}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-1.5 font-medium">
                        {formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true })}
                      </p>
                    </div>
                    {!notif.isRead && (
                      <div className="w-2 h-2 rounded-full bg-[#4A6B1A] shrink-0 mt-1.5" />
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center flex flex-col items-center justify-center">
                <div className="w-12 h-12 bg-[#EAF9C8] rounded-full flex items-center justify-center mb-3">
                  <Bell className="w-5 h-5 text-[#4A6B1A]" />
                </div>
                <p className="text-sm font-medium text-slate-600">No notifications yet</p>
                <p className="text-xs text-slate-600 mt-1">We'll let you know when something happens</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}