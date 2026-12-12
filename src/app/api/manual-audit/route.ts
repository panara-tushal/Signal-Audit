import { NextRequest, NextResponse } from "next/server";
import type { Browser, Page, Request as PlaywrightRequest } from "playwright";
import { randomUUID } from "node:crypto";
import {
    buildAuditResponsePayload,
    extractMatchingEventsFromRecord,
    isPublicHostname,
    unique,
    type RequestRecord,
} from "@/lib/tracking-audit";

export const runtime = "nodejs";

type ManualSession = {
    id: string;
    browser: Browser;
    page: Page;
    networkRequests: RequestRecord[];
    consoleErrors: string[];
    observedDataLayerEvents: Set<string>;
    latestHtml: string;
    latestScripts: string[];
    lastUrl: string;
    closed: boolean;
};

const globalForManual = globalThis as typeof globalThis & {
    __manualAuditSessions?: Map<string, ManualSession>;
};

const sessions =
    globalForManual.__manualAuditSessions ||
    (globalForManual.__manualAuditSessions = new Map<string, ManualSession>());

async function snapshotPageData(session: ManualSession) {
    if (session.closed) return;
    try {
        session.lastUrl = session.page.url() || session.lastUrl;
        session.latestHtml = await session.page.content();
        const evalData = await session.page.evaluate(() => {
            const scripts = Array.from(document.scripts)
                .map((s) => s.src)
                .filter(Boolean);
            const w = window as Window & { dataLayer?: unknown[] };
            const layer = Array.isArray(w.dataLayer) ? w.dataLayer : [];
            const dlEvents: string[] = [];
            for (const item of layer) {
                if (
                    (Array.isArray(item) ||
                        (typeof item === "object" &&
                            item !== null &&
                            0 in item)) &&
                    (item as Record<number, unknown>)[0] === "event"
                ) {
                    const ev = (item as Record<number, unknown>)[1];
                    if (typeof ev === "string") dlEvents.push(ev);
                } else if (
                    typeof item === "object" &&
                    item !== null &&
                    "event" in item
                ) {
                    const ev = (item as { event?: unknown }).event;
                    if (typeof ev === "string") dlEvents.push(ev);
                }
            }
            return {
                scripts,
                dlExists: Array.isArray(w.dataLayer),
                dlCount: layer.length,
                dlEvents,
            };
        });
        session.latestScripts = evalData.scripts;
        evalData.dlEvents.forEach((ev) => session.observedDataLayerEvents.add(ev));
        return evalData;
    } catch {
        return null;
    }
}

