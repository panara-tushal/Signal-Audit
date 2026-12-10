"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type JsonObject = Record<string, unknown>;

function objectValue(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

function numberValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function ActivityIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" />
    </svg>
  );
}

function DashboardIcon({ className = "size-[17px]" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect width="7" height="9" x="3" y="3" rx="1" />
      <rect width="7" height="5" x="14" y="3" rx="1" />
      <rect width="7" height="9" x="14" y="12" rx="1" />
      <rect width="7" height="5" x="3" y="16" rx="1" />
    </svg>
  );
}

function PointerIcon({ className = "size-[17px]" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z" />
    </svg>
  );
}

function TerminalIcon({ className = "size-[17px]" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 19h8" />
      <path d="m4 17 6-6-6-6" />
    </svg>
  );
}

function ShoppingBagIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M16 10a4 4 0 0 1-8 0" />
      <path d="M3.103 6.034h17.794" />
      <path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z" />
    </svg>
  );
}

function CircleCheckIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function ShieldCheckIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function SparklesIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z" />
      <path d="M20 2v4" />
      <path d="M22 4h-4" />
      <circle cx="4" cy="20" r="2" />
    </svg>
  );
}

function EarthIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21.54 15H17a2 2 0 0 0-2 2v4.54" />
      <path d="M7 3.34V5a3 3 0 0 0 3 3a2 2 0 0 1 2 2c0 1.1.9 2 2 2a2 2 0 0 0 2-2c0-1.1.9-2 2-2h3.17" />
      <path d="M11 21.95V18a2 2 0 0 0-2-2a2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H2.05" />
      <circle cx="12" cy="12" r="10" />
    </svg>
  );
}

function ArrowRightIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function ClockIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6h4" />
    </svg>
  );
}

function AlertCircleIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" x2="12" y1="8" y2="12" />
      <line x1="12" x2="12.01" y1="16" y2="16" />
    </svg>
  );
}

function CheckIcon({ className = "size-3" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function BoxesIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z" />
      <path d="m7 16.5-4.74-2.85" />
      <path d="m7 16.5 5-3" />
      <path d="M7 16.5v5.17" />
      <path d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z" />
      <path d="m17 16.5-5-3" />
      <path d="m17 16.5 4.74-2.85" />
      <path d="M17 16.5v5.17" />
      <path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z" />
      <path d="M12 8 7.26 5.15" />
      <path d="m12 8 4.74-2.85" />
      <path d="M12 13.5V8" />
    </svg>
  );
}

function CodeXmlIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m18 16 4-4-4-4" />
      <path d="m6 8-4 4 4 4" />
      <path d="m14.5 4-5 16" />
    </svg>
  );
}

