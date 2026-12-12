
import { NextRequest, NextResponse } from "next/server";
import type { Browser, Request as PlaywrightRequest } from "playwright";
import { isIP } from "node:net";
import { lookup } from "node:dns/promises";
import { extractEventParameters } from "@/lib/tracking-audit";

export const runtime = "nodejs";
export const maxDuration = 60;

async function launchHeadlessBrowser(): Promise<Browser> {
    if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
        const sparticuz = (await import("@sparticuz/chromium")).default;
        const { chromium } = await import("playwright-core");
        return (await chromium.launch({
            args: sparticuz.args,
            executablePath: await sparticuz.executablePath(),
            headless: true,
        })) as unknown as Browser;
    }

    const { chromium } = await import("playwright");
    return chromium.launch({ headless: true });
}

type RequestRecord = {
    url: string;
    method: string;
    postData?: string;
    status?: number;
    ok?: boolean;
    timestamp?: number;
    page?: string;
};

const unique = <T>(values: T[]): T[] => [...new Set(values)];

const summarizeRequests = (items: RequestRecord[]) => ({
    total: items.length,
    successfulResponses: items.filter((item) => item.ok === true).length,
    failedResponses: items.filter((item) => item.ok === false).length,
    pendingResponses: items.filter((item) => item.status === undefined).length,
});

function isPageViewEventName(name: string | null | undefined): boolean {
    if (!name || typeof name !== "string") return false;
    const clean = name.trim().toLowerCase().replace(/[-_\s]/g, "");
    return clean === "pageview" || clean === "pagevisit";
}

function isViewItemEventName(name: string | null | undefined): boolean {
    if (!name || typeof name !== "string") return false;
    const clean = name.trim().toLowerCase().replace(/[-_\s]/g, "");
    return (
        clean === "viewitem" ||
        clean === "viewcontent" ||
        clean === "productviewed" ||
        clean === "viewedproduct" ||
        clean === "viewproduct" ||
        clean === "productview" ||
        clean === "viewpdp" ||
        clean === "pdpview" ||
        clean === "itemview"
    );
}

function isCartEventName(name: string | null | undefined): boolean {
    if (!name || typeof name !== "string") return false;
    const clean = name.trim().toLowerCase().replace(/[-_\s]/g, "");
    return (
        clean === "addtocart" ||
        clean === "cartadd" ||
        clean === "addedtocart" ||
        clean === "itemadded" ||
        clean === "addtocartitem" ||
        clean === "productaddedtocart"
    );
}

interface CartEventRecord {
    eventName: string;
    destinationId: string;
    method: string;
    responseStatus: number | null;
    responseSuccessful: boolean | null;
    requestRecord: RequestRecord;
}

function extractMatchingEventsFromRecord(
    record: RequestRecord,
    matcher: (name: string | null | undefined) => boolean
): CartEventRecord[] {
    const results: CartEventRecord[] = [];

    const addIfMatch = (
        evName: string | null | undefined,
        destId: string | null | undefined
    ) => {
        if (evName && destId && matcher(evName)) {
            const trimmedEv = evName.trim();
            const trimmedDest = destId.trim();
            if (
                !results.some(
                    (e) =>
                        e.eventName === trimmedEv &&
                        e.destinationId === trimmedDest
                )
            ) {
                results.push({
                    eventName: trimmedEv,
                    destinationId: trimmedDest,
                    method: record.method,
                    responseStatus: record.status ?? null,
                    responseSuccessful: record.ok ?? null,
                    requestRecord: record,
                });
            }
        }
    };

    // 1. Google Analytics 4, Google Ads, or Google collection requests
    const isGoogleCollection =
        /\/g\/collect|\/collect/.test(record.url) ||
        record.url.includes("google-analytics.com") ||
        record.url.includes("googleadservices.com") ||
        (record.postData && record.postData.includes("tid="));

    if (isGoogleCollection) {
        const urlParams = new URLSearchParams();
        try {
            const u = new URL(record.url);
            u.searchParams.forEach((v, k) => urlParams.append(k, v));
        } catch {}

        const tidFromUrl = urlParams.get("tid");
        for (const en of urlParams.getAll("en")) {
            addIfMatch(en, tidFromUrl);
        }

        if (record.postData) {
            const lines = record.postData
                .split(/\r?\n/)
                .filter((l) => l.trim().length > 0);
            const tidFromBody =
                lines
                    .map((l) => {
                        try {
                            return new URLSearchParams(l).get("tid");
                        } catch {
                            return null;
                        }
                    })
                    .find(Boolean) || null;

            for (const line of lines) {
                try {
                    const lineParams = new URLSearchParams(line);
                    const tid = lineParams.get("tid") || tidFromUrl || tidFromBody;
                    const ens = lineParams.getAll("en");
                    if (ens.length > 0) {
                        for (const en of ens) addIfMatch(en, tid);
                    } else {
                        addIfMatch(urlParams.get("en"), tid);
                    }
                } catch {}
            }

            try {
                const data = JSON.parse(record.postData);
                const tid =
                    data.client_id ||
                    data.tid ||
                    data.measurement_id ||
                    tidFromUrl;
                if (Array.isArray(data.events)) {
                    for (const ev of data.events) {
                        addIfMatch(ev.name || ev.en, tid);
                    }
                } else {
                    addIfMatch(data.en || data.event || data.name, tid);
                }
            } catch {}
        }
    }

    // 2. Meta Pixel requests (facebook.com/tr)
    const isMeta = isMetaPixelUrl(record.url);
    if (isMeta) {
        const { pixelIds, eventName } = extractMetaPixelDetails(record);
        for (const pid of pixelIds) {
            addIfMatch(eventName, pid);
        }
    }

    // 3. Other destinations (TikTok, Pinterest, Klaviyo, custom pixels)
    try {
        const u = new URL(record.url);
        const params = new URLSearchParams(u.search);
        if (record.postData) {
            try {
                const bodyParams = new URLSearchParams(record.postData);
                bodyParams.forEach((v, k) => params.append(k, v));
            } catch {}
        }

        if (u.hostname.includes("tiktok.com")) {
            let ev = params.get("event") || params.get("event_name");
            let id =
                params.get("pixel_code") || params.get("sdkid") || "TikTok";
            if (record.postData) {
                try {
                    const data = JSON.parse(record.postData);
                    ev = ev || data?.event || data?.event_name;
                    id =
                        data?.context?.pixel?.code ||
                        data?.pixel_code ||
                        id;
                } catch {}
            }
            addIfMatch(ev, id);
        } else if (u.hostname.includes("pinterest.com")) {
            const ev = params.get("event");
            const id =
                params.get("tid") || params.get("tag_id") || "Pinterest";
            addIfMatch(ev, id);
        } else if (u.hostname.includes("klaviyo.com")) {
            const ev = params.get("event") || params.get("metric_name");
            const id =
                params.get("company_id") || params.get("token") || "Klaviyo";
            addIfMatch(ev, id);
        } else if (u.hostname.includes("snapchat.com")) {
            const ev = params.get("ev") || params.get("event");
            const id = params.get("pid") || "Snapchat";
            addIfMatch(ev, id);
        } else if (u.hostname.includes("bing.com")) {
            const ev = params.get("ea") || params.get("ev");
            const id = params.get("ti") || "Microsoft Ads";
            addIfMatch(ev, id);
        } else if (!isGoogleCollection && !isMeta) {
            const ev =
                params.get("en") ||
                params.get("event") ||
                params.get("eventName") ||
                params.get("ev");
            const id =
                params.get("tid") ||
                params.get("id") ||
                params.get("pixel_id") ||
                params.get("tag_id");
            addIfMatch(ev, id);
        }
    } catch {}

    return results;
}

function extractPageViewEventsFromRecord(
    record: RequestRecord
): CartEventRecord[] {
    return extractMatchingEventsFromRecord(record, isPageViewEventName);
}

function extractViewItemEventsFromRecord(
    record: RequestRecord
): CartEventRecord[] {
    return extractMatchingEventsFromRecord(record, isViewItemEventName);
}

function extractCartEventsFromRecord(record: RequestRecord): CartEventRecord[] {
    return extractMatchingEventsFromRecord(record, isCartEventName);
}

function isBeginCheckoutEventName(name: string | null | undefined): boolean {
    if (!name || typeof name !== "string") return false;
    const clean = name.trim().toLowerCase().replace(/[-_\s]/g, "");
    return (
        clean === "begincheckout" ||
        clean === "checkoutstart" ||
        clean === "checkoutstarted" ||
        clean === "initiatecheckout" ||
        clean === "initiatedcheckout" ||
        clean === "checkout"
    );
}

type BeginCheckoutEventRecord = CartEventRecord;

function extractBeginCheckoutEventsFromRecord(
    record: RequestRecord
): BeginCheckoutEventRecord[] {
    return extractMatchingEventsFromRecord(record, isBeginCheckoutEventName);
}

function isPublicIPv4(ip: string): boolean {
    const parts = ip.split(".").map(Number);

    if (parts.length !== 4 || parts.some((part) => part < 0 || part > 255)) {
        return false;
    }

    const [a, b, c] = parts;

    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 192 && b === 0 && c === 0) return false;
    if (a === 192 && b === 0 && c === 2) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a === 198 && b === 51 && c === 100) return false;
    if (a === 203 && b === 0 && c === 113) return false;

    return true;
}

function isPublicIPv6(ip: string): boolean {
    const value = ip.toLowerCase();

    if (!value.startsWith("2") && !value.startsWith("3")) return false;
    if (value.startsWith("2001:db8")) return false;

    return true;
}

const hostnamePublicCache = new Map<string, boolean>();

async function isPublicHostname(hostname: string): Promise<boolean> {
    const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");

    if (
        host === "localhost" ||
        host.endsWith(".localhost") ||
        host.endsWith(".local")
    ) {
        return false;
    }

    const ipVersion = isIP(host);

    if (ipVersion === 4) return isPublicIPv4(host);
    if (ipVersion === 6) return isPublicIPv6(host);

    const cached = hostnamePublicCache.get(host);
    if (cached !== undefined) return cached;

    try {
        const addresses = await lookup(host, { all: true });

        const allowed =
            addresses.length > 0 &&
            addresses.every((entry) =>
                entry.family === 4
                    ? isPublicIPv4(entry.address)
                    : isPublicIPv6(entry.address)
            );
        hostnamePublicCache.set(host, allowed);
        return allowed;
    } catch {
        return false;
    }
}

function getGa4Parameters(record: RequestRecord) {
    const parameters = new URLSearchParams();

    try {
        const requestUrl = new URL(record.url);

        requestUrl.searchParams.forEach((value, key) => {
            parameters.append(key, value);
        });
    } catch {
        // Ignore malformed URLs.
    }

    if (record.postData) {
        try {
            const bodyParameters = new URLSearchParams(record.postData);

            bodyParameters.forEach((value, key) => {
                parameters.append(key, value);
            });
        } catch {
            // Ignore non-form-encoded request bodies.
        }
    }

    return {
        measurementId: parameters.get("tid"),
        eventName: parameters.get("en"),
    };
}