export async function GET(request: NextRequest) {
    const sessionId = request.nextUrl.searchParams.get("sessionId") || "";
    const session = sessions.get(sessionId);

    if (!session) {
        return NextResponse.json(
            { error: "Manual audit session not found." },
            { status: 404 }
        );
    }

    if (!session.closed) {
        await snapshotPageData(session);
    }

    const capturedEventsCount = session.networkRequests.reduce((sum, req) => {
        const matches = extractMatchingEventsFromRecord(req, (name) =>
            Boolean(name && name.trim())
        );
        return sum + matches.length;
    }, 0);

    return NextResponse.json({
        success: true,
        active: !session.closed,
        currentUrl: session.lastUrl,
        totalRequests: session.networkRequests.length,
        capturedEventsCount,
    });
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const action = String(body.action || "start");

        if (action === "ingest") {
            const rawUrl = body.url;
            if (typeof rawUrl !== "string" || !rawUrl.trim()) {
                return NextResponse.json(
                    { error: "Please provide a store URL." },
                    { status: 400 }
                );
            }

            let parsedUrl: URL;
            try {
                const inputUrl = rawUrl.trim();
                parsedUrl = new URL(
                    /^https?:\/\//i.test(inputUrl) ? inputUrl : `https://${inputUrl}`
                );
            } catch {
                return NextResponse.json(
                    { error: "Invalid store URL." },
                    { status: 400 }
                );
            }

            if (
                !["http:", "https:"].includes(parsedUrl.protocol) ||
                !parsedUrl.hostname.includes(".") ||
                !(await isPublicHostname(parsedUrl.hostname))
            ) {
                return NextResponse.json(
                    { error: "Please provide a valid public website URL." },
                    { status: 400 }
                );
            }

            const rawRequests = Array.isArray(body.requests) ? body.requests : [];
            const networkRequests: RequestRecord[] = rawRequests
                .filter((r: unknown): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
                .slice(0, 4000)
                .map((r: Record<string, unknown>) => ({
                    url: String(r.url || ""),
                    method: String(r.method || "GET"),
                    postData: typeof r.postData === "string" ? r.postData : undefined,
                    status: typeof r.status === "number" ? r.status : 200,
                    ok: typeof r.ok === "boolean" ? r.ok : true,
                    timestamp: typeof r.timestamp === "number" ? r.timestamp : Date.now(),
                    page: typeof r.page === "string" ? r.page : "/",
                }))
                .filter((r: RequestRecord) => Boolean(r.url));

            const rawDlEvents: unknown[] = Array.isArray(body.dataLayerEvents)
                ? body.dataLayerEvents
                : [];
            const dataLayerEvents = unique<string>(
                rawDlEvents.filter(
                    (v): v is string => typeof v === "string" && Boolean(v.trim())
                )
            );
            const rawScripts: unknown[] = Array.isArray(body.scripts) ? body.scripts : [];
            const scriptSources = unique<string>(
                rawScripts.filter(
                    (v): v is string => typeof v === "string" && Boolean(v.trim())
                )
            );
            const consoleErrors = (Array.isArray(body.consoleErrors) ? body.consoleErrors : [])
                .filter((v: unknown): v is string => typeof v === "string")
                .slice(0, 30);
            const html = typeof body.html === "string" ? body.html.slice(0, 200000) : "";
            const dlCount =
                typeof body.dataLayerCount === "number"
                    ? body.dataLayerCount
                    : dataLayerEvents.length;

            const payload = buildAuditResponsePayload({
                storeUrl: parsedUrl.toString(),
                html,
                scriptSources,
                networkRequests,
                dataLayer: {
                    exists: Boolean(body.dataLayerExists) || dataLayerEvents.length > 0,
                    eventCount: dlCount,
                    events: dataLayerEvents,
                },
                consoleErrors,
            });

            return NextResponse.json(payload);
        }

        if (action === "start") {
            const storeUrl = body.url;
            if (typeof storeUrl !== "string" || !storeUrl.trim()) {
                return NextResponse.json(
                    { error: "Please provide a store URL." },
                    { status: 400 }
                );
            }

            let parsedUrl: URL;
            try {
                const inputUrl = storeUrl.trim();
                parsedUrl = new URL(
                    /^https?:\/\//i.test(inputUrl) ? inputUrl : `https://${inputUrl}`
                );
            } catch {
                return NextResponse.json(
                    { error: "Invalid store URL." },
                    { status: 400 }
                );
            }

            if (
                !["http:", "https:"].includes(parsedUrl.protocol) ||
                !parsedUrl.hostname.includes(".") ||
                !(await isPublicHostname(parsedUrl.hostname))
            ) {
                return NextResponse.json(
                    { error: "Please provide a valid public website URL." },
                    { status: 400 }
                );
            }

            if (process.env.VERCEL === "1" || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)) {
                return NextResponse.json({
                    success: true,
                    mode: "extension",
                    store: parsedUrl.toString(),
                });
            }

            const { chromium } = await import("playwright");
            const browser = await chromium.launch({
                headless: false,
                args: ["--start-maximized"],
            });
            const page = await browser.newPage({
                viewport: null,
                userAgent:
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            });
            await page.bringToFront().catch(() => {});

            const networkRequests: RequestRecord[] = [];
            const requestMap = new Map<PlaywrightRequest, RequestRecord>();
            const consoleErrors: string[] = [];

            const sessionId = randomUUID();
            const session: ManualSession = {
                id: sessionId,
                browser,
                page,
                networkRequests,
                consoleErrors,
                observedDataLayerEvents: new Set<string>(),
                latestHtml: "",
                latestScripts: [],
                lastUrl: parsedUrl.toString(),
                closed: false,
            };

            browser.on("disconnected", () => {
                session.closed = true;
            });

            const hostnameCache = new Map<string, boolean>();
            await page.route("**/*", async (route) => {
                try {
                    const requestUrl = new URL(route.request().url());
                    if (!["http:", "https:"].includes(requestUrl.protocol)) {
                        await route.continue();
                        return;
                    }
                    let allowed = hostnameCache.get(requestUrl.hostname);
                    if (allowed === undefined) {
                        allowed = await isPublicHostname(requestUrl.hostname);
                        hostnameCache.set(requestUrl.hostname, allowed);
                    }
                    if (allowed) {
                        await route.continue();
                    } else {
                        await route.abort();
                    }
                } catch {
                    await route.abort();
                }
            });

            page.on("request", (browserRequest) => {
                const url = browserRequest.url();
                const isTracking =
                    /facebook\.com\/tr/i.test(url) ||
                    /google-analytics\.com/i.test(url) ||
                    /googletagmanager\.com/i.test(url) ||
                    /googleadservices\.com/i.test(url) ||
                    /\/g\/collect|\/collect/i.test(url) ||
                    /clarity\.ms/i.test(url);

                if (networkRequests.length >= 4000 && !isTracking) return;

                const record: RequestRecord = {
                    url,
                    method: browserRequest.method(),
                    postData: browserRequest.postData() || undefined,
                    timestamp: Date.now(),
                    page: (() => {
                        try {
                            return new URL(page.url()).pathname || "/";
                        } catch {
                            return "/";
                        }
                    })(),
                };

                networkRequests.push(record);
                requestMap.set(browserRequest, record);
            });

            page.on("response", (response) => {
                const record = requestMap.get(response.request());
                if (record) {
                    record.status = response.status();
                    record.ok = response.ok();
                }
            });

            page.on("console", (message) => {
                if (message.type() === "error" && consoleErrors.length < 30) {
                    consoleErrors.push(message.text());
                }
            });

            page.on("pageerror", (err) => {
                if (consoleErrors.length < 30) {
                    consoleErrors.push(err.message);
                }
            });

            await page.goto(parsedUrl.toString(), {
                waitUntil: "domcontentloaded",
                timeout: 45000,
            });
            await page.bringToFront().catch(() => {});
            await snapshotPageData(session);

            sessions.set(sessionId, session);

            return NextResponse.json({
                success: true,
                sessionId,
                store: parsedUrl.toString(),
            });
        }

        if (action === "finish") {
            const sessionId = String(body.sessionId || "");
            const session = sessions.get(sessionId);
            if (!session) {
                return NextResponse.json(
                    { error: "Manual audit session not found." },
                    { status: 404 }
                );
            }

            const snap = await snapshotPageData(session);
            if (!session.closed) {
                session.closed = true;
                await session.browser.close().catch(() => {});
            }

            const payload = buildAuditResponsePayload({
                storeUrl: session.lastUrl,
                html: session.latestHtml,
                scriptSources: session.latestScripts,
                networkRequests: session.networkRequests,
                dataLayer: {
                    exists: snap?.dlExists ?? session.observedDataLayerEvents.size > 0,
                    eventCount:
                        snap?.dlCount ?? session.observedDataLayerEvents.size,
                    events: unique(Array.from(session.observedDataLayerEvents)),
                },
                consoleErrors: session.consoleErrors,
            });

            sessions.delete(sessionId);
            return NextResponse.json(payload);
        }

        return NextResponse.json({ error: "Invalid action." }, { status: 400 });
    } catch (error) {
        return NextResponse.json(
            {
                success: false,
                error:
                    error instanceof Error
                        ? error.message
                        : "Manual audit failed.",
            },
            { status: 500 }
        );
    }
}