function PlatformCard({
  name,
  category,
  platform,
  identifier,
  iconUrl,
}: {
  name: string;
  category: string;
  platform: JsonObject;
  identifier: string;
  iconUrl?: string;
}) {
  const detected = platform.detected === true;
  const loaded = platform.loaded === true;
  const ids = Array.isArray(platform.ids) ? platform.ids : [];
  const requests = objectValue(platform.requests);
  const total = numberValue(requests.total);
  const successful = numberValue(requests.successfulResponses);
  const failed = numberValue(requests.failedResponses);

  const isReview = detected && failed > 0;
  const label = !detected
    ? "Not detected"
    : isReview
      ? "Review"
      : loaded
        ? "Loaded"
        : "Detected";

  const pillClass = !detected
    ? "bg-muted text-muted-foreground"
    : isReview
      ? "bg-warning/10 text-warning"
      : "bg-success/10 text-success";

  return (
    <article className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-3.5 shadow-tile sm:px-4">
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-soft font-mono text-[10px] font-semibold text-foreground">
        {iconUrl ? (
          <img
            src={iconUrl}
            alt={name}
            className="size-6 rounded object-contain"
          />
        ) : (
          identifier
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="truncate text-[12px] font-semibold">{name}</h3>
          <span className="text-[9px] text-muted-foreground">{category}</span>
        </div>
        <p className="mt-1 truncate font-mono text-[9px] text-muted-foreground">
          {ids.length ? ids.join(" · ") : "No tracking ID found"}
        </p>
        <div className="mt-2 flex items-center gap-2 border-t border-border pt-2 font-mono text-[9px] text-muted-foreground">
          <span>{total} requests</span>
          <span className="text-border">/</span>
          {failed > 0 ? (
            <span className="text-warning">{failed} need review</span>
          ) : (
            <span className="text-success">{successful} successful</span>
          )}
        </div>
      </div>
      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 font-mono text-[8px] uppercase tracking-[0.05em] ${pillClass}`}
      >
        {isReview ? <AlertCircleIcon className="size-3" /> : detected ? <CheckIcon className="size-3" /> : null}
        {label}
      </span>
    </article>
  );
}

function InteractionCard({
  title,
  interaction,
}: {
  title: string;
  interaction: JsonObject;
}) {
  const status = String(interaction.verificationStatus || "not_tested");
  const isVerified = status === "verified" || status === "request_responded";
  const isWarning =
    status === "not_tested" ||
    status === "button_not_found" ||
    status === "checkout_button_not_found" ||
    status === "page_load_no_event" ||
    status === "clicked_no_event" ||
    status === "inconclusive";

  const readableStatus: Record<string, string> = {
    verified: "Verified",
    request_responded: "Verified",
    clicked_no_event: "Clicked · no event",
    page_load_no_event: "Loaded · no event",
    event_detected_no_request: "Event · no request",
    button_not_found: "Not found",
    checkout_button_not_found: "Not found",
    click_failed: "Click failed",
    inconclusive: "Inconclusive",
    not_tested: "Not tested",
  };

  const events = Array.isArray(interaction.events) ? interaction.events : [];
  const platforms: string[] = Array.isArray(interaction.platforms)
    ? interaction.platforms
        .map((item) => String(item))
        .filter((item) => item && item.toLowerCase() !== "other")
    : Array.from(
        new Set(
          [
            ...events.map((ev: JsonObject) => {
              if (typeof ev.platform === "string" && ev.platform && ev.platform.toLowerCase() !== "other") {
                return ev.platform;
              }
              const id = String(ev.destinationId || "");
              if (/^G-[A-Z0-9]+$/i.test(id)) return "GA4";
              if (/^AW-\d+$/i.test(id)) return "Google Ads";
              if (/^GTM-[A-Z0-9]+$/i.test(id)) return "GTM";
              if (/^\d{14,17}$/.test(id)) return "Meta";
              return null;
            }),
            ...(interaction.dataLayerEventDetected ? ["GTM / DataLayer"] : []),
          ].filter((item): item is string => Boolean(item)),
        ),
      );

  const iconBg = isVerified ? "bg-success/10 text-success" : "bg-warning/10 text-warning";
  const badgeClass = isVerified
    ? "bg-success/10 text-success"
    : isWarning
      ? "bg-warning/10 text-warning"
      : "bg-muted text-muted-foreground";

  const renderIcon = () => {
    if (title === "Page view") return <EarthIcon className="size-4" />;
    if (title === "View item") return <BoxesIcon className="size-4" />;
    if (title === "Add to cart") return <ShoppingBagIcon className="size-4" />;
    return <AlertCircleIcon className="size-4" />;
  };

  return (
    <article className="flex flex-col rounded-xl border border-border bg-card p-4 shadow-tile">
      <div className="flex items-start gap-3">
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
          {isVerified && title === "Begin checkout" ? <CircleCheckIcon className="size-4" /> : renderIcon()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-semibold">{title}</h3>
            <span className={`rounded-full px-2 py-1 font-mono text-[8px] uppercase tracking-[0.05em] ${badgeClass}`}>
              {readableStatus[status] || status.replaceAll("_", " ")}
            </span>
          </div>
          <p className="mt-2 text-[10px] leading-[1.6] text-muted-foreground">
            {String(interaction.verificationDetails || "No verification details available.")}
          </p>
        </div>
      </div>

      {platforms.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5">
          <span className="mr-1 font-mono text-[9px] uppercase tracking-[0.06em] text-muted-foreground">
            Fired on:
          </span>
          {platforms.map((platform) => (
            <span
              key={platform}
              className="rounded-full border border-success/20 bg-success/10 px-2 py-0.5 font-mono text-[9px] text-success"
            >
              {platform}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto pt-3">
        <div className="flex items-center gap-1.5 border-t border-border pt-3 text-[9px] text-muted-foreground">
          <span className={`size-1.5 rounded-full ${isVerified ? "bg-success" : "bg-warning"}`} />
          {isVerified ? "Signals matched" : "Action not observed"}
        </div>
      </div>
    </article>
  );
}

type PlatformEventGroup = {
  platform: string;
  totalCount: number;
  events: Array<{
    eventName: string;
    count: number;
    pages: string[];
  }>;
};

function PlatformEventsAccordion({ groups }: { groups: PlatformEventGroup[] }) {
  const [openMap, setOpenMap] = useState<Record<string, boolean>>(() =>
    groups[0] ? { [groups[0].platform]: true } : {},
  );

  const togglePlatform = (platform: string) => {
    setOpenMap((prev) => ({
      ...prev,
      [platform]: !prev[platform],
    }));
  };

  if (groups.length === 0) return null;

  return (
    <div className="mt-4 rounded-xl border border-border bg-card p-4 shadow-tile">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
            All fired events by platform
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Expand a platform to inspect every event fired on it (1 → N).
          </p>
        </div>
        <span className="font-mono text-[9px] text-muted-foreground">
          {groups.length} platforms
        </span>
      </div>

      <div className="mt-3 space-y-2">
        {groups.map((group) => {
          const isOpen = Boolean(openMap[group.platform]);
          return (
            <div
              key={group.platform}
              className="overflow-hidden rounded-lg border border-border bg-surface-soft/40"
            >
              <button
                type="button"
                onClick={() => togglePlatform(group.platform)}
                aria-expanded={isOpen}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-soft"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="size-1.5 shrink-0 rounded-full bg-success" />
                  <span className="truncate text-[12px] font-semibold text-foreground">
                    {group.platform}
                  </span>
                  <span className="rounded-full border border-success/20 bg-success/10 px-2 py-0.5 font-mono text-[9px] text-success">
                    {group.events.length} {group.events.length === 1 ? "event" : "events"}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {group.totalCount}× fired
                  </span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`size-4 text-muted-foreground transition-transform duration-150 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-border bg-card p-3">
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {group.events.map((ev) => (
                      <div
                        key={`${group.platform}-${ev.eventName}`}
                        className="flex flex-col justify-between gap-1.5 rounded-lg border border-border bg-surface-soft/50 px-3 py-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <code className="truncate rounded bg-card px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                            {ev.eventName}
                          </code>
                          <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                            {ev.count}×
                          </span>
                        </div>
                        {ev.pages.length > 0 && (
                          <p className="truncate font-mono text-[9px] text-muted-foreground">
                            {ev.pages.join(", ")}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type EventRow = {
  event: string;
  platform: string;
  destinationId: string;
  page: string;
  time: string;
  timestamp: number;
};

function EventsTable({ rows }: { rows: EventRow[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-tile">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-surface-soft font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
              <th className="px-4 py-3 font-medium">Event</th>
              <th className="px-4 py-3 font-medium">Destination</th>
              <th className="px-4 py-3 font-medium">Page</th>
              <th className="px-4 py-3 font-medium">Time</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={`${row.platform}-${row.destinationId}-${row.event}-${index}`}
                className="border-b border-border last:border-0 hover:bg-surface-soft/50"
              >
                <td className="px-4 py-3">
                  <span className="rounded-md bg-surface-soft px-2 py-1 font-mono text-[10px] text-foreground">
                    {row.event}
                  </span>
                </td>
                <td className="px-4 py-3 text-[11px] font-medium">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{row.platform}</span>
                    {row.destinationId && row.destinationId !== "—" && (
                      <span className="rounded border border-border bg-surface-soft px-1.5 py-0.5 font-mono text-[9px] font-normal text-muted-foreground">
                        {row.destinationId}
                      </span>
                    )}
                  </div>
                </td>
                <td className="max-w-[200px] truncate px-4 py-3 font-mono text-[10px] text-muted-foreground">
                  {row.page}
                </td>
                <td className="px-4 py-3 font-mono text-[10px] text-muted-foreground">
                  {row.time}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function buildRecorderScript(): string {
  const code = `(function(){
if(window.__saRecorder){var p=document.getElementById("__sa_panel");if(p)p.style.display="block";return;}
window.__saRecorder=true;
var reqs=[],dlEvents=[],dlCount=0,errs=[];
var seenPerf={};
var isTrack=function(u){return /facebook\\.com\\/tr|google-analytics\\.com|googletagmanager\\.com|googleadservices\\.com|doubleclick\\.net|clarity\\.ms|\\/(g\\/)?collect|tiktok|pinterest|snapchat/i.test(u||"");};
var addReq=function(u,m,pd,st,ok){
  if(!u||typeof u!=="string")return;
  reqs.push({url:u,method:m||"GET",postData:pd||undefined,status:st||200,ok:ok!==false,timestamp:Date.now(),page:location.pathname||"/"});
  upd();
};
var readDlItem=function(item){
  if(!item||typeof item!=="object")return;
  if(item[0]==="event"&&typeof item[1]==="string")dlEvents.push(item[1]);
  else if(typeof item.event==="string")dlEvents.push(item.event);
};
var wrapDl=function(){
  var dl=window.dataLayer;
  if(Array.isArray(dl)&&!dl.__saWrapped){
    dl.__saWrapped=true;
    dlCount=dl.length;
    for(var i=0;i<dl.length;i++)readDlItem(dl[i]);
    var origPush=dl.push;
    dl.push=function(){
      for(var j=0;j<arguments.length;j++){readDlItem(arguments[j]);dlCount++;}
      upd();
      return origPush.apply(this,arguments);
    };
  }
};
wrapDl();
var dlTimer=setInterval(wrapDl,500);
try{
  var perfEntries=performance.getEntriesByType("resource")||[];
  for(var k=0;k<perfEntries.length;k++){
    var pe=perfEntries[k];
    if(pe&&pe.name&&isTrack(pe.name)&&!seenPerf[pe.name+"|"+Math.round(pe.startTime)]){
      seenPerf[pe.name+"|"+Math.round(pe.startTime)]=1;
      addReq(pe.name,"GET",undefined,200,true);
    }
  }
  if(typeof PerformanceObserver!=="undefined"){
    var po=new PerformanceObserver(function(list){
      var entries=list.getEntries();
      for(var m=0;m<entries.length;m++){
        var en=entries[m];
        if(en&&en.name&&isTrack(en.name)&&!seenPerf[en.name+"|"+Math.round(en.startTime)]){
          seenPerf[en.name+"|"+Math.round(en.startTime)]=1;
          addReq(en.name,"GET",undefined,200,true);
        }
      }
    });
    po.observe({type:"resource",buffered:true});
  }
}catch(e){}
var origFetch=window.fetch;
if(typeof origFetch==="function"){
  window.fetch=function(input,init){
    var u=typeof input==="string"?input:(input&&input.url)||"";
    var m=(init&&init.method)||(input&&input.method)||"GET";
    var pd=undefined;
    try{
      if(init&&init.body!=null){
        if(typeof init.body==="string")pd=init.body;
        else if(init.body instanceof URLSearchParams)pd=init.body.toString();
      }
    }catch(e){}
    return origFetch.apply(this,arguments).then(function(res){
      addReq(u,m,pd,res.status,res.ok);
      return res;
    });
  };
}
var origOpen=XMLHttpRequest.prototype.open;
var origSend=XMLHttpRequest.prototype.send;
XMLHttpRequest.prototype.open=function(m,u){this.__saM=m;this.__saU=u;return origOpen.apply(this,arguments);};
XMLHttpRequest.prototype.send=function(b){
  var x=this,pd=typeof b==="string"?b:undefined;
  x.addEventListener("loadend",function(){addReq(x.__saU,x.__saM||"GET",pd,x.status||200,x.status>=200&&x.status<400);});
  return origSend.apply(this,arguments);
};
if(navigator.sendBeacon){
  var origBeacon=navigator.sendBeacon.bind(navigator);
  navigator.sendBeacon=function(u,d){
    var pd=typeof d==="string"?d:(d instanceof URLSearchParams?d.toString():undefined);
    addReq(u,"POST",pd,200,true);
    return origBeacon(u,d);
  };
}
window.addEventListener("error",function(ev){if(errs.length<30&&ev&&ev.message)errs.push(String(ev.message));});
var box=document.createElement("div");
box.id="__sa_panel";
box.style.cssText="position:fixed;bottom:16px;right:16px;z-index:2147483647;background:#0c1912;color:#f4f7f5;border:1px solid #284b36;border-radius:14px;padding:12px 14px;font-family:system-ui,-apple-system,sans-serif;font-size:12px;box-shadow:0 12px 32px rgba(0,0,0,.35);min-width:250px;";
box.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;"><strong style="font-size:12px;">Signal Audit · Recording</strong><button id="__sa_close" style="background:none;border:none;color:#9cb3a4;cursor:pointer;font-size:15px;line-height:1;">×</button></div><div id="__sa_stat" style="color:#9cb3a4;font-size:11px;margin-bottom:10px;">0 requests · 0 dataLayer events</div><div style="display:flex;gap:6px;"><button id="__sa_send" style="flex:1;background:#16a34a;color:#fff;border:none;border-radius:8px;padding:7px 10px;font-weight:600;cursor:pointer;font-size:11px;">Finish &amp; Send</button><button id="__sa_copy" style="background:#172a1f;color:#e2ebe5;border:1px solid #284b36;border-radius:8px;padding:7px 10px;cursor:pointer;font-size:11px;">Copy JSON</button></div><div id="__sa_msg" style="margin-top:6px;font-size:10px;color:#86efac;"></div>';
document.body.appendChild(box);
function upd(){var s=document.getElementById("__sa_stat");if(s)s.textContent=reqs.length+" requests · "+dlEvents.length+" dataLayer events";}
upd();
var buildPayload=function(){
  wrapDl();
  var sc=[];
  var scripts=document.scripts||[];
  for(var i=0;i<scripts.length;i++){if(scripts[i].src)sc.push(scripts[i].src);}
  return {url:location.href,requests:reqs,dataLayerEvents:dlEvents,dataLayerExists:Array.isArray(window.dataLayer),dataLayerCount:dlCount,scripts:sc,html:(document.documentElement.outerHTML||"").slice(0,120000),consoleErrors:errs};
};
document.getElementById("__sa_close").onclick=function(){box.style.display="none";};
document.getElementById("__sa_copy").onclick=function(){
  var j=JSON.stringify(buildPayload());
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(j).then(function(){document.getElementById("__sa_msg").textContent="Copied JSON! Paste in Signal Audit.";}).catch(function(){prompt("Copy Signal Audit JSON:",j);});}
  else{prompt("Copy Signal Audit JSON:",j);}
};
document.getElementById("__sa_send").onclick=function(){
  var payload=buildPayload();
  var j=JSON.stringify(payload);
  try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(j).catch(function(){});}catch(e){}
  if(window.opener&&!window.opener.closed){
    try{window.opener.postMessage({type:"SIGNAL_AUDIT_RECORDING",payload:payload},"*");document.getElementById("__sa_msg").textContent="Sent to Signal Audit! Return to the dashboard tab.";return;}catch(e){}
  }
  document.getElementById("__sa_msg").textContent="Copied JSON! Switch to Signal Audit and click Paste JSON.";
};
})();`;
  return code.replace(/\n+/g, "");
}

export default function Home() {
  const [storeUrl, setStoreUrl] = useState("");
  const [audit, setAudit] = useState<JsonObject | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [manualSessionId, setManualSessionId] = useState<string | null>(null);
  const [manualStatus, setManualStatus] = useState<{
    active: boolean;
    currentUrl: string;
    totalRequests: number;
    capturedEventsCount: number;
  } | null>(null);
  const [manualBusy, setManualBusy] = useState<"starting" | "finishing" | null>(null);
  const [recorderStoreUrl, setRecorderStoreUrl] = useState<string | null>(null);
  const [recorderCopied, setRecorderCopied] = useState(false);
  const [recorderPasteOpen, setRecorderPasteOpen] = useState(false);
  const [recorderPasteText, setRecorderPasteText] = useState("");

  const recorderScript = useMemo(() => buildRecorderScript(), []);
  const bookmarkletHref = useMemo(
    () => `javascript:${encodeURIComponent(recorderScript)}`,
    [recorderScript],
  );

  const safeParseJsonResponse = useCallback(async (response: Response): Promise<JsonObject> => {
    const rawText = await response.text();
    if (!rawText.trim()) {
      throw new Error(`Server returned an empty response (HTTP ${response.status}).`);
    }
    try {
      return objectValue(JSON.parse(rawText));
    } catch {
      throw new Error(
        `Server returned an unexpected response (HTTP ${response.status}). Check server logs or try again.`,
      );
    }
  }, []);

  const ingestManualRecording = useCallback(
    async (payload: JsonObject) => {
      setError("");
      setManualBusy("finishing");
      try {
        const response = await fetch("/api/manual-audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "ingest",
            ...payload,
          }),
        });
        const result = await safeParseJsonResponse(response);
        if (!response.ok || result.success === false) {
          throw new Error(String(result.error || `Unable to process recorded events (${response.status})`));
        }
        setAudit(result);
        setActiveTab("overview");
        setRecorderStoreUrl(null);
        setRecorderPasteOpen(false);
        setRecorderPasteText("");
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : "Unable to process the recorded manual events.",
        );
      } finally {
        setManualBusy(null);
      }
    },
    [safeParseJsonResponse],
  );

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (
        event.data &&
        typeof event.data === "object" &&
        (event.data as { type?: string }).type === "SIGNAL_AUDIT_RECORDING"
      ) {
        const payload = objectValue((event.data as { payload?: unknown }).payload);
        if (payload.url) {
          void ingestManualRecording(payload);
        }
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [ingestManualRecording]);

  useEffect(() => {
    if (!manualSessionId) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const response = await fetch(`/api/manual-audit?sessionId=${encodeURIComponent(manualSessionId)}`);
        const data = objectValue(await response.json());
        if (!cancelled && response.ok && data.success !== false) {
          setManualStatus({
            active: Boolean(data.active),
            currentUrl: String(data.currentUrl || ""),
            totalRequests: numberValue(data.totalRequests),
            capturedEventsCount: numberValue(data.capturedEventsCount),
          });
        }
      } catch {
        // Ignore transient polling errors while the manual browser is open
      }
    };

    poll();
    const interval = setInterval(poll, 2000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [manualSessionId]);

  function normalizeStoreUrlInput(): string | null {
    const trimmedUrl = storeUrl.trim();
    if (!trimmedUrl) {
      setError("Enter a Shopify store URL to start the audit.");
      return null;
    }

    try {
      const parsed = new URL(
        trimmedUrl.startsWith("http://") || trimmedUrl.startsWith("https://")
          ? trimmedUrl
          : `https://${trimmedUrl}`,
      );
      if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new Error("Invalid protocol");
      }
      return parsed.toString();
    } catch {
      setError("Enter a valid store URL, for example https://your-store.com");
      return null;
    }
  }

  async function runAudit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setAudit(null);

    const normalizedUrl = normalizeStoreUrlInput();
    if (!normalizedUrl) return;

    setLoading(true);
    try {
      const response = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: normalizedUrl }),
      });

      const result = await safeParseJsonResponse(response);
      if (!response.ok || result.success === false) {
        throw new Error(String(result.error || `Audit failed (${response.status})`));
      }

      setAudit(result);
      setActiveTab("overview");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Unable to complete the audit. Check the server and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function startManualAudit() {
    setError("");
    setAudit(null);

    const normalizedUrl = normalizeStoreUrlInput();
    if (!normalizedUrl) return;

    setManualBusy("starting");
    try {
      const response = await fetch("/api/manual-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", url: normalizedUrl }),
      });
      const result = await safeParseJsonResponse(response);
      if (!response.ok || result.success === false) {
        throw new Error(String(result.error || `Unable to start manual session (${response.status})`));
      }

      if (result.mode === "recorder") {
        setRecorderStoreUrl(String(result.store || normalizedUrl));
        setRecorderCopied(false);
        setRecorderPasteOpen(false);
        return;
      }

      if (!result.sessionId) {
        throw new Error(`Unable to start manual session (${response.status})`);
      }

      setManualSessionId(String(result.sessionId));
      setManualStatus({
        active: true,
        currentUrl: String(result.store || normalizedUrl),
        totalRequests: 0,
        capturedEventsCount: 0,
      });
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Unable to open the manual browser session. Check the server and try again.",
      );
    } finally {
      setManualBusy(null);
    }
  }

  async function finishManualAudit(discard = false) {
    if (!manualSessionId) return;
    setError("");
    setManualBusy("finishing");
    try {
      const response = await fetch("/api/manual-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "finish", sessionId: manualSessionId }),
      });
      const result = await safeParseJsonResponse(response);
      if (!response.ok || result.success === false) {
        throw new Error(String(result.error || `Unable to finish manual session (${response.status})`));
      }
      if (!discard) {
        setAudit(result);
        setActiveTab("overview");
      }
      setManualSessionId(null);
      setManualStatus(null);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Unable to finish the manual browser session.",
      );
    } finally {
      setManualBusy(null);
    }
  }

  const tracking = objectValue(audit?.tracking);
  const gtm = objectValue(tracking.gtm);
  const ga4 = objectValue(tracking.ga4);
  const ads = objectValue(tracking.googleAds);
  const meta = objectValue(tracking.meta);
  const clarity = objectValue(tracking.clarity);
  const interactions = objectValue(tracking.interactions);
  const pageView = objectValue(interactions.pageView);
  const viewItem = objectValue(interactions.viewItem);
  const addToCart = objectValue(interactions.addToCart);
  const beginCheckout = objectValue(interactions.beginCheckout);
  const otherDestinations = Array.isArray(tracking.otherDestinations)
    ? tracking.otherDestinations
    : [];

  let connectedDomain = "No store connected";
  try {
    const rawTarget = String(audit?.store || storeUrl || "").trim();
    if (rawTarget) {
      const parsed = new URL(
        rawTarget.startsWith("http://") || rawTarget.startsWith("https://")
          ? rawTarget
          : `https://${rawTarget}`,
      );
      connectedDomain = parsed.hostname.replace(/^www\./i, "");
    }
  } catch {
    connectedDomain = storeUrl.trim().replace(/^https?:\/\//i, "").split("/")[0] || "No store connected";
  }

  const eventRows = useMemo(() => {
    const rows: EventRow[] = [];
    const t = objectValue(audit?.tracking);
    const allEvents = Array.isArray(t.allEvents) ? t.allEvents : null;

    if (allEvents && allEvents.length > 0) {
      allEvents.forEach((rawEv) => {
        const ev = objectValue(rawEv);
        const ts = typeof ev.timestamp === "number" && Number.isFinite(ev.timestamp) ? ev.timestamp : 0;
        const formattedTime = ts
          ? new Date(ts).toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
              second: "2-digit",
            })
          : "—";

        rows.push({
          event: String(ev.eventName || "Unnamed event"),
          platform: String(ev.platform || "Custom destination"),
          destinationId: String(ev.destinationId || ev.measurementId || ev.pixelId || "—"),
          page: String(ev.page || "/"),
          time: formattedTime,
          timestamp: ts,
        });
      });

      rows.sort((a, b) => b.timestamp - a.timestamp);
      return rows;
    }

    const addEvents = (fallbackPlatform: string, source: JsonObject) => {
      const events = Array.isArray(source.events) ? source.events : [];
      events.forEach((rawEv) => {
        const ev = objectValue(rawEv);
        const ts = typeof ev.timestamp === "number" && Number.isFinite(ev.timestamp) ? ev.timestamp : 0;
        const formattedTime = ts
          ? new Date(ts).toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
              second: "2-digit",
            })
          : "—";

        rows.push({
          event: String(ev.eventName || "Unnamed event"),
          platform: String(ev.platform || fallbackPlatform),
          destinationId: String(ev.measurementId || ev.destinationId || ev.pixelId || "—"),
          page: String(ev.page || "/"),
          time: formattedTime,
          timestamp: ts,
        });
      });
    };

    addEvents("Google Analytics 4", objectValue(t.ga4));
    addEvents("Google Ads", objectValue(t.googleAds));
    addEvents("Meta Pixel", objectValue(t.meta));
    const otherDests = Array.isArray(t.otherDestinations) ? t.otherDestinations : [];
    otherDests.forEach((rawDest, index: number) => {
      const destination = objectValue(rawDest);
      const fallbackName = String(destination.platform || `Custom destination ${index + 1}`);
      addEvents(fallbackName, destination);
    });

    rows.sort((a, b) => b.timestamp - a.timestamp);
    return rows;
  }, [audit]);

  const eventsByPlatform = useMemo<PlatformEventGroup[]>(() => {
    const t = objectValue(audit?.tracking);
    const allEventSummaries = Array.isArray(t.eventSummary)
      ? (t.eventSummary as Array<{
          eventName: string;
          count: number;
          platforms: string[];
          pages: string[];
        }>)
      : [];

    const platformMap = new Map<
      string,
      {
        totalCount: number;
        eventMap: Map<string, { count: number; pages: Set<string> }>;
      }
    >();

    const recordEvent = (platform: string, eventName: string, page: string, count = 1) => {
      const pName = platform || "Custom destination";
      const eName = eventName || "Unnamed event";
      let pGroup = platformMap.get(pName);
      if (!pGroup) {
        pGroup = { totalCount: 0, eventMap: new Map() };
        platformMap.set(pName, pGroup);
      }
      pGroup.totalCount += count;
      const existing = pGroup.eventMap.get(eName) || { count: 0, pages: new Set<string>() };
      existing.count += count;
      if (page) existing.pages.add(page);
      pGroup.eventMap.set(eName, existing);
    };

    if (eventRows.length > 0) {
      eventRows.forEach((row) => {
        recordEvent(row.platform, row.event, row.page, 1);
      });
    }

    // Also include DataLayer-only events (e.g. GTM / DataLayer)
    allEventSummaries.forEach((ev) => {
      ev.platforms.forEach((p) => {
        if (p === "Google Tag Manager" || p === "DataLayer") {
          recordEvent(p, ev.eventName, ev.pages[0] || "/", ev.count);
        }
      });
    });

    return Array.from(platformMap.entries()).map(([platform, data]) => ({
      platform,
      totalCount: data.totalCount,
      events: Array.from(data.eventMap.entries()).map(([eventName, info]) => ({
        eventName,
        count: info.count,
        pages: Array.from(info.pages),
      })),
    }));
  }, [eventRows, audit]);

  const totalEvents =
    eventRows.length > 0
      ? eventRows.length
      : numberValue(objectValue(ga4.requests).total) +
        numberValue(objectValue(ads.requests).total) +
        numberValue(objectValue(meta.requests).total) +
        otherDestinations.reduce(
          (sum: number, rawDestination) =>
            sum + numberValue(objectValue(objectValue(rawDestination).requests).total),
          0,
        );

  const detectedPlatformsCount = [
    gtm.detected,
    ga4.detected,
    ads.detected,
    meta.detected,
    clarity.detected,
  ].filter(Boolean).length;

  const activeDestinationsCount =
    (ga4.detected ? 1 : 0) +
    (ads.detected ? 1 : 0) +
    (meta.detected ? 1 : 0) +
    otherDestinations.length;

  const consoleErrors = Array.isArray(objectValue(audit?.diagnostics).consoleErrors)
    ? (objectValue(audit?.diagnostics).consoleErrors as unknown[])
    : [];

  const totalIssues = [
    numberValue(objectValue(clarity.requests).failedResponses),
    numberValue(objectValue(ga4.requests).failedResponses),
    numberValue(objectValue(ads.requests).failedResponses),
    numberValue(objectValue(meta.requests).failedResponses),
  ].reduce((sum, count) => sum + count, 0);

  const interactionList = [pageView, viewItem, addToCart, beginCheckout];
  const passedInteractions = interactionList.filter(
    (item) =>
      item.verificationStatus === "verified" ||
      item.verificationStatus === "request_responded",
  ).length;
  const notFoundInteractions = interactionList.filter((item) =>
    ["button_not_found", "checkout_button_not_found", "not_tested"].includes(
      String(item.verificationStatus || "not_tested"),
    ),
  ).length;
  const closerLookCount = totalIssues + notFoundInteractions;

  const navItems = [
    { id: "overview", label: "Overview", icon: <DashboardIcon />, badge: null as number | null },
    { id: "events", label: "Events & requests", icon: <ActivityIcon className="size-[17px]" />, badge: audit ? eventRows.length : null },
    { id: "interactions", label: "Interaction tests", icon: <PointerIcon />, badge: 4 },
    { id: "diagnostics", label: "Diagnostics", icon: <TerminalIcon />, badge: audit ? totalIssues + consoleErrors.length : null },
  ];

  const tabTitles: Record<string, string> = {
    overview: "Overview",
    events: "Events & requests",
    interactions: "Interaction tests",
    diagnostics: "Diagnostics",
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
        {/* Mobile Backdrop */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/40 lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-200 lg:static lg:translate-x-0 ${
            mobileNavOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-[76px] items-center justify-between border-b border-sidebar-border px-5">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-signal text-signal-foreground">
                <ActivityIcon className="size-5" />
              </span>
              <span className="leading-tight">
                <span className="block text-[15px] font-bold tracking-normal">Signal Audit</span>
                <span className="mt-1 block font-mono text-[9px] uppercase tracking-[0.12em] text-sidebar-muted">
                  Store observability
                </span>
              </span>
            </div>
            <button
              type="button"
              className="inline-flex size-8 items-center justify-center rounded-md text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground lg:hidden"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
            >
              ✕
            </button>
          </div>

          <div className="px-3 pt-7">
            <p className="px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-sidebar-muted">
              Workspace
            </p>
            <nav className="mt-3 space-y-1" aria-label="Workspace">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`inline-flex h-10 w-full cursor-pointer items-center justify-start gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                      active
                        ? "bg-sidebar-accent text-sidebar-active"
                        : "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground"
                    }`}
                  >
                    {item.icon}
                    <span className="flex-1 text-left">{item.label}</span>
                    {item.badge !== null && (
                      <span className="font-mono text-[10px] text-sidebar-muted">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-auto p-3">
            <div className="rounded-xl border border-sidebar-border bg-sidebar-panel p-3">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent text-signal">
                  <ShoppingBagIcon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold">Connected store</p>
                  <p className="mt-1 truncate font-mono text-[10px] text-sidebar-muted">
                    {connectedDomain}
                  </p>
                </div>
                {audit && <CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-signal" />}
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-sidebar-border pt-3 font-mono text-[9px] uppercase tracking-[0.08em] text-sidebar-muted">
                <span>Audit engine</span>
                <span className="flex items-center gap-1.5 normal-case tracking-normal text-signal">
                  <span className="size-1.5 rounded-full bg-signal" />
                  Live API
                </span>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 px-2 py-2 text-[10px] text-sidebar-muted">
              <ShieldCheckIcon className="size-3.5" />
              <span>Private by design</span>
              <span className="ml-auto font-mono">v1.0</span>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <div className="min-w-0">
          <header className="flex h-[76px] items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur md:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground lg:hidden"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation"
              >
                ☰
              </button>
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                  Store workspace <span className="px-1 text-border">/</span>{" "}
                  <span className="text-foreground">{tabTitles[activeTab] || "Overview"}</span>
                </p>
                <p className="mt-1 truncate text-sm font-semibold">{connectedDomain}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 md:gap-4">
              <span className="hidden items-center gap-2 rounded-full border border-success/20 bg-success/5 px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-success sm:flex">
                <span className="size-1.5 rounded-full bg-success" />
                Audit ready
              </span>
              <span className="flex size-9 items-center justify-center rounded-full border border-border bg-surface-soft font-mono text-[10px] font-semibold">
                SA
              </span>
            </div>
          </header>

          <main className="mx-auto max-w-[1480px] px-4 pb-12 pt-6 sm:px-6 lg:px-8 xl:px-10">
            {/* Report Title Header */}
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
                  <span className="size-1.5 rounded-full bg-primary" />
                  Store tracking report
                </p>
                <h1 className="mt-2 text-[26px] font-bold leading-tight tracking-normal sm:text-[30px]">
                  Your signals, in focus.
                </h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  A clear read on what your storefront is sending out.
                </p>
              </div>
              {Boolean(audit?.auditedAt) && (
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <ClockIcon className="size-3.5" />
                  <span>
                    Last audit ·{" "}
                    {new Date(String(audit?.auditedAt)).toLocaleString([], {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              )}
            </div>

            {/* Dark Feature Hero Audit Card */}
            <section
              className="grid gap-6 rounded-2xl border border-feature-border bg-feature p-5 text-feature-foreground shadow-panel md:grid-cols-[minmax(0,0.92fr)_minmax(370px,1.08fr)] md:items-center md:px-7 md:py-6"
              aria-labelledby="audit-heading"
            >
              <div>
                <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-feature-muted">
                  <SparklesIcon className="size-3.5 text-signal" />
                  New store audit
                </div>
                <h2
                  id="audit-heading"
                  className="mt-3 max-w-[470px] text-[23px] font-semibold leading-[1.2] tracking-normal sm:text-[26px]"
                >
                  Know exactly what your store is tracking.
                </h2>
                <p className="mt-2 max-w-[440px] text-[12px] leading-5 text-feature-muted">
                  Inspect the tags, event requests, and storefront interactions that shape your measurement setup.
                </p>
              </div>
              <div>
                <form onSubmit={runAudit} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label htmlFor="store-url" className="sr-only">
                    Shopify store URL
                  </label>
                  <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border border-feature-border bg-feature-input px-3">
                    <EarthIcon className="size-4 shrink-0 text-signal" />
                    <input
                      id="store-url"
                      type="url"
                      inputMode="url"
                      placeholder="https://your-store.com"
                      value={storeUrl}
                      onChange={(event) => setStoreUrl(event.target.value)}
                      disabled={loading || Boolean(manualBusy) || Boolean(manualSessionId) || Boolean(recorderStoreUrl)}
                      className="min-w-0 flex-1 bg-transparent font-mono text-[12px] text-feature-foreground outline-none placeholder:text-feature-muted"
                    />
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={loading || Boolean(manualBusy) || Boolean(manualSessionId) || Boolean(recorderStoreUrl)}
                      className="inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90 disabled:cursor-wait disabled:opacity-60"
                    >
                      {loading ? "Auditing…" : "Run audit"}
                      <ArrowRightIcon className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void startManualAudit()}
                      disabled={loading || Boolean(manualBusy) || Boolean(manualSessionId) || Boolean(recorderStoreUrl)}
                      className="inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-feature-border bg-feature-input px-4 py-2 text-sm font-semibold text-feature-foreground transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {manualBusy === "starting" ? "Opening…" : "Manual test"}
                    </button>
                  </div>
                </form>
                <p className="mt-2 flex items-center gap-1.5 text-[10px] leading-4 text-feature-muted">
                  <AlertCircleIcon className="size-3 shrink-0 text-signal" />
                  Run an automated audit or open Manual test to click through custom flows in a live browser.
                </p>
                {error && (
                  <div className="mt-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[11px] text-red-200">
                    {error}
                  </div>
                )}
              </div>
            </section>

            {/* Active Manual Test Session Panel */}
            {manualSessionId && (
              <section
                className="mt-6 rounded-2xl border border-primary/30 bg-card p-5 shadow-tile sm:p-6"
                aria-live="polite"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-primary">
                      <span className="size-2 animate-pulse rounded-full bg-primary" />
                      Manual testing active
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-foreground">
                      Perform your actions in the opened browser window
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Navigate, click buttons, open drawers, or trigger custom events. When you are done, click{" "}
                      <span className="font-semibold text-foreground">Finish &amp; show events</span> to load the full report.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span className="max-w-full truncate rounded-md border border-border bg-surface-soft px-2.5 py-1 text-foreground">
                        {manualStatus?.currentUrl || storeUrl}
                      </span>
                      <span className="rounded-md border border-border bg-surface-soft px-2.5 py-1 text-muted-foreground">
                        {manualStatus?.capturedEventsCount ?? 0} events captured
                      </span>
                      <span className="rounded-md border border-border bg-surface-soft px-2.5 py-1 text-muted-foreground">
                        {manualStatus?.totalRequests ?? 0} tracking requests
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void finishManualAudit(false)}
                      disabled={manualBusy === "finishing"}
                      className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90 disabled:cursor-wait disabled:opacity-60"
                    >
                      {manualBusy === "finishing" ? "Collecting report…" : "Finish & show events →"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void finishManualAudit(true)}
                      disabled={manualBusy === "finishing"}
                      className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-border bg-card px-3.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-soft hover:text-foreground disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Online Live Store Recorder Panel (Vercel / Remote) */}
            {recorderStoreUrl && !manualSessionId && (
              <section
                className="mt-6 rounded-2xl border border-primary/30 bg-card p-5 shadow-tile sm:p-6"
                aria-live="polite"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-primary">
                      <span className="size-2 animate-pulse rounded-full bg-primary" />
                      Manual testing · Live Store Recorder
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-foreground">
                      Record manual events directly on your store
                    </h3>
                    <ol className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                      <li>
                        <span className="font-semibold text-foreground">1. Save recorder (one-time):</span>{" "}
                        Drag{" "}
                        <a
                          ref={(el) => {
                            if (el) el.setAttribute("href", bookmarkletHref);
                          }}
                          onClick={(e) => e.preventDefault()}
                          draggable
                          className="inline-flex cursor-grab items-center rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary hover:bg-primary/20"
                          title="Drag this button to your browser bookmarks bar"
                        >
                          Signal Audit Recorder
                        </a>{" "}
                        to your bookmarks bar (or copy the script for DevTools Console).
                      </li>
                      <li>
                        <span className="font-semibold text-foreground">2. Open your store &amp; click the bookmarklet:</span>{" "}
                        Browse, click buttons, and trigger custom events.
                      </li>
                      <li>
                        <span className="font-semibold text-foreground">3. Click Finish &amp; Send:</span>{" "}
                        On the floating widget in the bottom-right corner of the store, click{" "}
                        <span className="font-semibold text-foreground">Finish &amp; Send</span> to view the full report here.
                      </li>
                    </ol>
                    {recorderPasteOpen && (
                      <div className="mt-3 rounded-xl border border-border bg-surface-soft p-3">
                        <label htmlFor="recorder-json-input" className="block text-[11px] font-semibold text-foreground">
                          Paste captured JSON from the recorder widget
                        </label>
                        <textarea
                          id="recorder-json-input"
                          rows={3}
                          value={recorderPasteText}
                          onChange={(e) => setRecorderPasteText(e.target.value)}
                          placeholder='{"url":"https://...","requests":[...]}'
                          className="mt-1.5 w-full rounded-lg border border-border bg-card p-2 font-mono text-[11px] text-foreground outline-none focus:border-primary"
                        />
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            disabled={manualBusy === "finishing" || !recorderPasteText.trim()}
                            onClick={() => {
                              try {
                                const parsed = objectValue(JSON.parse(recorderPasteText));
                                void ingestManualRecording(parsed);
                              } catch {
                                setError("Invalid recorder JSON. Click Copy JSON in the store widget and paste again.");
                              }
                            }}
                            className="inline-flex h-8 cursor-pointer items-center rounded-lg bg-primary px-3 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                          >
                            {manualBusy === "finishing" ? "Loading…" : "Load events from JSON"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        window.open(recorderStoreUrl, "_blank");
                      }}
                      className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow transition-colors hover:bg-primary/90"
                    >
                      Open store in new tab →
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(recorderScript).then(() => {
                          setRecorderCopied(true);
                          setTimeout(() => setRecorderCopied(false), 2000);
                        });
                      }}
                      className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-soft"
                    >
                      {recorderCopied ? "Script copied!" : "Copy script"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecorderPasteOpen((prev) => !prev)}
                      className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-soft"
                    >
                      Paste JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRecorderStoreUrl(null);
                        setRecorderPasteOpen(false);
                        setRecorderPasteText("");
                      }}
                      className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-border bg-card px-3.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-soft hover:text-foreground"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* Empty State */}
            {!audit && !loading && !manualSessionId && !recorderStoreUrl && (
              <section className="mt-6 flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-4 text-center shadow-tile">
                <span className="flex size-12 items-center justify-center rounded-xl bg-surface-soft text-primary">
                  <ActivityIcon className="size-6" />
                </span>
                <h3 className="mt-4 text-base font-semibold">Ready to inspect a storefront</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Enter a Shopify product or store URL above to generate a live tracking report.
                </p>
              </section>
            )}

            {/* Loading State */}
            {loading && (
              <section className="mt-6 flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-border bg-card px-4 text-center shadow-tile">
                <div className="h-1 w-48 overflow-hidden rounded-full bg-surface-soft">
                  <div className="h-full w-1/2 animate-pulse rounded-full bg-primary" />
                </div>
                <strong className="mt-4 text-sm font-semibold">Auditing storefront…</strong>
                <p className="mt-1 text-xs text-muted-foreground">
                  Loading the store and collecting tracking signals. This may take a little while.
                </p>
              </section>
            )}

            {/* Audit Results */}
            {audit && (
              <>
                {/* 4 KPI Summary Cards */}
                <section className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Audit summary">
                  <article className="rounded-xl border border-border bg-card px-4 py-4 shadow-tile sm:px-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[11px] font-medium text-muted-foreground">Platforms found</p>
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-soft text-primary">
                        <BoxesIcon className="size-4" />
                      </span>
                    </div>
                    <div className="mt-2 flex items-end justify-between gap-2">
                      <p className="font-mono text-[27px] font-semibold leading-none tracking-normal">
                        {String(detectedPlatformsCount).padStart(2, "0")}
                      </p>
                      <p className="pb-0.5 text-right text-[9px] leading-4 text-muted-foreground">
                        Across analytics &amp; ads
                      </p>
                    </div>
                  </article>

                  <article className="rounded-xl border border-border bg-card px-4 py-4 shadow-tile sm:px-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[11px] font-medium text-muted-foreground">Requests captured</p>
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-soft text-info">
                        <ActivityIcon className="size-4" />
                      </span>
                    </div>
                    <div className="mt-2 flex items-end justify-between gap-2">
                      <p className="font-mono text-[27px] font-semibold leading-none tracking-normal">
                        {totalEvents}
                      </p>
                      <p className="pb-0.5 text-right text-[9px] leading-4 text-muted-foreground">
                        Across {activeDestinationsCount} destinations
                      </p>
                    </div>
                  </article>

                  <article className="rounded-xl border border-border bg-card px-4 py-4 shadow-tile sm:px-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[11px] font-medium text-muted-foreground">Need a closer look</p>
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-soft text-warning">
                        <AlertCircleIcon className="size-4" />
                      </span>
                    </div>
                    <div className="mt-2 flex items-end justify-between gap-2">
                      <p className="font-mono text-[27px] font-semibold leading-none tracking-normal">
                        {String(closerLookCount).padStart(2, "0")}
                      </p>
                      <p className="pb-0.5 text-right text-[9px] leading-4 text-muted-foreground">
                        Failed or unverified
                      </p>
                    </div>
                  </article>

                  <article className="rounded-xl border border-border bg-card px-4 py-4 shadow-tile sm:px-5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[11px] font-medium text-muted-foreground">Data layer events</p>
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-soft text-signal">
                        <CodeXmlIcon className="size-4" />
                      </span>
                    </div>
                    <div className="mt-2 flex items-end justify-between gap-2">
                      <p className="font-mono text-[27px] font-semibold leading-none tracking-normal">
                        {numberValue(objectValue(audit.dataLayer).eventCount)}
                      </p>
                      <p className="pb-0.5 text-right text-[9px] leading-4 text-muted-foreground">
                        Events observed
                      </p>
                    </div>
                  </article>
                </section>

                {/* Overview Tab */}
                {activeTab === "overview" && (
                  <div className="mt-8 space-y-8">
                    <section aria-labelledby="platforms-heading">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <p className="font-mono text-[9px] uppercase tracking-[0.13em] text-muted-foreground">
                            Installation health
                          </p>
                          <h2 className="mt-1 text-[17px] font-semibold tracking-normal" id="platforms-heading">
                            Your tracking stack
                          </h2>
                        </div>
                        <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-muted-foreground">
                          {detectedPlatformsCount} platforms observed
                        </span>
                      </div>
                      <div className="mt-4 grid gap-3 xl:grid-cols-2">
                        <PlatformCard
                          name="Google Tag Manager"
                          category="Tag manager"
                          platform={gtm}
                          identifier="GTM"
                          iconUrl="https://cdn.shopify.com/s/files/1/0830/9820/6242/files/gtm-icon.png?v=1795840326"
                        />
                        <PlatformCard
                          name="Google Analytics 4"
                          category="Analytics"
                          platform={ga4}
                          identifier="GA"
                          iconUrl="https://cdn.shopify.com/s/files/1/0830/9820/6242/files/ga4-icon.png?v=1795840400"
                        />
                        <PlatformCard
                          name="Google Ads"
                          category="Advertising"
                          platform={ads}
                          identifier="AD"
                          iconUrl="https://cdn.shopify.com/s/files/1/0830/9820/6242/files/Google_Ads_icon_6d5bc992-eba1-4ef8-84c0-c0ad9b78ad6d.jpg?v=1795840400"
                        />
                        <PlatformCard
                          name="Meta Pixel"
                          category="Advertising"
                          platform={meta}
                          identifier="M"
                          iconUrl="https://cdn.shopify.com/s/files/1/0830/9820/6242/files/Meta_icon_220d262a-f743-4460-86e8-c2e3e7c7cadf.png?v=1795840893"
                        />
                        <PlatformCard
                          name="Microsoft Clarity"
                          category="Analytics"
                          platform={clarity}
                          identifier="CL"
                          iconUrl="https://cdn.shopify.com/s/files/1/0830/9820/6242/files/clarity-icon.jpg?v=1795840400"
                        />
                      </div>
                    </section>

                    <section aria-labelledby="events-heading">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <p className="font-mono text-[9px] uppercase tracking-[0.13em] text-muted-foreground">
                            Live request log
                          </p>
                          <h2 className="mt-1 text-[17px] font-semibold tracking-normal" id="events-heading">
                            Recent events &amp; requests
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab("events")}
                          className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium text-primary transition-colors hover:bg-accent hover:text-accent-foreground"
                        >
                          View all <ArrowRightIcon className="size-3.5" />
                        </button>
                      </div>
                      <div className="mt-4">
                        {eventRows.length ? (
                          <EventsTable rows={eventRows.slice(0, 6)} />
                        ) : (
                          <div className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground shadow-tile">
                            No event request records were returned by this audit.
                          </div>
                        )}
                      </div>
                    </section>

                    <section aria-labelledby="tests-heading">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <p className="font-mono text-[9px] uppercase tracking-[0.13em] text-muted-foreground">
                            Browser-level checks
                          </p>
                          <h2 className="mt-1 text-[17px] font-semibold tracking-normal" id="tests-heading">
                            Interaction tests
                          </h2>
                        </div>
                        <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-muted-foreground">
                          {passedInteractions} passed · {notFoundInteractions} not found
                        </span>
                      </div>
                      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                        <InteractionCard title="Page view" interaction={pageView} />
                        <InteractionCard title="View item" interaction={viewItem} />
                        <InteractionCard title="Add to cart" interaction={addToCart} />
                        <InteractionCard title="Begin checkout" interaction={beginCheckout} />
                      </div>

                      <PlatformEventsAccordion groups={eventsByPlatform} />
                    </section>
                  </div>
                )}

                {/* Events & Requests Tab */}
                {activeTab === "events" && (
                  <section className="mt-8">
                    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <p className="font-mono text-[9px] uppercase tracking-[0.13em] text-muted-foreground">
                          Captured activity
                        </p>
                        <h2 className="mt-1 text-[17px] font-semibold tracking-normal">
                          Events &amp; network requests
                        </h2>
                      </div>
                      <span className="rounded-full border border-border bg-card px-3 py-1 font-mono text-[10px] text-muted-foreground">
                        {eventRows.length} records
                      </span>
                    </div>
                    {eventRows.length ? (
                      <EventsTable rows={eventRows} />
                    ) : (
                      <div className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground shadow-tile">
                        No event request records were returned by this audit.
                      </div>
                    )}
                  </section>
                )}

                {/* Interaction Tests Tab */}
                {activeTab === "interactions" && (
                  <section className="mt-8">
                    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <p className="font-mono text-[9px] uppercase tracking-[0.13em] text-muted-foreground">
                          Automation results
                        </p>
                        <h2 className="mt-1 text-[17px] font-semibold tracking-normal">
                          Interaction tests
                        </h2>
                      </div>
                      <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-muted-foreground">
                        {passedInteractions} passed · {notFoundInteractions} not found
                      </span>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                      <InteractionCard title="Page view" interaction={pageView} />
                      <InteractionCard title="View item" interaction={viewItem} />
                      <InteractionCard title="Add to cart" interaction={addToCart} />
                      <InteractionCard title="Begin checkout" interaction={beginCheckout} />
                    </div>
                    <PlatformEventsAccordion groups={eventsByPlatform} />
                  </section>
                )}

                {/* Diagnostics Tab */}
                {activeTab === "diagnostics" && (
                  <section className="mt-8 space-y-6">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <article className="rounded-xl border border-border bg-card p-4 shadow-tile">
                        <span className="text-[11px] font-medium text-muted-foreground">Total network requests</span>
                        <strong className="mt-2 block font-mono text-2xl font-semibold">
                          {numberValue(objectValue(audit.diagnostics).totalNetworkRequests)}
                        </strong>
                      </article>
                      <article className="rounded-xl border border-border bg-card p-4 shadow-tile">
                        <span className="text-[11px] font-medium text-muted-foreground">Unclassified requests</span>
                        <strong className="mt-2 block font-mono text-2xl font-semibold">
                          {numberValue(objectValue(objectValue(audit.diagnostics).unclassifiedDestinationRequests).total)}
                        </strong>
                      </article>
                      <article className="rounded-xl border border-border bg-card p-4 shadow-tile">
                        <span className="text-[11px] font-medium text-muted-foreground">Console errors</span>
                        <strong className="mt-2 block font-mono text-2xl font-semibold">
                          {consoleErrors.length}
                        </strong>
                      </article>
                    </div>

                    {consoleErrors.length > 0 && (
                      <div className="rounded-xl border border-border bg-card p-4 shadow-tile">
                        <h3 className="text-xs font-semibold">Console errors</h3>
                        <div className="mt-3 divide-y divide-border rounded-lg border border-border bg-surface-soft">
                          {consoleErrors.map((msg, idx) => (
                            <div key={idx} className="flex gap-3 px-3 py-2 font-mono text-[10px]">
                              <span className="text-muted-foreground">{idx + 1}</span>
                              <code className="break-all text-danger">{String(msg)}</code>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <details className="rounded-xl border border-border bg-card p-4 shadow-tile">
                      <summary className="cursor-pointer text-xs font-semibold">
                        Raw JSON audit payload
                      </summary>
                      <pre className="mt-3 max-h-[460px] overflow-auto rounded-lg border border-border bg-surface-soft p-3 font-mono text-[10px]">
                        {JSON.stringify(audit, null, 2)}
                      </pre>
                    </details>
                  </section>
                )}
              </>
            )}

            <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-[10px] text-muted-foreground">
              <span className="flex items-center gap-2">
                <ActivityIcon className="size-3.5" />
                Signal Audit <span className="text-border">/</span> Live report
              </span>
              <span className="font-mono">Live Playwright browser audit</span>
            </footer>
          </main>
        </div>
      </div>
    </div>
  );
}
