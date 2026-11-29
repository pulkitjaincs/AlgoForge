import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Info,
  AlertCircle,
  AlertTriangle,
  Download,
} from 'lucide-react';
import {
  useNotifications,
  useMarkAsRead,
  useMarkAllAsRead,
} from '../../hooks/useNotifications';
import { Link } from 'react-router-dom';
import { exportApi } from '../../api/export';
import { formatRelativeTime } from '../../utils/date';
import { toast } from 'sonner';

export const NotificationsDropdown = () => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useNotifications();
  const markAsRead = useMarkAsRead();
  const markAllAsRead = useMarkAllAsRead();

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const notifications = data?.notifications || [];
  const unreadCount = data?.unreadCount || 0;

  const handleMarkAsRead = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    markAsRead.mutate([id]);
  };

  const handleApiDownloadLink = async (e: React.MouseEvent, link: string, id: string, isRead: boolean) => {
    e.preventDefault();
    setIsOpen(false);
    if (!isRead) markAsRead.mutate([id]);

    const match = /\/export\/([^/]+)\/download/.exec(link);
    const exportId = match?.[1];
    try {
      await exportApi.downloadExport(exportId);
    } catch {
      toast.error('Failed to download export');
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-success" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-warning" />;
      case 'error':
        return <AlertCircle className="w-4 h-4 text-danger" />;
      case 'info':
      default:
        return <Info className="w-4 h-4 text-brand-primary" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        className="btn-icon relative"
        title="Notifications"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-primary text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 md:w-96 bg-bg-surface border border-border-subtle shadow-2xl rounded-xl overflow-hidden z-50 animate-fade-in">
          <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between bg-bg-elevated">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-text-main">
              Notifications
            </h3>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllAsRead.mutate()}
                disabled={markAllAsRead.isPending}
                className="text-xs text-brand-primary hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3 h-3" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[400px] overflow-y-auto">
            {isLoading ? (
              <div className="p-8 text-center text-text-muted text-xs">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center">
                <Bell className="w-7 h-7 text-text-muted/40 mx-auto mb-2" />
                <p className="text-text-muted text-xs">You're all caught up.</p>
              </div>
            ) : (
              <div className="divide-y divide-border-subtle">
                {notifications.map((notif) => {
                  const isApiExportLink =
                    typeof notif.link === 'string' && notif.link.startsWith('/api/');

                  const inner = (
                    <div
                      className={`p-3.5 flex gap-3 hover:bg-bg-elevated/70 transition-colors ${
                        !notif.isRead ? 'bg-brand-primary/5' : ''
                      }`}
                    >
                      <div className="shrink-0 mt-0.5">{getIcon(notif.type)}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start mb-0.5 gap-2">
                          <p
                            className={`text-xs font-semibold truncate ${
                              !notif.isRead ? 'text-text-main' : 'text-text-muted'
                            }`}
                          >
                            {notif.title}
                          </p>
                          <span className="text-[10px] font-mono text-text-muted whitespace-nowrap shrink-0 tabular-nums">
                            {formatRelativeTime(notif.createdAt)}
                          </span>
                        </div>
                        <p
                          className={`text-xs ${
                            !notif.isRead ? 'text-text-muted' : 'text-text-muted/75'
                          } line-clamp-2`}
                        >
                          {notif.message}
                        </p>
                        {isApiExportLink && (
                          <span className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-medium text-brand-primary">
                            <Download className="w-3 h-3" /> Download Export
                          </span>
                        )}
                      </div>
                      {!notif.isRead && (
                        <button
                          type="button"
                          onClick={(e) => handleMarkAsRead(e, notif.id)}
                          className="shrink-0 w-6 h-6 flex items-center justify-center rounded-md hover:bg-bg-overlay text-text-muted hover:text-brand-primary transition-colors"
                          title="Mark as read"
                          aria-label="Mark notification as read"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );

                  if (!notif.link) {
                    return <div key={notif.id}>{inner}</div>;
                  }

                  if (isApiExportLink) {
                    return (
                      <button
                        key={notif.id}
                        type="button"
                        onClick={(e) =>
                          handleApiDownloadLink(e, notif.link!, notif.id, notif.isRead)
                        }
                        className="block w-full text-left cursor-pointer"
                      >
                        {inner}
                      </button>
                    );
                  }

                  return (
                    <Link
                      key={notif.id}
                      to={notif.link}
                      onClick={() => {
                        if (!notif.isRead) markAsRead.mutate([notif.id]);
                        setIsOpen(false);
                      }}
                      className="block"
                    >
                      {inner}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