function isMetaPixelUrl(url: string): boolean {
    if (!url) return false;
    return /facebook\.com\/tr(?:\?|\/|$|#)/i.test(url);
}

function resolveDestinationPlatformName(
    destinationId: string | null | undefined,
    requestUrl?: string,
    knownMetaIds: string[] = []
): string {
    const id = (destinationId || "").trim();
    if (requestUrl) {
        if (isMetaPixelUrl(requestUrl)) return "Meta Pixel";
        try {
            const host = new URL(requestUrl).hostname.toLowerCase();
            if (host.includes("tiktok.com")) return "TikTok";
            if (host.includes("pinterest.com")) return "Pinterest";
            if (host.includes("klaviyo.com")) return "Klaviyo";
            if (host.includes("reddit")) return "Reddit";
            if (host.includes("snapchat.com") || host.includes("sc-static.net"))
                return "Snapchat";
            if (host.includes("bing.com")) return "Microsoft Ads";
            if (host.includes("linkedin.com")) return "LinkedIn";
            if (host.includes("twitter.com") || host === "t.co")
                return "X (Twitter)";
        } catch {}
    }
    if (id) {
        if (knownMetaIds.includes(id)) return "Meta Pixel";
        if (/^G-[A-Z0-9]+$/i.test(id)) return "Google Analytics 4";
        if (/^AW-\d+$/i.test(id)) return "Google Ads";
        if (/^GTM-[A-Z0-9]+$/i.test(id)) return "Google Tag Manager";
        if (/^UA-\d+-\d+$/i.test(id)) return "Universal Analytics";
        if (/^DC-\d+$/i.test(id)) return "Floodlight";
        if (/^MC-[A-Z0-9]+$/i.test(id)) return "Google Merchant Center";
        if (/^tiktok$/i.test(id) || /^C[A-Z0-9]{15,}$/i.test(id))
            return "TikTok";
        if (/^pinterest$/i.test(id) || /^261\d{10}$/.test(id))
            return "Pinterest";
        if (/^klaviyo$/i.test(id)) return "Klaviyo";
        if (/^t2_/i.test(id)) return "Reddit";
        if (/^snapchat$/i.test(id)) return "Snapchat";
        if (/^bing$/i.test(id)) return "Microsoft Ads";
        if (/^linkedin$/i.test(id)) return "LinkedIn";
        if (/^twitter$/i.test(id)) return "X (Twitter)";
    }
    return "Custom destination";
}

function detectEventPlatform(
    destinationId: string,
    knownMetaIds: string[]
): string | null {
    const id = (destinationId || "").trim();
    if (!id) return null;
    if (knownMetaIds.includes(id)) return "Meta";
    if (/^G-[A-Z0-9]+$/i.test(id)) return "GA4";
    if (/^UA-\d+-\d+$/i.test(id)) return "Universal Analytics";
    if (/^AW-\d+$/i.test(id)) return "Google Ads";
    if (/^DC-\d+$/i.test(id)) return "Floodlight";
    if (/^MC-[A-Z0-9]+$/i.test(id)) return "Google Merchant Center";
    if (/^GTM-[A-Z0-9]+$/i.test(id)) return "GTM";
    if (/^tiktok$/i.test(id) || /^C[A-Z0-9]{15,}$/i.test(id)) return "TikTok";
    if (/^pinterest$/i.test(id) || /^261\d{10}$/.test(id)) return "Pinterest";
    if (/^klaviyo$/i.test(id)) return "Klaviyo";
    if (/^t2_/i.test(id)) return "Reddit";
    if (/^snapchat$/i.test(id)) return "Snapchat";
    if (/^bing$/i.test(id)) return "Microsoft Ads";
    if (/^linkedin$/i.test(id)) return "LinkedIn";
    if (/^twitter$/i.test(id)) return "X (Twitter)";
    return null;
}

function withInteractionPlatforms<
    T extends {
        dataLayerEventDetected: boolean;
        events: Array<{
            eventName: string;
            destinationId: string;
            method: string;
            responseStatus: number | null;
            responseSuccessful: boolean | null;
        }>;
    },
>(
    interaction: T,
    knownMetaIds: string[],
    hasGtm: boolean
): T & { platforms: string[] } {
    const enrichedEvents = interaction.events.map((ev) => ({
        ...ev,
        platform: detectEventPlatform(ev.destinationId, knownMetaIds),
    }));

    const platforms = unique([
        ...enrichedEvents
            .map((ev) => ev.platform)
            .filter((p): p is string => Boolean(p)),
        ...(interaction.dataLayerEventDetected
            ? [hasGtm ? "GTM" : "DataLayer"]
            : []),
    ]);

    return {
        ...interaction,
        events: enrichedEvents,
        platforms,
    };
}

function parseMultipartField(postData: string, fieldName: string): string | null {
    const escaped = fieldName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(
        `Content-Disposition:\\s*form-data;\\s*name=["']${escaped}["'][^\\r\\n]*\\r?\\n\\r?\\n([\\s\\S]*?)(?=\\r?\\n--|$)`,
        "i"
    );
    const match = postData.match(regex);
    return match && match[1] ? match[1].trim() : null;
}

function extractMetaPixelDetails(record: RequestRecord) {
    const ids: string[] = [];
    let eventName: string | null = null;

    const addIdValue = (rawId: string | null | undefined) => {
        if (!rawId) return;
        rawId.split(",").forEach((part) => {
            const trimmed = part.trim();
            if (trimmed && !ids.includes(trimmed)) ids.push(trimmed);
        });
    };

    try {
        const u = new URL(record.url);
        u.searchParams.getAll("id").forEach(addIdValue);
        eventName = u.searchParams.get("ev");
    } catch {
        const matchId = record.url.match(/[?&]id=([^&#]+)/i);
        if (matchId) addIdValue(decodeURIComponent(matchId[1]));
        const matchEv = record.url.match(/[?&]ev=([^&#]+)/i);
        if (matchEv) eventName = decodeURIComponent(matchEv[1]);
    }

    if ((ids.length === 0 || !eventName) && record.postData) {
        if (/Content-Disposition:\s*form-data/i.test(record.postData)) {
            if (ids.length === 0) {
                addIdValue(parseMultipartField(record.postData, "id"));
            }
            if (!eventName) {
                eventName =
                    parseMultipartField(record.postData, "ev") ||
                    parseMultipartField(record.postData, "event");
            }
        }

        if (ids.length === 0 || !eventName) {
            try {
                const bodyParams = new URLSearchParams(record.postData);
                if (ids.length === 0) {
                    bodyParams.getAll("id").forEach(addIdValue);
                }
                if (!eventName) {
                    eventName = bodyParams.get("ev") || bodyParams.get("event");
                }
            } catch {}
        }

        if (ids.length === 0 || !eventName) {
            try {
                const data = JSON.parse(record.postData);
                if (data && typeof data === "object") {
                    if (data.id && ids.length === 0) {
                        addIdValue(String(data.id));
                    }
                    if (!eventName && (data.ev || data.event)) {
                        eventName = String(data.ev || data.event);
                    }
                }
            } catch {}
        }
    }

    return {
        pixelId: ids.length > 0 ? ids[0] : null,
        pixelIds: ids,
        eventName: eventName ? eventName.trim() : null,
    };
}

export async function POST(request: NextRequest) {
    let browser;

    try {
        const body = await request.json();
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

        browser = await launchHeadlessBrowser();

        const page = await browser.newPage({
            userAgent:
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        });

        const auditStartedAt = Date.now();
        const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
        const hasBudget = (reserveMs = 12000) =>
            !isServerless || Date.now() - auditStartedAt < 48000 - reserveMs;

        const networkRequests: RequestRecord[] = [];
        const requestMap = new Map<PlaywrightRequest, RequestRecord>();
        const consoleErrors: string[] = [];
        const hostnameCache = new Map<string, boolean>();

        // Block requests to local/private addresses and skip heavy non-tracking media/images/fonts.
        await page.route("**/*", async (route) => {
            try {
                const req = route.request();
                const reqUrl = req.url();
                const requestUrl = new URL(reqUrl);

                if (!["http:", "https:"].includes(requestUrl.protocol)) {
                    await route.continue();
                    return;
                }

                const resourceType = req.resourceType();
                const isTrackingUrl =
                    /facebook\.com|google-analytics\.com|googletagmanager\.com|googleadservices\.com|doubleclick\.net|clarity\.ms|\/g\/collect|\/collect/i.test(
                        reqUrl
                    );
                if (
                    !isTrackingUrl &&
                    (resourceType === "media" || resourceType === "font" || resourceType === "image")
                ) {
                    await route.abort();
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

            if (networkRequests.length >= 3000 && !isTracking) return;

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

        page.on("pageerror", (error) => {
            if (consoleErrors.length < 30) {
                consoleErrors.push(error.message);
            }
        });

        await page.goto(parsedUrl.toString(), {
            waitUntil: "domcontentloaded",
            timeout: isServerless ? 20000 : 45000,
        });

        // Allow tracking scripts time to initialize.
        await page.waitForTimeout(isServerless ? 2200 : 5000);

        // Page View verification (first event in Event verification)
        const pageViewResult = {
            tested: true,
            pageLoaded: true,
            eventSent: false,
            eventDetected: false,
            dataLayerEventDetected: false,
            trackingRequestDetected: false,
            verificationStatus: "inconclusive" as
                | "verified"
                | "event_detected_no_request"
                | "page_load_no_event"
                | "inconclusive",
            verificationDetails: "" as string,
            events: [] as Array<{
                eventName: string;
                destinationId: string;
                method: string;
                responseStatus: number | null;
                responseSuccessful: boolean | null;
            }>,
            eventNames: [] as string[],
            eventCounts: {} as Record<string, number>,
            requests: {
                total: 0,
                successfulResponses: 0,
                failedResponses: 0,
                pendingResponses: 0,
            },
            error: null as string | null,
        };

        // View Item verification (runs on initial product page load right after Page View)
        const viewItemResult = {
            tested: true,
            pageLoaded: true,
            eventSent: false,
            eventDetected: false,
            dataLayerEventDetected: false,
            trackingRequestDetected: false,
            verificationStatus: "inconclusive" as
                | "verified"
                | "event_detected_no_request"
                | "page_load_no_event"
                | "inconclusive",
            verificationDetails: "" as string,
            events: [] as Array<{
                eventName: string;
                destinationId: string;
                method: string;
                responseStatus: number | null;
                responseSuccessful: boolean | null;
            }>,
            eventNames: [] as string[],
            eventCounts: {} as Record<string, number>,
            requests: {
                total: 0,
                successfulResponses: 0,
                failedResponses: 0,
                pendingResponses: 0,
            },
            error: null as string | null,
        };

        try {
            const readDataLayerEvents = async (startIndex = 0) => {
                return page.evaluate((offset: number) => {
                    const w = window as Window & { dataLayer?: unknown[] };
                    const layer = Array.isArray(w.dataLayer) ? w.dataLayer : [];
                    const events: string[] = [];

                    for (const item of layer.slice(offset)) {
                        if (
                            (Array.isArray(item) ||
                                (typeof item === "object" &&
                                    item !== null &&
                                    0 in item)) &&
                            (item as Record<number, unknown>)[0] === "event"
                        ) {
                            const ev = (item as Record<number, unknown>)[1];
                            if (typeof ev === "string") events.push(ev);
                        } else if (
                            typeof item === "object" &&
                            item !== null &&
                            "event" in item
                        ) {
                            const ev = (item as { event?: unknown }).event;
                            if (typeof ev === "string") events.push(ev);
                        }
                    }

                    return { totalLength: layer.length, events };
                }, startIndex);
            };

            const evaluateLoadEvent = (
                targetResult: typeof pageViewResult,
                dlEvents: string[],
                reqs: RequestRecord[],
                dlMatcher: (ev: string) => boolean,
                reqExtractor: (rec: RequestRecord) => CartEventRecord[],
                label: string
            ) => {
                const matchedDl = dlEvents.filter(dlMatcher);
                targetResult.dataLayerEventDetected = matchedDl.length > 0;

                const detectedEvents: CartEventRecord[] = [];
                const matchedReqs: RequestRecord[] = [];
                for (const reqRecord of reqs) {
                    const evs = reqExtractor(reqRecord);
                    if (evs.length > 0) {
                        matchedReqs.push(reqRecord);
                        detectedEvents.push(...evs);
                    }
                }

                targetResult.trackingRequestDetected = detectedEvents.length > 0;
                targetResult.eventDetected =
                    targetResult.dataLayerEventDetected ||
                    targetResult.trackingRequestDetected;
                targetResult.eventSent = targetResult.trackingRequestDetected;

                const allMatched = unique([
                    ...matchedDl,
                    ...detectedEvents.map((e) => e.eventName),
                ]);
                targetResult.eventNames = allMatched;

                const counts: Record<string, number> = {};
                for (const name of allMatched) {
                    const reqCount = detectedEvents.filter(
                        (e) => e.eventName === name
                    ).length;
                    const dlCount = matchedDl.filter((e) => e === name).length;
                    counts[name] = Math.max(reqCount, dlCount) || 1;
                }
                targetResult.eventCounts = counts;

                targetResult.events = detectedEvents.map((e) => ({
                    eventName: e.eventName,
                    destinationId: e.destinationId,
                    method: e.method,
                    responseStatus: e.responseStatus,
                    responseSuccessful: e.responseSuccessful,
                }));

                const reqSummary = summarizeRequests(matchedReqs);
                targetResult.requests = reqSummary;

                if (targetResult.trackingRequestDetected) {
                    if (
                        reqSummary.successfulResponses > 0 ||
                        (reqSummary.total > 0 &&
                            reqSummary.failedResponses === 0 &&
                            reqSummary.pendingResponses === 0)
                    ) {
                        targetResult.verificationStatus = "verified";
                        targetResult.verificationDetails = `Page loaded, matching ${label} event (${allMatched.join(", ")}) was detected, and tracking request received a successful HTTP response.`;
                    } else if (
                        reqSummary.failedResponses > 0 &&
                        reqSummary.successfulResponses === 0
                    ) {
                        targetResult.verificationStatus = "inconclusive";
                        targetResult.verificationDetails = `Matching ${label} tracking request was sent, but the destination returned an HTTP failure response.`;
                    } else {
                        targetResult.verificationStatus = "inconclusive";
                        targetResult.verificationDetails = `Matching ${label} tracking request was initiated, but the HTTP response was pending or timed out.`;
                    }
                } else if (targetResult.dataLayerEventDetected) {
                    targetResult.verificationStatus = "event_detected_no_request";
                    targetResult.verificationDetails = `Matching ${label} event (${matchedDl.join(", ")}) was pushed to dataLayer, but no matching network tracking request was sent.`;
                } else {
                    targetResult.verificationStatus = "page_load_no_event";
                    targetResult.verificationDetails = `Page loaded successfully, but neither a matching ${label} dataLayer event nor a matching tracking request was detected.`;
                }
            };

            const initialReqCount = networkRequests.length;
            const initialReqs = networkRequests.slice(0, initialReqCount);
            const initialDl = await readDataLayerEvents(0);

            evaluateLoadEvent(
                pageViewResult,
                initialDl.events,
                initialReqs,
                isPageViewEventName,
                extractPageViewEventsFromRecord,
                "page view"
            );

            // Check if the current page is already a product page; if not (e.g. store homepage),
            // navigate to the first product page so view_item and Add to Cart can be audited properly.
            const productPageCheck = await page.evaluate(async () => {
                const path = window.location.pathname || "/";
                const isProductUrl = /\/products\/[^/?#]+/i.test(path);
                if (isProductUrl) {
                    return {
                        isProductPage: true,
                        firstCollectionHref: null as string | null,
                        firstProductHref: null as string | null,
                    };
                }

                const isCollectionUrl = /\/collections\/[^/?#]+/i.test(path);
                let firstCollectionHref: string | null = null;
                if (!isCollectionUrl) {
                    const colLinks = Array.from(
                        document.querySelectorAll('a[href*="/collections/"]')
                    ) as HTMLAnchorElement[];
                    const colCandidate = colLinks.find((a) => {
                        try {
                            const u = new URL(a.href, window.location.origin);
                            return (
                                u.origin === window.location.origin &&
                                /\/collections\/[^/?#]+/i.test(u.pathname) &&
                                !/\/products\//i.test(u.pathname)
                            );
                        } catch {
                            return false;
                        }
                    });
                    firstCollectionHref = colCandidate ? colCandidate.href : null;
                }

                const links = Array.from(
                    document.querySelectorAll('a[href*="/products/"]')
                ) as HTMLAnchorElement[];
                const candidate = links.find((a) => {
                    try {
                        const u = new URL(a.href, window.location.origin);
                        return (
                            u.origin === window.location.origin &&
                            /\/products\/[^/?#]+/i.test(u.pathname)
                        );
                    } catch {
                        return false;
                    }
                });

                if (candidate) {
                    return {
                        isProductPage: false,
                        firstCollectionHref,
                        firstProductHref: candidate.href,
                    };
                }

                // Fallback: Shopify public /products.json?limit=1 when homepage has no direct /products/ links
                try {
                    const res = await fetch(`${window.location.origin}/products.json?limit=1`);
                    if (res.ok) {
                        const data = await res.json();
                        const handle = data?.products?.[0]?.handle;
                        if (typeof handle === "string" && handle) {
                            return {
                                isProductPage: false,
                                firstCollectionHref,
                                firstProductHref: `${window.location.origin}/products/${handle}`,
                            };
                        }
                    }
                } catch {}

                return {
                    isProductPage: false,
                    firstCollectionHref,
                    firstProductHref: null as string | null,
                };
            });

            const hasGa4Event = (res: typeof viewItemResult) =>
                res.events.some((ev) => /^G-[A-Z0-9]+$/i.test(ev.destinationId));

            const waitAndReevaluateViewItem = async (reqStartIndex: number) => {
                // GA4 gtag.js often batches view_item ~5s after page_view (tfd ~9000ms)
                for (let attempt = 0; attempt < 5; attempt++) {
                    if (viewItemResult.eventDetected && hasGa4Event(viewItemResult)) {
                        break;
                    }
                    await page.waitForTimeout(1000).catch(() => {});
                    const latestReqs = networkRequests.slice(reqStartIndex);
                    const latestDl = await readDataLayerEvents(0);
                    evaluateLoadEvent(
                        viewItemResult,
                        latestDl.events,
                        latestReqs,
                        isViewItemEventName,
                        extractViewItemEventsFromRecord,
                        "view item"
                    );
                }
            };

            if (!productPageCheck.isProductPage && productPageCheck.firstCollectionHref && hasBudget(22000)) {
                await page
                    .goto(productPageCheck.firstCollectionHref, {
                        waitUntil: "domcontentloaded",
                        timeout: isServerless ? 12000 : 25000,
                    })
                    .catch(() => {});
                await page.waitForLoadState("load", { timeout: isServerless ? 4000 : 8000 }).catch(() => {});
                await page.waitForTimeout(isServerless ? 1200 : 3000).catch(() => {});
            }

            if (!productPageCheck.isProductPage && productPageCheck.firstProductHref && hasBudget(14000)) {
                const preProductReqIndex = networkRequests.length;
                await page
                    .goto(productPageCheck.firstProductHref, {
                        waitUntil: "domcontentloaded",
                        timeout: isServerless ? 15000 : 30000,
                    })
                    .catch(() => {});
                await page.waitForLoadState("load", { timeout: isServerless ? 5000 : 10000 }).catch(() => {});
                await page.waitForTimeout(isServerless ? 2000 : 5000).catch(() => {});

                const productReqs = networkRequests.slice(preProductReqIndex);
                const productDl = await readDataLayerEvents(0);
                evaluateLoadEvent(
                    viewItemResult,
                    productDl.events,
                    productReqs,
                    isViewItemEventName,
                    extractViewItemEventsFromRecord,
                    "view item"
                );

                await waitAndReevaluateViewItem(preProductReqIndex);
            } else {
                evaluateLoadEvent(
                    viewItemResult,
                    initialDl.events,
                    initialReqs,
                    isViewItemEventName,
                    extractViewItemEventsFromRecord,
                    "view item"
                );

                await waitAndReevaluateViewItem(0);
            }
        } catch (pvErr) {
            const msg =
                pvErr instanceof Error ? pvErr.message : String(pvErr);
            pageViewResult.error = `Page view verification encountered an error: ${msg}`;
            pageViewResult.verificationStatus = "inconclusive";
            pageViewResult.verificationDetails = pageViewResult.error;
            viewItemResult.error = `View item verification encountered an error: ${msg}`;
            viewItemResult.verificationStatus = "inconclusive";
            viewItemResult.verificationDetails = viewItemResult.error;
        }

        // Add to Cart interaction testing
        const addToCartResult = {
            tested: false,
            clicked: false,
            buttonFound: false,
            eventSent: false,
            eventDetected: false,
            dataLayerEventDetected: false,
            trackingRequestDetected: false,
            verificationStatus: "inconclusive" as
                | "verified"
                | "clicked_no_event"
                | "event_detected_no_request"
                | "button_not_found"
                | "click_failed"
                | "inconclusive",
            verificationDetails: "" as string,
            events: [] as Array<{
                eventName: string;
                destinationId: string;
                method: string;
                responseStatus: number | null;
                responseSuccessful: boolean | null;
            }>,
            eventNames: [] as string[],
            eventCounts: {} as Record<string, number>,
            requests: {
                total: 0,
                successfulResponses: 0,
                failedResponses: 0,
                pendingResponses: 0,
            },
            error: null as string | null,
            variantSelection: {
                attempted: false,
                selected: false,
                selectionType: null as string | null,
                selectedOption: null as string | null,
                error: null as string | null,
                optionGroups: [] as Array<{
                    name: string;
                    selectedOption: string | null;
                    availableOptions: string[];
                    selectionStatus:
                    | "selected"
                    | "unselected"
                    | "no_available_options"
                    | "skipped";
                }>,
                completedGroups: 0,
                totalGroups: 0,
            },
        };

        const beginCheckoutResult = {
            tested: false,
            buttonFound: false,
            clicked: false,
            dataLayerEventDetected: false,
            trackingRequestDetected: false,
            eventDetected: false,
            navigationStarted: false,
            checkoutUrl: null as string | null,
            eventNames: [] as string[],
            eventCounts: {} as Record<string, number>,
            events: [] as Array<{
                eventName: string;
                destinationId: string;
                method: string;
                responseStatus: number | null;
                responseSuccessful: boolean | null;
            }>,
            requests: {
                total: 0,
                successfulResponses: 0,
                failedResponses: 0,
                pendingResponses: 0,
            },
            verificationStatus: "not_tested" as
                | "not_tested"
                | "checkout_button_not_found"
                | "checkout_button_disabled"
                | "click_failed"
                | "clicked_no_event"
                | "event_detected_no_request"
                | "request_responded"
                | "request_failed"
                | "request_pending"
                | "inconclusive",
            verificationDetails: "Checkout interaction has not been tested.",
            error: null as string | null,
        };

        try {
            // Step 1: Inspect if variant selection is required and perform unambiguous selection if needed
            const variantInspection = await page.evaluate(() => {
                const getCleanText = (
                    el: Element | null | undefined
                ): string => {
                    if (!el) return "";
                    try {
                        const clone = el.cloneNode(true) as Element;
                        clone
                            .querySelectorAll(
                                '.visually-hidden, .hidden, [style*="display: none"], [style*="visibility: hidden"], .sold-out-message'
                            )
                            .forEach((e) => e.remove());
                        return (clone.textContent || "").trim();
                    } catch {
                        return (el.textContent || "").trim();
                    }
                };

                const isVisible = (elem: Element) => {
                    const style = window.getComputedStyle(elem);
                    if (
                        style.display === "none" ||
                        style.visibility === "hidden" ||
                        style.opacity === "0"
                    ) {
                        return false;
                    }
                    const rect = elem.getBoundingClientRect();
                    return rect.width > 0 && rect.height > 0;
                };

                const isElementDisabled = (elem: Element) => {
                    if (
                        (
                            elem as
                            | HTMLButtonElement
                            | HTMLInputElement
                            | HTMLSelectElement
                        ).disabled
                    ) {
                        return true;
                    }
                    if (elem.getAttribute("aria-disabled") === "true") {
                        return true;
                    }
                    if (
                        elem.classList.contains("disabled") ||
                        elem.classList.contains("sold-out") ||
                        elem.classList.contains("soldout") ||
                        elem.classList.contains("unavailable") ||
                        elem.classList.contains("is-disabled")
                    ) {
                        return true;
                    }
                    const text = getCleanText(elem).toLowerCase();
                    if (/sold\s*out|out\s*of\s*stock|unavailable/.test(text)) {
                        return true;
                    }
                    return false;
                };

                const isBuyNowOrCheckout = (elem: Element) => {
                    if (
                        elem.classList.contains(
                            "shopify-payment-button__button"
                        ) ||
                        Boolean(elem.closest(".shopify-payment-button"))
                    ) {
                        return true;
                    }
                    const text = getCleanText(elem).toLowerCase();
                    if (/buy\s+(it\s+)?now|buy\s+with/i.test(text)) {
                        return true;
                    }
                    if (elem.getAttribute("name") === "checkout") {
                        return true;
                    }
                    return false;
                };

                const isQuantityControl = (elem: Element) => {
                    if (
                        elem.closest(
                            ".quantity, .quantity__input, [data-quantity]"
                        )
                    ) {
                        return true;
                    }
                    const name = (
                        elem.getAttribute("name") || ""
                    ).toLowerCase();
                    if (
                        name === "plus" ||
                        name === "minus" ||
                        name === "quantity"
                    ) {
                        return true;
                    }
                    return false;
                };

                const isInsideProductArea = (el: Element) => {
                    if (
                        el.closest(
                            ".cart-drawer, #CartDrawer, #cart-notification, .mini-cart, header, footer, .related-products, .product-recommendations"
                        )
                    ) {
                        return false;
                    }
                    return true;
                };

                // Check if primary Add to Cart button is already visible and enabled
                const checkAddToCartReady = () => {
                    const prioritySelectors = [
                        'form[action*="/cart/add"] button[name="add"]',
                        'form[action*="/cart/add"] [type="submit"][name="add"]',
                        'form[action*="/cart/add"] button.product-form__submit',
                        'form[action*="/cart/add"] [data-add-to-cart]',
                        'form[action*="/cart/add"] button[type="submit"]',
                        'button[name="add"]',
                        '[data-add-to-cart]',
                        'button#AddToCart',
                        'button#add-to-cart',
                        'button.product-form__submit',
                        'button.add-to-cart',
                        'button.btn--add-to-cart',
                    ];

                    const checkElement = (el: Element) => {
                        if (
                            isInsideProductArea(el) &&
                            !isBuyNowOrCheckout(el) &&
                            isVisible(el) &&
                            !isElementDisabled(el)
                        ) {
                            const text = getCleanText(el).toLowerCase();
                            if (
                                !/select\s+(a\s+)?(size|option)|choose\s+(a\s+)?(size|option)/i.test(
                                    text
                                )
                            ) {
                                return true;
                            }
                        }
                        return false;
                    };

                    for (const sel of prioritySelectors) {
                        for (const el of Array.from(
                            document.querySelectorAll(sel)
                        )) {
                            if (checkElement(el)) return true;
                        }
                    }

                    // Check general Add to Cart buttons
                    for (const b of Array.from(
                        document.querySelectorAll('button, [role="button"]')
                    )) {
                        const text = getCleanText(b).toLowerCase();
                        if (/\badd\s+to\s+(cart|bag)\b/i.test(text)) {
                            if (checkElement(b)) return true;
                        }
                    }

                    return false;
                };

                const isReady = checkAddToCartReady();

                const productContainer =
                    document.querySelector(
                        'form[action*="/cart/add"], form.product-form, #AddToCartForm, .product-single, .product, main'
                    ) || document.body;

                type OptionGroup = {
                    type: "dropdown" | "radio" | "swatch" | "button";
                    name: string;
                    container: Element;
                    hasSelection: boolean;
                    selectedOptionText: string | null;
                    availableOptions: Array<{
                        element: Element;
                        label: string;
                        value?: string;
                    }>;
                };

                const discoveredGroups: OptionGroup[] = [];

                // 1. Dropdowns
                const selectElements = Array.from(
                    productContainer.querySelectorAll(
                        'select[name*="options" i], select[name="id"], select.single-option-selector, select.select__select, variant-selects select, .selector-wrapper select'
                    )
                ).filter(
                    (el) =>
                        isVisible(el) &&
                        isInsideProductArea(el) &&
                        !isQuantityControl(el)
                );

                for (const select of selectElements as HTMLSelectElement[]) {
                    const availableOptions: OptionGroup["availableOptions"] =
                        [];
                    let hasSelection = false;
                    let selectedOptionText: string | null = null;

                    const currentSelected = select.selectedOptions[0];
                    if (
                        currentSelected &&
                        currentSelected.value !== "" &&
                        !currentSelected.disabled &&
                        !/sold\s*out|out\s*of\s*stock|unavailable/i.test(
                            getCleanText(currentSelected)
                        ) &&
                        !/^select\b|^choose\b/i.test(
                            getCleanText(currentSelected)
                        )
                    ) {
                        hasSelection = true;
                        selectedOptionText =
                            getCleanText(currentSelected) || null;
                    }

                    for (const opt of Array.from(select.options)) {
                        const val = opt.value;
                        const text = getCleanText(opt);
                        if (
                            val !== "" &&
                            !opt.disabled &&
                            !/sold\s*out|out\s*of\s*stock|unavailable/i.test(
                                text
                            ) &&
                            !/^select\b|^choose\b/i.test(text)
                        ) {
                            availableOptions.push({
                                element: select,
                                label: text,
                                value: val,
                            });
                        }
                    }

                    discoveredGroups.push({
                        type: "dropdown",
                        name: select.name || select.id || "dropdown",
                        container: select,
                        hasSelection,
                        selectedOptionText,
                        availableOptions,
                    });
                }

                // 2. Radio inputs
                const radioElements = Array.from(
                    productContainer.querySelectorAll(
                        'input[type="radio"][name*="option" i], input[type="radio"][name*="Size" i], input[type="radio"][name*="Color" i], input[type="radio"][name*="Colour" i], variant-radios input[type="radio"], fieldset.product-form__input input[type="radio"], .variant-wrapper input[type="radio"]'
                    )
                ).filter(
                    (el) => isInsideProductArea(el) && !isQuantityControl(el)
                ) as HTMLInputElement[];

                const radioGroupsByName = new Map<string, HTMLInputElement[]>();
                for (const radio of radioElements) {
                    const name = radio.name || "default_radio";
                    const list = radioGroupsByName.get(name) || [];
                    list.push(radio);
                    radioGroupsByName.set(name, list);
                }

                for (const [name, radios] of radioGroupsByName.entries()) {
                    const availableOptions: OptionGroup["availableOptions"] =
                        [];
                    let hasSelection = false;
                    let selectedOptionText: string | null = null;

                    for (const radio of radios) {
                        const id = radio.id;
                        const labelEl = id
                            ? document.querySelector(`label[for="${id}"]`)
                            : radio.closest("label");
                        const labelClean = getCleanText(labelEl);
                        const labelText = (
                            labelClean ||
                            radio.value ||
                            ""
                        ).trim();

                        const isSoldOut =
                            isElementDisabled(radio) ||
                            (labelEl && isElementDisabled(labelEl)) ||
                            /sold\s*out|out\s*of\s*stock|unavailable/i.test(
                                labelText
                            );

                        if (radio.checked && !isSoldOut) {
                            hasSelection = true;
                            selectedOptionText = labelText;
                        }

                        if (!isSoldOut) {
                            availableOptions.push({
                                element: labelEl || radio,
                                label: labelText,
                                value: radio.value,
                            });
                        }
                    }

                    discoveredGroups.push({
                        type: "radio",
                        name,
                        container:
                            radios[0].closest(
                                "fieldset, .product-form__input, .variant-wrapper"
                            ) || radios[0],
                        hasSelection,
                        selectedOptionText,
                        availableOptions,
                    });
                }

                // 3. Swatches (if not already handled by radios)
                const swatchContainers = Array.from(
                    productContainer.querySelectorAll(
                        ".swatch[data-option-index], .product-form__swatch, [data-swatch-option], [data-option-swatch], [data-testid*='swatch']"
                    )
                ).filter(
                    (el) =>
                        isVisible(el) &&
                        isInsideProductArea(el) &&
                        !isQuantityControl(el)
                );

                for (const container of swatchContainers) {
                    if (container.querySelector('input[type="radio"]')) continue;

                    const swatchElements = Array.from(
                        container.querySelectorAll(
                            ".swatch-element, [data-swatch], [data-value], button"
                        )
                    ).filter(isVisible);

                    const availableOptions: OptionGroup["availableOptions"] =
                        [];
                    let hasSelection = false;
                    let selectedOptionText: string | null = null;

                    for (const el of swatchElements) {
                        const clean = getCleanText(el);
                        const text = (
                            el.getAttribute("data-value") ||
                            clean ||
                            ""
                        ).trim();
                        const isSoldOut =
                            isElementDisabled(el) ||
                            /sold\s*out|out\s*of\s*stock|unavailable/i.test(
                                text
                            );

                        if (
                            el.classList.contains("selected") ||
                            el.classList.contains("active") ||
                            el.getAttribute("aria-selected") === "true"
                        ) {
                            if (!isSoldOut) {
                                hasSelection = true;
                                selectedOptionText = text;
                            }
                        }

                        if (!isSoldOut) {
                            availableOptions.push({
                                element: el,
                                label: text,
                                value: el.getAttribute("data-value") || text,
                            });
                        }
                    }

                    discoveredGroups.push({
                        type: "swatch",
                        name:
                            container.getAttribute("data-option-name") ||
                            "swatch",
                        container,
                        hasSelection,
                        selectedOptionText,
                        availableOptions,
                    });
                }

                // 4. Variant Buttons / Pills
                const buttonGroupContainers = Array.from(
                    productContainer.querySelectorAll(
                        'fieldset.product-form__input, .variant-picker__option, .product-form__input--pill, [data-type="size"], .size-options, [data-testid*="size"]'
                    )
                ).filter(
                    (el) =>
                        isVisible(el) &&
                        isInsideProductArea(el) &&
                        !isQuantityControl(el)
                );

                for (const container of buttonGroupContainers) {
                    if (
                        container.querySelector('input[type="radio"], select')
                    ) {
                        continue;
                    }

                    const buttons = Array.from(
                        container.querySelectorAll(
                            'button[type="button"], button[data-option-value], button[data-size], .btn-size, .size-btn, [data-variant-id], [role="radio"]'
                        )
                    ).filter(
                        (b) =>
                            isVisible(b) &&
                            !isBuyNowOrCheckout(b) &&
                            !isQuantityControl(b) &&
                            (b.getAttribute("name") || "").toLowerCase() !==
                            "add" &&
                            !/\badd\s+to\s+(cart|bag)\b/i.test(
                                getCleanText(b)
                            )
                    );

                    if (buttons.length === 0) continue;

                    const availableOptions: OptionGroup["availableOptions"] =
                        [];
                    let hasSelection = false;
                    let selectedOptionText: string | null = null;

                    for (const btn of buttons) {
                        const clean = getCleanText(btn);
                        const text = (
                            btn.getAttribute("data-value") ||
                            btn.getAttribute("aria-label")?.replace(/^select size\s*/i, "") ||
                            clean ||
                            ""
                        ).trim();
                        const isSoldOut =
                            isElementDisabled(btn) ||
                            /sold\s*out|out\s*of\s*stock|unavailable/i.test(
                                text
                            );

                        if (
                            btn.classList.contains("selected") ||
                            btn.classList.contains("active") ||
                            btn.getAttribute("aria-selected") === "true" ||
                            btn.getAttribute("aria-checked") === "true"
                        ) {
                            if (!isSoldOut) {
                                hasSelection = true;
                                selectedOptionText = text;
                            }
                        }

                        if (!isSoldOut) {
                            availableOptions.push({
                                element: btn,
                                label: text,
                                value: btn.getAttribute("data-value") || text,
                            });
                        }
                    }

                    discoveredGroups.push({
                        type: "button",
                        name:
                            container.getAttribute("data-option-name") ||
                            container
                                .querySelector("legend, label")
                                ?.textContent?.trim() ||
                            "buttons",
                        container,
                        hasSelection,
                        selectedOptionText,
                        availableOptions,
                    });
                }

                // Standalone size/variant buttons (e.g. Allbirds button.btn-size or button[aria-label*="Select size"])
                if (discoveredGroups.length === 0) {
                    const standaloneButtons = Array.from(
                        productContainer.querySelectorAll(
                            "button[data-size], .btn-size, .size-btn, .size-button, button[aria-label*='Select size' i], button[data-option-value]"
                        )
                    ).filter(
                        (b) =>
                            isVisible(b) &&
                            !isBuyNowOrCheckout(b) &&
                            !isQuantityControl(b) &&
                            (b.getAttribute("name") || "").toLowerCase() !==
                            "add" &&
                            !/\badd\s+to\s+(cart|bag)\b/i.test(getCleanText(b))
                    );

                    if (standaloneButtons.length > 0) {
                        const availableOptions: OptionGroup["availableOptions"] =
                            [];
                        let hasSelection = false;
                        let selectedOptionText: string | null = null;

                        for (const btn of standaloneButtons) {
                            const clean = getCleanText(btn);
                            const text = (
                                btn.getAttribute("data-value") ||
                                btn.getAttribute("aria-label")?.replace(/^select size\s*/i, "") ||
                                clean ||
                                ""
                            ).trim();
                            const isSoldOut =
                                isElementDisabled(btn) ||
                                /sold\s*out|out\s*of\s*stock|unavailable/i.test(
                                    text
                                );

                            if (
                                btn.classList.contains("selected") ||
                                btn.classList.contains("active") ||
                                btn.getAttribute("aria-selected") === "true"
                            ) {
                                if (!isSoldOut) {
                                    hasSelection = true;
                                    selectedOptionText = text;
                                }
                            }

                            if (!isSoldOut) {
                                availableOptions.push({
                                    element: btn,
                                    label: text,
                                    value:
                                        btn.getAttribute("data-value") || text,
                                });
                            }
                        }

                        discoveredGroups.push({
                            type: "button",
                            name: "size_buttons",
                            container:
                                standaloneButtons[0].parentElement ||
                                standaloneButtons[0],
                            hasSelection,
                            selectedOptionText,
                            availableOptions,
                        });
                    }
                }

                const getGroupSummary = () => {
                    return {
                        optionGroups: discoveredGroups.map((g) => ({
                            name: g.name,
                            selectedOption: g.selectedOptionText,
                            availableOptions: g.availableOptions.map((o) => o.label),
                            selectionStatus: (g.hasSelection
                                ? "selected"
                                : g.availableOptions.length === 0
                                    ? "no_available_options"
                                    : "unselected") as
                                | "selected"
                                | "unselected"
                                | "no_available_options"
                                | "skipped",
                        })),
                        completedGroups: discoveredGroups.filter((g) => g.hasSelection).length,
                        totalGroups: discoveredGroups.length,
                    };
                };

                // If Add to Cart button is ALREADY visible and enabled and options are satisfied:
                if (
                    isReady &&
                    (discoveredGroups.length === 0 ||
                        discoveredGroups.every((g) => g.hasSelection))
                ) {
                    return {
                        requiresSelection: false,
                        attempted: false,
                        selected: false,
                        selectionType: null as string | null,
                        selectedOption: null as string | null,
                        error: null as string | null,
                        ...getGroupSummary(),
                    };
                }

                // If no variant controls exist, no selection possible:
                if (discoveredGroups.length === 0) {
                    return {
                        requiresSelection: false,
                        attempted: false,
                        selected: false,
                        selectionType: null as string | null,
                        selectedOption: null as string | null,
                        error: null as string | null,
                        ...getGroupSummary(),
                    };
                }

                // Find groups that need selection:
                const groupsNeedingSelection = discoveredGroups.filter(
                    (g) => !g.hasSelection
                );

                let targetGroup: OptionGroup | undefined;

                if (groupsNeedingSelection.length === 0) {
                    // Default was sold out; look for a group with available options
                    const groupsWithAlternates = discoveredGroups.filter(
                        (g) => g.availableOptions.length > 0
                    );
                    if (groupsWithAlternates.length === 1) {
                        targetGroup = groupsWithAlternates[0];
                    } else if (groupsWithAlternates.length > 1) {
                        return {
                            requiresSelection: true,
                            attempted: true,
                            selected: false,
                            selectionType: null as string | null,
                            selectedOption: null as string | null,
                            error: "Variant selection is ambiguous: multiple option groups have alternate variants.",
                            ...getGroupSummary(),
                        };
                    } else {
                        return {
                            requiresSelection: true,
                            attempted: true,
                            selected: false,
                            selectionType: null as string | null,
                            selectedOption: null as string | null,
                            error: "All product variants are sold out or unavailable.",
                            ...getGroupSummary(),
                        };
                    }
                } else if (groupsNeedingSelection.length === 1) {
                    targetGroup = groupsNeedingSelection[0];
                } else {
                    return {
                        requiresSelection: true,
                        attempted: true,
                        selected: false,
                        selectionType: null as string | null,
                        selectedOption: null as string | null,
                        error: "Variant selection is ambiguous: multiple unselected option groups require selection.",
                        ...getGroupSummary(),
                    };
                }

                if (!targetGroup || targetGroup.availableOptions.length === 0) {
                    return {
                        requiresSelection: true,
                        attempted: true,
                        selected: false,
                        selectionType: targetGroup?.type || null,
                        selectedOption: null as string | null,
                        error: "No available or in-stock variants found in option group.",
                        ...getGroupSummary(),
                    };
                }

                const firstAvailable = targetGroup.availableOptions[0];

                if (targetGroup.type === "dropdown") {
                    const selectEl =
                        firstAvailable.element as HTMLSelectElement;
                    if (firstAvailable.value !== undefined) {
                        selectEl.value = firstAvailable.value;
                        selectEl.dispatchEvent(
                            new Event("input", { bubbles: true })
                        );
                        selectEl.dispatchEvent(
                            new Event("change", { bubbles: true })
                        );
                    }
                    const summary = getGroupSummary();
                    return {
                        requiresSelection: true,
                        attempted: true,
                        selected: true,
                        selectionType: "dropdown",
                        selectedOption: firstAvailable.label,
                        error: null as string | null,
                        ...summary,
                    };
                } else {
                    firstAvailable.element.setAttribute(
                        "data-audit-target",
                        "variant-option"
                    );
                    try {
                        (firstAvailable.element as HTMLElement).click();
                    } catch { }
                    const summary = getGroupSummary();
                    return {
                        requiresSelection: true,
                        attempted: true,
                        selected: true,
                        selectionType: targetGroup.type,
                        selectedOption: firstAvailable.label,
                        targetSelector: '[data-audit-target="variant-option"]',
                        error: null as string | null,
                        ...summary,
                    };
                }
            });

            // Update variantSelection in result
            addToCartResult.variantSelection.attempted =
                variantInspection.attempted;
            addToCartResult.variantSelection.selected =
                variantInspection.selected;
            addToCartResult.variantSelection.selectionType =
                variantInspection.selectionType;
            addToCartResult.variantSelection.selectedOption =
                variantInspection.selectedOption;
            addToCartResult.variantSelection.error = variantInspection.error;
            if (variantInspection.optionGroups) {
                addToCartResult.variantSelection.optionGroups = variantInspection.optionGroups;
                addToCartResult.variantSelection.completedGroups = variantInspection.completedGroups || 0;
                addToCartResult.variantSelection.totalGroups = variantInspection.totalGroups || 0;
            }

            if (variantInspection.attempted && !variantInspection.selected) {
                // Variant selection was attempted but failed or was ambiguous
                addToCartResult.buttonFound = true;
                addToCartResult.tested = false;
                addToCartResult.clicked = false;
                addToCartResult.verificationStatus = "inconclusive";
                addToCartResult.verificationDetails =
                    variantInspection.error || "Variant selection was attempted but unsuccessful; Add to Cart click skipped.";
                addToCartResult.error =
                    variantInspection.error || "Variant selection was unsuccessful.";
            } else {
                // If variant selection was successful and targeted a clickable element, click it in Playwright
                const targetSelector =
                    "targetSelector" in variantInspection &&
                        typeof variantInspection.targetSelector === "string"
                        ? variantInspection.targetSelector
                        : null;

                if (
                    variantInspection.attempted &&
                    variantInspection.selected &&
                    targetSelector
                ) {
                    const variantLocator = page.locator(targetSelector).first();
                    await variantLocator
                        .scrollIntoViewIfNeeded({ timeout: 2000 })
                        .catch(() => { });
                    await page.waitForTimeout(200).catch(() => { });
                    try {
                        await variantLocator.click({ timeout: 3000 });
                    } catch {
                        try {
                            await variantLocator.click({
                                force: true,
                                timeout: 2000,
                            });
                        } catch {
                            await variantLocator.dispatchEvent("click");
                        }
                    }
                    // Wait for product page / theme state to update after variant selection
                    await page.waitForTimeout(isServerless ? 800 : 2000).catch(() => { });
                }

                // Step 2: Now inspect the Add to Cart button state
                const buttonInspection = await page.evaluate(() => {
                    const isVisible = (elem: Element) => {
                        const style = window.getComputedStyle(elem);
                        if (
                            style.display === "none" ||
                            style.visibility === "hidden" ||
                            style.opacity === "0"
                        ) {
                            return false;
                        }
                        const rect = elem.getBoundingClientRect();
                        return rect.width > 0 && rect.height > 0;
                    };

                    const isDisabled = (elem: Element) => {
                        if ((elem as HTMLButtonElement).disabled) return true;
                        if (
                            elem.getAttribute("aria-disabled") === "true"
                        ) {
                            return true;
                        }
                        if (elem.classList.contains("disabled")) return true;
                        const text = (elem.textContent || "")
                            .trim()
                            .toLowerCase();
                        if (
                            /sold\s*out|out\s*of\s*stock|unavailable/.test(
                                text
                            )
                        ) {
                            return true;
                        }
                        return false;
                    };

                    const isBuyNowOrCheckout = (elem: Element) => {
                        if (
                            elem.classList.contains(
                                "shopify-payment-button__button"
                            ) ||
                            Boolean(elem.closest(".shopify-payment-button"))
                        ) {
                            return true;
                        }
                        const text = (elem.textContent || "")
                            .trim()
                            .toLowerCase();
                        if (/buy\s+(it\s+)?now|buy\s+with/i.test(text)) {
                            return true;
                        }
                        if (elem.getAttribute("name") === "checkout") {
                            return true;
                        }
                        return false;
                    };

                    const prioritySelectors = [
                        'form[action*="/cart/add"] button[name="add"]',
                        'form[action*="/cart/add"] [type="submit"][name="add"]',
                        'form[action*="/cart/add"] button.product-form__submit',
                        'form[action*="/cart/add"] [data-add-to-cart]',
                        'form[action*="/cart/add"] button[type="submit"]',
                        'button[name="add"]',
                        '[data-add-to-cart]',
                        'button#AddToCart',
                        'button#add-to-cart',
                        'button.product-form__submit',
                        'button.add-to-cart',
                        'button.btn--add-to-cart',
                    ];

                    const candidates: Element[] = [];

                    for (const sel of prioritySelectors) {
                        const elements = Array.from(
                            document.querySelectorAll(sel)
                        );
                        for (const el of elements) {
                            if (
                                !candidates.includes(el) &&
                                !isBuyNowOrCheckout(el)
                            ) {
                                candidates.push(el);
                            }
                        }
                    }

                    const allButtons = Array.from(
                        document.querySelectorAll(
                            'button, input[type="submit"], [role="button"]'
                        )
                    );
                    for (const btn of allButtons) {
                        if (
                            candidates.includes(btn) ||
                            isBuyNowOrCheckout(btn)
                        ) {
                            continue;
                        }
                        const text = (
                            btn.textContent ||
                            (btn as HTMLInputElement).value ||
                            ""
                        )
                            .trim()
                            .toLowerCase();
                        if (/\badd\s+to\s+(cart|bag)\b/i.test(text)) {
                            candidates.push(btn);
                        }
                    }

                    const visibleCandidates = candidates.filter(isVisible);

                    if (visibleCandidates.length === 0) {
                        if (candidates.length > 0) {
                            const first = candidates[0];
                            return {
                                found: true,
                                disabled: true,
                                reason: isDisabled(first)
                                    ? "Add to cart button is disabled (e.g. out of stock or requires variant selection)."
                                    : "Add to cart button is not visible on page.",
                            };
                        }
                        return {
                            found: false,
                            disabled: false,
                            reason: "Add to cart button not found on page.",
                        };
                    }

                    const enabledIndex = visibleCandidates.findIndex(
                        (c) => !isDisabled(c)
                    );

                    if (enabledIndex !== -1) {
                        const target = visibleCandidates[enabledIndex];
                        target.setAttribute(
                            "data-audit-target",
                            "add-to-cart"
                        );
                        return {
                            found: true,
                            disabled: false,
                        };
                    }

                    return {
                        found: true,
                        disabled: true,
                        reason: "Add to cart button is disabled (e.g. out of stock or requires variant selection).",
                    };
                });

                if (!buttonInspection.found) {
                    addToCartResult.buttonFound = false;
                    addToCartResult.verificationStatus = "button_not_found";
                    addToCartResult.verificationDetails =
                        buttonInspection.reason || "Add to cart button not found on page.";
                    addToCartResult.error = addToCartResult.verificationDetails;
                } else if (buttonInspection.disabled) {
                    addToCartResult.buttonFound = true;
                    addToCartResult.verificationStatus = "inconclusive";
                    addToCartResult.verificationDetails =
                        addToCartResult.variantSelection.attempted &&
                            addToCartResult.variantSelection.selected
                            ? "Add to cart button remained disabled after variant selection."
                            : buttonInspection.reason || "Add to cart button is disabled.";
                    addToCartResult.error = addToCartResult.verificationDetails;
                } else {
                    addToCartResult.buttonFound = true;

                    const buttonLocator = page
                        .locator('[data-audit-target="add-to-cart"]')
                        .first();
                    await buttonLocator
                        .scrollIntoViewIfNeeded({ timeout: 3000 })
                        .catch(() => { });
                    await page.waitForTimeout(300).catch(() => { });

                    // 1. Capture reliable pre-click baseline
                    const preClickRequestIndex = networkRequests.length;
                    const preClickDataLayer = await page.evaluate(() => {
                        const w = window as Window & { dataLayer?: unknown[] };
                        const layer = Array.isArray(w.dataLayer) ? w.dataLayer : [];
                        return {
                            length: layer.length,
                            events: layer
                                .map((item) => {
                                    if (Array.isArray(item) && item[0] === "event") {
                                        return typeof item[1] === "string" ? item[1] : null;
                                    }
                                    if (
                                        typeof item === "object" &&
                                        item !== null &&
                                        "event" in item
                                    ) {
                                        const ev = (item as { event?: unknown }).event;
                                        return typeof ev === "string" ? ev : null;
                                    }
                                    return null;
                                })
                                .filter((e): e is string => e !== null),
                        };
                    });

                    // 2. Perform single Add to Cart click
                    try {
                        await buttonLocator.click({ timeout: 5000 });
                        addToCartResult.clicked = true;
                    } catch (clickErr) {
                        try {
                            await buttonLocator.click({
                                force: true,
                                timeout: 2000,
                            });
                            addToCartResult.clicked = true;
                        } catch {
                            try {
                                await buttonLocator.dispatchEvent("click");
                                addToCartResult.clicked = true;
                            } catch {
                                addToCartResult.clicked = false;
                                addToCartResult.error = `Failed to click Add to Cart button: ${clickErr instanceof Error
                                    ? clickErr.message
                                    : String(clickErr)
                                    }`;
                            }
                        }
                    }

                    if (addToCartResult.clicked) {
                        addToCartResult.tested = true;

                        // Wait for cart interaction, AJAX response, and tracking requests to complete
                        await page.waitForTimeout(isServerless ? 2200 : 5000).catch(() => { });

                        // 3. Capture post-click dataLayer activity
                        const postClickDataLayer = await page.evaluate((baselineLength: number) => {
                            const w = window as Window & { dataLayer?: unknown[] };
                            const layer = Array.isArray(w.dataLayer) ? w.dataLayer : [];
                            const newItems = layer.slice(baselineLength);
                            const newEvents: string[] = [];

                            for (const item of newItems) {
                                if (
                                    (Array.isArray(item) ||
                                        (typeof item === "object" &&
                                            item !== null &&
                                            0 in item)) &&
                                    (item as Record<number, unknown>)[0] === "event"
                                ) {
                                    const ev = (item as Record<number, unknown>)[1];
                                    if (typeof ev === "string") newEvents.push(ev);
                                } else if (
                                    typeof item === "object" &&
                                    item !== null &&
                                    "event" in item
                                ) {
                                    const ev = (item as { event?: unknown }).event;
                                    if (typeof ev === "string") newEvents.push(ev);
                                }
                            }

                            return {
                                totalCount: layer.length,
                                newCount: newItems.length,
                                newEvents,
                            };
                        }, preClickDataLayer.length);

                        // Identify matching cart events in dataLayer (exclude page_view, view_item, etc.)
                        const matchedDataLayerEvents = postClickDataLayer.newEvents.filter((ev) =>
                            isCartEventName(ev)
                        );
                        addToCartResult.dataLayerEventDetected = matchedDataLayerEvents.length > 0;

                        // 4. Capture post-click network activity
                        const postClickRequests = networkRequests.slice(preClickRequestIndex);

                        const detectedCartEvents: CartEventRecord[] = [];
                        const matchedRequestRecords: RequestRecord[] = [];

                        for (const reqRecord of postClickRequests) {
                            const events = extractCartEventsFromRecord(reqRecord);
                            if (events.length > 0) {
                                matchedRequestRecords.push(reqRecord);
                                for (const ev of events) {
                                    detectedCartEvents.push(ev);
                                }
                            }
                        }

                        addToCartResult.trackingRequestDetected = detectedCartEvents.length > 0;
                        addToCartResult.eventDetected =
                            addToCartResult.dataLayerEventDetected ||
                            addToCartResult.trackingRequestDetected;
                        addToCartResult.eventSent = addToCartResult.trackingRequestDetected;

                        // Aggregate matching event names strictly for Add to Cart
                        const allMatchedCartEvents = unique([
                            ...matchedDataLayerEvents,
                            ...detectedCartEvents.map((e) => e.eventName),
                        ]);

                        addToCartResult.eventNames = allMatchedCartEvents;

                        // Calculate matching event counts
                        const eventCounts: Record<string, number> = {};
                        for (const name of allMatchedCartEvents) {
                            const reqCount = detectedCartEvents.filter((e) => e.eventName === name).length;
                            const dlCount = matchedDataLayerEvents.filter((e) => e === name).length;
                            eventCounts[name] = Math.max(reqCount, dlCount) || 1;
                        }
                        addToCartResult.eventCounts = eventCounts;

                        addToCartResult.events = detectedCartEvents.map((e) => ({
                            eventName: e.eventName,
                            destinationId: e.destinationId,
                            method: e.method,
                            responseStatus: e.responseStatus,
                            responseSuccessful: e.responseSuccessful,
                        }));

                        const reqSummary = summarizeRequests(matchedRequestRecords);
                        addToCartResult.requests = reqSummary;

                        // 5. Verification status and explanation
                        if (addToCartResult.trackingRequestDetected) {
                            if (
                                reqSummary.successfulResponses > 0 ||
                                (reqSummary.total > 0 &&
                                    reqSummary.failedResponses === 0 &&
                                    reqSummary.pendingResponses === 0)
                            ) {
                                addToCartResult.verificationStatus = "verified";
                                addToCartResult.verificationDetails = `Add to Cart button was clicked, matching ecommerce event (${allMatchedCartEvents.join(", ")}) was detected, and tracking request received a successful HTTP response.`;
                            } else if (
                                reqSummary.failedResponses > 0 &&
                                reqSummary.successfulResponses === 0
                            ) {
                                addToCartResult.verificationStatus = "inconclusive";
                                addToCartResult.verificationDetails = `Matching Add to Cart tracking request was sent, but the destination returned an HTTP failure response.`;
                            } else {
                                addToCartResult.verificationStatus = "inconclusive";
                                addToCartResult.verificationDetails = `Matching Add to Cart tracking request was initiated, but the HTTP response was pending or timed out.`;
                            }
                        } else if (addToCartResult.dataLayerEventDetected) {
                            addToCartResult.verificationStatus = "event_detected_no_request";
                            addToCartResult.verificationDetails = `Matching Add to Cart event (${matchedDataLayerEvents.join(", ")}) was pushed to dataLayer, but no matching network tracking request was sent to GA4, Google Ads, Meta, or other destinations.`;
                        } else {
                            addToCartResult.verificationStatus = "clicked_no_event";
                            addToCartResult.verificationDetails =
                                "Add to Cart button was clicked successfully, but neither a matching dataLayer event nor a matching tracking request was detected.";
                        }
                    } else {
                        addToCartResult.verificationStatus = "click_failed";
                        addToCartResult.verificationDetails =
                            addToCartResult.error || "Attempting to click the Add to Cart button failed.";
                    }
                }
            }
        } catch (interactionError) {
            addToCartResult.error = `Add to Cart testing encountered an error: ${interactionError instanceof Error
                ? interactionError.message
                : String(interactionError)
                }`;
            if (!addToCartResult.verificationStatus || addToCartResult.verificationStatus === "inconclusive") {
                addToCartResult.verificationStatus = "inconclusive";
                addToCartResult.verificationDetails = addToCartResult.error;
            }
        }

        // Begin Checkout interaction testing (kept separate from Add to Cart verification).
        if (!addToCartResult.clicked) {
            beginCheckoutResult.verificationStatus = "not_tested";
            beginCheckoutResult.verificationDetails =
                "Checkout testing was skipped because Add to Cart was not successfully clicked.";
        } else try {
            const findCheckoutButton = async () => page.evaluate(() => {
                const isVisible = (el: Element) => {
                    const style = window.getComputedStyle(el);
                    const rect = el.getBoundingClientRect();
                    return style.display !== "none" &&
                        style.visibility !== "hidden" &&
                        style.opacity !== "0" && rect.width > 0 && rect.height > 0;
                };
                const isDisabled = (el: Element) => {
                    const control = el as HTMLButtonElement | HTMLInputElement;
                    return Boolean(control.disabled) || el.getAttribute("aria-disabled") === "true";
                };
                const candidates = Array.from(document.querySelectorAll(
                    '.gokwik-checkout button, button[name="checkout"], input[name="checkout"], button#checkout, .cart__checkout-button, [data-checkout], a[href*="/checkout"], a[href*="/checkouts/"], form[action*="/cart"] button[type="submit"], form[action*="/cart"] input[type="submit"], button[class*="checkout" i], button, input[type="submit"], [role="button"]'
                ));
                const matching = candidates.filter((el) => {
                    if (!isVisible(el)) return false;
                    const text = (
                        el.textContent || (el as HTMLInputElement).value ||
                        el.getAttribute("aria-label") || el.getAttribute("title") || ""
                    ).trim().toLowerCase();
                    const href = (el as HTMLAnchorElement).href || "";
                    const explicitCheckout =
                        (el.getAttribute("name") || "").toLowerCase() === "checkout" ||
                        el.id.toLowerCase() === "checkout" ||
                        el.hasAttribute("data-checkout") ||
                        /\/checkouts?(?:\?|$|\/)/i.test(href);
                    const isThirdPartyCheckout =
                        (Boolean(el.closest(".gokwik-checkout")) && /\bplace\s+your\s+order\b/i.test(text)) ||
                        /proceed\s+to\s+(checkout|pay)|buy\s+now.*upi|checkout\s+now/i.test(text);
                    const textCheckout = /\b(check\s*out|checkout|proceed\s+to\s+checkout|go\s+to\s+checkout)\b/i.test(text);
                    const matchesCheckout = explicitCheckout || textCheckout || isThirdPartyCheckout;
                    if (!matchesCheckout) return false;
                    if (/\b(buy\s*now|shop\s*pay|apple\s*pay|google\s*pay|paypal|amazon\s*pay|express\s*checkout)\b/i.test(text)) return false;
                    if (el.closest(".shopify-payment-button, shopify-accelerated-checkout, [data-testid*='accelerated']")) return false;
                    return true;
                });
                // Prefer enabled buttons inside an open cart drawer or cart form
                const enabledMatching = matching.filter((el) => !isDisabled(el));
                const drawerOrFormTarget = enabledMatching.find((el) =>
                    Boolean(el.closest('cart-drawer, .cart-drawer, #CartDrawer, [role="dialog"], form[action*="/cart"]'))
                );
                const target = drawerOrFormTarget || enabledMatching[0] || matching[0];
                if (!target) return { found: false, disabled: false };
                target.setAttribute("data-audit-target", "begin-checkout");
                return { found: true, disabled: isDisabled(target) };
            });

            // If the cart drawer does not expose Checkout, inspect the store's cart page.
            const checkoutButton = findCheckoutButton;
            let inspection = await checkoutButton();
            if (!inspection.found && !/\/cart(?:\/|\?|$)/i.test(new URL(page.url()).pathname) && hasBudget(10000)) {
                const cartUrl = new URL("/cart", parsedUrl.origin).toString();
                await page.goto(cartUrl, { waitUntil: "domcontentloaded", timeout: isServerless ? 12000 : 30000 }).catch(() => { });
                await page.waitForTimeout(isServerless ? 1200 : 2500).catch(() => { });
                inspection = await checkoutButton();
            }

            if (!inspection.found) {
                beginCheckoutResult.verificationStatus = "checkout_button_not_found";
                beginCheckoutResult.verificationDetails =
                    "No standard Checkout button was found in the cart drawer or on the store cart page. Checkout tracking was not tested.";
            } else if (inspection.disabled) {
                beginCheckoutResult.buttonFound = true;
                beginCheckoutResult.verificationStatus = "checkout_button_disabled";
                beginCheckoutResult.verificationDetails =
                    "A Checkout button was found, but it was disabled. Checkout tracking was not tested.";
            } else {
                beginCheckoutResult.buttonFound = true;
                const locator = page.locator('[data-audit-target="begin-checkout"]').first();
                await locator.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => { });
                await page.waitForTimeout(250).catch(() => { });

                // Capture a fresh baseline immediately before the Checkout click.
                const preCheckoutRequestIndex = networkRequests.length;
                const preCheckoutUrl = page.url();
                const preCheckoutDataLayer = await page.evaluate(() => {
                    const w = window as Window & { dataLayer?: unknown[] };
                    const layer = Array.isArray(w.dataLayer) ? w.dataLayer : [];
                    return {
                        length: layer.length,
                        events: layer.map((item) => {
                            if (Array.isArray(item) && item[0] === "event") {
                                return typeof item[1] === "string" ? item[1] : null;
                            }
                            if (typeof item === "object" && item !== null && "event" in item) {
                                const ev = (item as { event?: unknown }).event;
                                return typeof ev === "string" ? ev : null;
                            }
                            return null;
                        }).filter((event): event is string => event !== null),
                    };
                });

                try {
                    await locator.click({ timeout: 7000 });
                    beginCheckoutResult.clicked = true;
                } catch (clickError) {
                    beginCheckoutResult.navigationStarted = page.url() !== preCheckoutUrl;
                    if (beginCheckoutResult.navigationStarted) {
                        beginCheckoutResult.clicked = true;
                    } else {
                        try {
                            await locator.click({ force: true, timeout: 3000 });
                            beginCheckoutResult.clicked = true;
                        } catch {
                            beginCheckoutResult.navigationStarted = page.url() !== preCheckoutUrl;
                            if (beginCheckoutResult.navigationStarted) {
                                beginCheckoutResult.clicked = true;
                            } else {
                                try {
                                    await locator.dispatchEvent("click");
                                    beginCheckoutResult.clicked = true;
                                } catch {
                                    beginCheckoutResult.error = clickError instanceof Error
                                        ? clickError.message
                                        : String(clickError);
                                }
                            }
                        }
                    }
                }

                if (beginCheckoutResult.clicked) {
                    beginCheckoutResult.tested = true;
                    await page.waitForLoadState("load", { timeout: isServerless ? 4000 : 8000 }).catch(() => { });
                    await page.waitForTimeout(isServerless ? 2200 : 5000).catch(() => { });

                    const readCheckoutEvents = async () => {
                        const navigated = page.url() !== preCheckoutUrl;
                        const dlOffset = navigated ? 0 : preCheckoutDataLayer.length;
                        const postCheckoutDataLayer = await page.evaluate((baselineLength: number) => {
                            const w = window as Window & { dataLayer?: unknown[] };
                            const layer = Array.isArray(w.dataLayer) ? w.dataLayer : [];
                            const events: string[] = [];
                            for (const item of layer.slice(baselineLength)) {
                                if (
                                    (Array.isArray(item) ||
                                        (typeof item === "object" &&
                                            item !== null &&
                                            0 in item)) &&
                                    (item as Record<number, unknown>)[0] === "event"
                                ) {
                                    const ev = (item as Record<number, unknown>)[1];
                                    if (typeof ev === "string") events.push(ev);
                                } else if (typeof item === "object" && item !== null && "event" in item) {
                                    const eventName = (item as { event?: unknown }).event;
                                    if (typeof eventName === "string") events.push(eventName);
                                }
                            }
                            return events;
                        }, dlOffset).catch(() => [] as string[]);

                        const matchedDl = postCheckoutDataLayer.filter(isBeginCheckoutEventName);
                        const postCheckoutRequests = networkRequests.slice(preCheckoutRequestIndex);
                        const detected: BeginCheckoutEventRecord[] = [];
                        const matchedReqs: RequestRecord[] = [];
                        for (const requestRecord of postCheckoutRequests) {
                            const matches = extractBeginCheckoutEventsFromRecord(requestRecord);
                            if (matches.length > 0) {
                                matchedReqs.push(requestRecord);
                                detected.push(...matches);
                            }
                        }
                        return { matchedDl, detected, matchedReqs };
                    };

                    let checkoutSnapshot = await readCheckoutEvents();
                    // Poll briefly if GA4 begin_checkout or Meta InitiateCheckout hasn't flushed yet
                    for (let attempt = 0; attempt < 4; attempt++) {
                        const hasGa4 = checkoutSnapshot.detected.some((e) =>
                            /^G-[A-Z0-9]+$/i.test(e.destinationId)
                        );
                        const hasMeta = checkoutSnapshot.detected.some((e) =>
                            isMetaPixelUrl(e.requestRecord.url)
                        );
                        if (hasGa4 && hasMeta) break;
                        if (checkoutSnapshot.detected.length > 0 && hasGa4) break;
                        await page.waitForTimeout(1000).catch(() => { });
                        checkoutSnapshot = await readCheckoutEvents();
                    }

                    const matchedDataLayerEvents = checkoutSnapshot.matchedDl;
                    const detectedEvents = checkoutSnapshot.detected;
                    const matchedRequestRecords = checkoutSnapshot.matchedReqs;
                    beginCheckoutResult.dataLayerEventDetected = matchedDataLayerEvents.length > 0;

                    beginCheckoutResult.trackingRequestDetected = detectedEvents.length > 0;
                    beginCheckoutResult.eventDetected =
                        beginCheckoutResult.dataLayerEventDetected || beginCheckoutResult.trackingRequestDetected;
                    beginCheckoutResult.navigationStarted = page.url() !== preCheckoutUrl;
                    beginCheckoutResult.checkoutUrl = beginCheckoutResult.navigationStarted ? page.url() : null;

                    const allEventNames = unique([
                        ...matchedDataLayerEvents,
                        ...detectedEvents.map((event) => event.eventName),
                    ]);
                    beginCheckoutResult.eventNames = allEventNames;
                    const counts: Record<string, number> = {};
                    for (const name of allEventNames) {
                        const requestCount = detectedEvents.filter((event) => event.eventName === name).length;
                        const dataLayerCount = matchedDataLayerEvents.filter((event) => event === name).length;
                        counts[name] = Math.max(requestCount, dataLayerCount) || 1;
                    }
                    beginCheckoutResult.eventCounts = counts;
                    beginCheckoutResult.events = detectedEvents.map((event) => ({
                        eventName: event.eventName,
                        destinationId: event.destinationId,
                        method: event.method,
                        responseStatus: event.responseStatus,
                        responseSuccessful: event.responseSuccessful,
                    }));
                    const requestSummary = summarizeRequests(matchedRequestRecords);
                    beginCheckoutResult.requests = requestSummary;

                    if (beginCheckoutResult.trackingRequestDetected) {
                        if (requestSummary.successfulResponses > 0 ||
                            (requestSummary.total > 0 && requestSummary.failedResponses === 0 && requestSummary.pendingResponses === 0)) {
                            beginCheckoutResult.verificationStatus = "request_responded";
                            beginCheckoutResult.verificationDetails =
                                `Checkout was clicked and a matching begin_checkout tracking request (${allEventNames.join(", ")}) received a successful HTTP response. This confirms the request response, not GA4 reporting acceptance.`;
                        } else if (requestSummary.failedResponses > 0) {
                            beginCheckoutResult.verificationStatus = "request_failed";
                            beginCheckoutResult.verificationDetails =
                                "A matching begin_checkout tracking request was detected, but its HTTP response failed.";
                        } else {
                            beginCheckoutResult.verificationStatus = "request_pending";
                            beginCheckoutResult.verificationDetails =
                                "A matching begin_checkout tracking request was detected, but its HTTP response was pending or timed out.";
                        }
                    } else if (beginCheckoutResult.dataLayerEventDetected) {
                        beginCheckoutResult.verificationStatus = "event_detected_no_request";
                        beginCheckoutResult.verificationDetails =
                            `A matching begin_checkout event (${matchedDataLayerEvents.join(", ")}) was pushed to dataLayer, but no matching tracking request was observed.`;
                    } else {
                        beginCheckoutResult.verificationStatus = "clicked_no_event";
                        beginCheckoutResult.verificationDetails =
                            "Checkout was clicked, but no matching begin_checkout dataLayer event or tracking request was observed during the test window.";
                    }
                } else {
                    beginCheckoutResult.verificationStatus = "click_failed";
                    beginCheckoutResult.verificationDetails =
                        beginCheckoutResult.error || "The Checkout button was found but could not be clicked.";
                }
            }
        } catch (checkoutError) {
            beginCheckoutResult.verificationStatus = "inconclusive";
            beginCheckoutResult.error = checkoutError instanceof Error
                ? checkoutError.message
                : String(checkoutError);
            beginCheckoutResult.verificationDetails =
                `Checkout interaction could not be completed: ${beginCheckoutResult.error}`;
        }

        const html = await page.content();

        const scriptSources = await page.evaluate(() =>
            Array.from(document.scripts)
                .map((script) => script.src)
                .filter(Boolean)
        );

        const allSources = [
            html,
            ...scriptSources,
            ...networkRequests.map((item) => item.url),
        ].join("\n");

        const extract = (regex: RegExp): string[] =>
            unique(
                Array.from(allSources.matchAll(regex), (match) => match[1] || match[0])
            );

        // Google Tag Manager IDs.
        const gtmIds = extract(/\b(GTM-[A-Z0-9]+)\b/g);

        // Google Analytics 4 measurement IDs found in page sources.
        const detectedGa4Ids = extract(/\b(G-[A-Z0-9]{6,})\b/g);

        // Meta Pixel IDs from initialization code.
        const metaIdsFromCode = extract(
            /fbq\s*\(\s*['"]init['"]\s*,\s*['"](\d+)['"]/g
        );

        // Microsoft Clarity project IDs are 10-character alphanumeric IDs.
        const clarityIds = extract(
            /clarity\.ms\/tag\/([a-z0-9]{10})(?:[/?#]|$)/gi
        );

        // GTM script requests.
        const gtmRequests = networkRequests.filter((item) =>
            /googletagmanager\.com\/gtm\.js/i.test(item.url)
        );

        // Collection requests that may contain GA4, Google Ads or other destinations.
        const collectionRequests = networkRequests.filter((item) => {
            try {
                const url = new URL(item.url);

                return (
                    /\/g\/collect|\/collect/.test(url.pathname) &&
                    (url.hostname.includes("google-analytics.com") ||
                        url.searchParams.has("tid") ||
                        (item.postData || "").includes("tid="))
                );
            } catch {
                return false;
            }
        });

        // Meta Pixel tracking requests matching facebook.com/tr.
        const metaRequests = networkRequests.filter((item) =>
            isMetaPixelUrl(item.url)
        );

        // Process individual Meta Pixel requests without duplicate counting
        const metaEvents = metaRequests.map((item) => {
            const { pixelId, eventName } = extractMetaPixelDetails(item);
            return {
                platform: "Meta Pixel",
                pixelId,
                measurementId: pixelId,
                destinationId: pixelId,
                eventName,
                method: item.method,
                url: item.url,
                requestUrl: item.url,
                page: item.page ?? "/",
                timestamp: item.timestamp ?? null,
                responseStatus: item.status ?? null,
                responseSuccessful: item.ok ?? null,
            };
        });

        // Extract pixel IDs from network requests
        const metaIdsFromRequests = unique(
            metaEvents
                .map((e) => e.pixelId)
                .filter((id): id is string => Boolean(id && /^\d+$/.test(id)))
        );

        const metaPixelIds = unique([
            ...metaIdsFromCode,
            ...metaIdsFromRequests,
        ]);

        const isMetaDetected = metaRequests.length > 0 || metaPixelIds.length > 0;

        const metaNamedEvents = metaEvents.filter((item) => Boolean(item.eventName));
        const metaEventNames = unique(
            metaNamedEvents.map((item) => item.eventName as string)
        );

        const metaEventCounts: Record<string, number> = Object.fromEntries(
            metaEventNames.map((name) => [
                name,
                metaNamedEvents.filter((item) => item.eventName === name).length,
            ])
        );

        // Group event counts by Pixel ID and event name
        const metaEventCountsByPixel: Record<string, Record<string, number>> = {};
        for (const item of metaNamedEvents) {
            const pid = item.pixelId || "unknown";
            const en = item.eventName as string;
            if (!metaEventCountsByPixel[pid]) {
                metaEventCountsByPixel[pid] = {};
            }
            metaEventCountsByPixel[pid][en] =
                (metaEventCountsByPixel[pid][en] || 0) + 1;
        }

        // Support multiple Meta Pixel IDs on the same store with per-pixel breakdown
        const allKnownMetaPixelIds = unique([
            ...metaPixelIds,
            ...Object.keys(metaEventCountsByPixel).filter((k) => k !== "unknown"),
        ]);

        const metaPixels = allKnownMetaPixelIds.map((pid) => {
            const pixelRequests = metaRequests.filter((r) => {
                const details = extractMetaPixelDetails(r);
                return details.pixelId === pid || details.pixelIds.includes(pid);
            });
            const pixelNamedEvents = metaNamedEvents.filter((e) => e.pixelId === pid);
            const pixelEventNames = unique(
                pixelNamedEvents.map((e) => e.eventName as string)
            );
            const counts: Record<string, number> = {};
            for (const name of pixelEventNames) {
                counts[name] = pixelNamedEvents.filter(
                    (e) => e.eventName === name
                ).length;
            }

            return {
                id: pid,
                eventSent: pixelRequests.length > 0,
                eventNames: pixelEventNames,
                eventCounts: counts,
                requests: summarizeRequests(pixelRequests),
            };
        });

        // Clarity requests.
        const clarityRequests = networkRequests.filter((item) =>
            /clarity\.ms/i.test(item.url)
        );

        // Classify collection requests by their actual destination ID.
        const getMeasurementId = (item: RequestRecord) =>
            getGa4Parameters(item).measurementId || "";

        const ga4Requests = collectionRequests.filter((item) =>
            /^G-[A-Z0-9]+$/i.test(getMeasurementId(item))
        );

        const googleAdsRequests = collectionRequests.filter((item) =>
            /^AW-\d+$/i.test(getMeasurementId(item))
        );

        const otherDestinationRequests = collectionRequests.filter((item) => {
            const id = getMeasurementId(item);

            return (
                id !== "" &&
                !/^G-[A-Z0-9]+$/i.test(id) &&
                !/^AW-\d+$/i.test(id)
            );
        });

        const unclassifiedDestinationRequests = collectionRequests.filter(
            (item) => !getMeasurementId(item)
        );

        // Build event details. Null event names are retained in events
        // but excluded from eventNames and eventCounts.
        const buildEventDetails = (
            items: RequestRecord[],
            platformOverride?: string
        ) => {
            const events = items.map((item) => {
                const parameters = getGa4Parameters(item);

                return {
                    platform:
                        platformOverride ||
                        resolveDestinationPlatformName(
                            parameters.measurementId,
                            item.url,
                            allKnownMetaPixelIds
                        ),
                    measurementId: parameters.measurementId,
                    eventName: parameters.eventName,
                    method: item.method,
                    page: item.page ?? "/",
                    timestamp: item.timestamp ?? null,
                    responseStatus: item.status ?? null,
                    responseSuccessful: item.ok ?? null,
                };
            });

            const namedEvents = events.filter(
                (item) => Boolean(item.eventName)
            );

            const eventNames = unique(
                namedEvents.map((item) => item.eventName as string)
            );

            const eventCounts = Object.fromEntries(
                eventNames.map((eventName) => [
                    eventName,
                    namedEvents.filter((item) => item.eventName === eventName)
                        .length,
                ])
            );

            return {
                events,
                eventNames,
                eventCounts,
                requestsWithoutEventName: events.filter(
                    (item) => !item.eventName
                ).length,
            };
        };

        const ga4EventData = buildEventDetails(
            ga4Requests,
            "Google Analytics 4"
        );
        const googleAdsEventData = buildEventDetails(
            googleAdsRequests,
            "Google Ads"
        );

        // Group other destinations separately by their destination ID.
        const otherDestinationGroups = new Map<string, RequestRecord[]>();

        for (const item of otherDestinationRequests) {
            const id = getMeasurementId(item);
            const existing = otherDestinationGroups.get(id) || [];

            existing.push(item);
            otherDestinationGroups.set(id, existing);
        }

        const otherDestinations = Array.from(
            otherDestinationGroups.entries()
        ).map(([id, items]) => {
            const platform = resolveDestinationPlatformName(
                id,
                items[0]?.url,
                allKnownMetaPixelIds
            );

            return {
                detected: true,
                id,
                platform,
                eventSent: items.length > 0,
                ...buildEventDetails(items, platform),
                requests: {
                    total: items.length,
                    successfulResponses: items.filter((item) => item.ok === true)
                        .length,
                    failedResponses: items.filter((item) => item.ok === false)
                        .length,
                    pendingResponses: items.filter(
                        (item) => item.status === undefined
                    ).length,
                },
            };
        });

        // Include IDs observed in actual GA4 collection requests.
        const ga4Ids = unique([
            ...detectedGa4Ids,
            ...ga4Requests
                .map((item) => getMeasurementId(item))
                .filter(Boolean),
        ]);

        const googleAdsIds = unique(
            googleAdsRequests
                .map((item) => getMeasurementId(item))
                .filter(Boolean)
        );

        // Read DataLayer events.
        const dataLayer = await page.evaluate(() => {
            const w = window as Window & {
                dataLayer?: unknown[];
            };

            const layer = Array.isArray(w.dataLayer) ? w.dataLayer : [];

            const events = layer
                .map((item) => {
                    if (Array.isArray(item) && item[0] === "event") {
                        return typeof item[1] === "string" ? item[1] : null;
                    }

                    if (
                        typeof item === "object" &&
                        item !== null &&
                        "event" in item
                    ) {
                        const event = (item as { event?: unknown }).event;
                        return typeof event === "string" ? event : null;
                    }

                    return null;
                })
                .filter((event): event is string => event !== null);

            return {
                exists: Array.isArray(w.dataLayer),
                eventCount: layer.length,
                events: [...new Set(events)],
            };
        });

        // Aggregate ALL 1..N events across every tracking platform (GA4, Ads, Meta, TikTok, Pinterest, Reddit, Klaviyo, etc.)
        const allObservedEvents = networkRequests.flatMap((reqRecord) => {
            const matched = extractMatchingEventsFromRecord(
                reqRecord,
                (name) => Boolean(name && name.trim())
            );
            return matched.map((ev) => ({
                eventName: ev.eventName,
                platform: resolveDestinationPlatformName(
                    ev.destinationId,
                    ev.requestRecord.url,
                    allKnownMetaPixelIds
                ),
                destinationId: ev.destinationId,
                page: ev.requestRecord.page ?? "/",
                timestamp: ev.requestRecord.timestamp ?? null,
                method: ev.method,
                responseStatus: ev.responseStatus,
                responseSuccessful: ev.responseSuccessful,
                parameters: extractEventParameters(ev.requestRecord, ev.eventName),
            }));
        });

        const eventSummaryMap = new Map<
            string,
            {
                eventName: string;
                count: number;
                platforms: Set<string>;
                pages: Set<string>;
            }
        >();

        for (const ev of allObservedEvents) {
            const existing = eventSummaryMap.get(ev.eventName) || {
                eventName: ev.eventName,
                count: 0,
                platforms: new Set<string>(),
                pages: new Set<string>(),
            };
            existing.count += 1;
            existing.platforms.add(ev.platform);
            existing.pages.add(ev.page);
            eventSummaryMap.set(ev.eventName, existing);
        }

        // Include custom DataLayer events that may not have matched a network payload
        for (const dlEventName of dataLayer.events) {
            if (!dlEventName || dlEventName.startsWith("gtm.")) continue;
            const existing = eventSummaryMap.get(dlEventName) || {
                eventName: dlEventName,
                count: 0,
                platforms: new Set<string>(),
                pages: new Set<string>(),
            };
            if (existing.count === 0) existing.count = 1;
            existing.platforms.add(gtmIds.length > 0 ? "Google Tag Manager" : "DataLayer");
            eventSummaryMap.set(dlEventName, existing);
        }

        const eventSummary = Array.from(eventSummaryMap.values()).map((item) => ({
            eventName: item.eventName,
            count: item.count,
            platforms: Array.from(item.platforms),
            pages: Array.from(item.pages),
        }));

        return NextResponse.json({
            success: true,
            store: page.url(),
            auditedAt: new Date().toISOString(),

            tracking: {
                gtm: {
                    detected: gtmIds.length > 0,
                    ids: gtmIds,
                    loaded: gtmRequests.length > 0,
                    requests: summarizeRequests(gtmRequests),
                },

                ga4: {
                    detected: ga4Ids.length > 0,
                    ids: ga4Ids,
                    eventSent: ga4Requests.length > 0,
                    ...ga4EventData,
                    requests: summarizeRequests(ga4Requests),
                },

                googleAds: {
                    detected: googleAdsIds.length > 0,
                    ids: googleAdsIds,
                    eventSent: googleAdsRequests.length > 0,
                    ...googleAdsEventData,
                    requests: summarizeRequests(googleAdsRequests),
                },

                otherDestinations,

                allEvents: allObservedEvents,
                eventSummary,

                meta: {
                    detected: isMetaDetected,
                    loaded: metaRequests.length > 0,
                    ids: allKnownMetaPixelIds,
                    eventSent: metaRequests.length > 0,
                    events: metaEvents,
                    eventNames: metaEventNames,
                    eventCounts: metaEventCounts,
                    eventCountsByPixel: metaEventCountsByPixel,
                    pixels: metaPixels,
                    requestsWithoutEventName: metaEvents.filter(
                        (item) => !item.eventName
                    ).length,
                    requests: summarizeRequests(metaRequests),
                },

                clarity: {
                    detected:
                        clarityIds.length > 0 || clarityRequests.length > 0,
                    ids: clarityIds,
                    loaded: clarityRequests.length > 0,
                    requests: summarizeRequests(clarityRequests),
                },

                interactions: {
                    pageView: withInteractionPlatforms(
                        pageViewResult,
                        allKnownMetaPixelIds,
                        gtmIds.length > 0
                    ),
                    viewItem: withInteractionPlatforms(
                        viewItemResult,
                        allKnownMetaPixelIds,
                        gtmIds.length > 0
                    ),
                    addToCart: withInteractionPlatforms(
                        addToCartResult,
                        allKnownMetaPixelIds,
                        gtmIds.length > 0
                    ),
                    beginCheckout: withInteractionPlatforms(
                        beginCheckoutResult,
                        allKnownMetaPixelIds,
                        gtmIds.length > 0
                    ),
                },
            },

            dataLayer,

            diagnostics: {
                totalNetworkRequests: networkRequests.length,
                unclassifiedDestinationRequests: summarizeRequests(
                    unclassifiedDestinationRequests
                ),
                consoleErrors,
            },
        });
    } catch (error) {
        return NextResponse.json(
            {
                success: false,
                error:
                    error instanceof Error ? error.message : "Audit failed.",
            },
            { status: 500 }
        );
    } finally {
        if (browser) {
            await browser.close();
        }
    }
}
