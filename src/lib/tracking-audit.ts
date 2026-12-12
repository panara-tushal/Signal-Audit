import { isIP } from "node:net";
import { lookup } from "node:dns/promises";

export type RequestRecord = {
    url: string;
    method: string;
    postData?: string;
    status?: number;
    ok?: boolean;
    timestamp?: number;
    page?: string;
};

export interface CartEventRecord {
    eventName: string;
    destinationId: string;
    method: string;
    responseStatus: number | null;
    responseSuccessful: boolean | null;
    requestRecord: RequestRecord;
}

export const unique = <T>(values: T[]): T[] => [...new Set(values)];

export const summarizeRequests = (items: RequestRecord[]) => ({
    total: items.length,
    successfulResponses: items.filter((item) => item.ok === true).length,
    failedResponses: items.filter((item) => item.ok === false).length,
    pendingResponses: items.filter((item) => item.status === undefined).length,
});

export function isPageViewEventName(name: string | null | undefined): boolean {
    if (!name || typeof name !== "string") return false;
    const clean = name.trim().toLowerCase().replace(/[-_\s]/g, "");
    return clean === "pageview" || clean === "pagevisit";
}

export function isViewItemEventName(name: string | null | undefined): boolean {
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

export function isCartEventName(name: string | null | undefined): boolean {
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

export function isBeginCheckoutEventName(name: string | null | undefined): boolean {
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

export function isMetaPixelUrl(url: string): boolean {
    if (!url) return false;
    return /facebook\.com\/tr(?:\?|\/|$|#)/i.test(url);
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

export function extractMetaPixelDetails(record: RequestRecord) {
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

export function getGa4Parameters(record: RequestRecord) {
    const parameters = new URLSearchParams();

    try {
        const requestUrl = new URL(record.url);
        requestUrl.searchParams.forEach((value, key) => {
            parameters.append(key, value);
        });
    } catch {}

    if (record.postData) {
        try {
            const bodyParameters = new URLSearchParams(record.postData);
            bodyParameters.forEach((value, key) => {
                parameters.append(key, value);
            });
        } catch {}
    }

    return {
        measurementId: parameters.get("tid"),
        eventName: parameters.get("en"),
    };
}

export function extractEventParameters(
    record: RequestRecord,
    eventName?: string
): Record<string, string> {
    const params: Record<string, string> = {};
    const items: string[] = [];

    const mapKey = (rawKey: string): string | null => {
        const k = rawKey.trim();
        if (!k) return null;
        if (k === "dl") return "page_location";
        if (k === "dt") return "page_title";
        if (k === "dr" || k === "rl") return "page_referrer";
        if (k === "cu") return "currency";
        if (k === "tt" || k === "tr") return "value";
        if (k.startsWith("ep.")) return k.slice(3);
        if (k.startsWith("epn.")) return k.slice(4);
        const cdMatch = k.match(/^cd\[(.+)\]$/);
        if (cdMatch) return cdMatch[1];
        if (/^pr\d+$/.test(k)) return "__item__";
        // Only allow explicit readable event-level keys if present in JSON bodies
        if (
            [
                "page_location",
                "page_title",
                "page_referrer",
                "currency",
                "value",
                "transaction_id",
                "content_ids",
                "content_name",
                "content_type",
                "content_category",
                "num_items",
                "search_string",
                "item_id",
                "item_name",
                "item_category",
                "item_brand",
                "price",
                "quantity",
            ].includes(k)
        ) {
            return k;
        }
        return null;
    };

    const setParam = (rawKey: string, value: string) => {
        const mapped = mapKey(rawKey);
        const v = value.trim();
        if (!mapped || !v) return;
        if (mapped === "__item__") {
            const itemObj: Record<string, string> = {};
            for (const part of v.split("~")) {
                if (part.startsWith("id")) itemObj.item_id = part.slice(2);
                else if (part.startsWith("nm")) itemObj.item_name = part.slice(2);
                else if (part.startsWith("pr")) itemObj.price = part.slice(2);
                else if (part.startsWith("qt")) itemObj.quantity = part.slice(2);
                else if (part.startsWith("br")) itemObj.item_brand = part.slice(2);
                else if (part.startsWith("ca")) itemObj.item_category = part.slice(2);
                else if (part.startsWith("va")) itemObj.item_variant = part.slice(2);
            }
            if (Object.keys(itemObj).length > 0) {
                items.push(JSON.stringify(itemObj));
            }
            return;
        }
        params[mapped] = v.length > 220 ? `${v.slice(0, 217)}...` : v;
    };

    try {
        const u = new URL(record.url);
        u.searchParams.forEach((v, k) => setParam(k, v));
    } catch {}

    if (record.postData) {
        const body = record.postData;
        if (body.includes("Content-Disposition: form-data")) {
            const parts = body.split(/--[A-Za-z0-9_.-]+/);
            for (const part of parts) {
                const match = part.match(/name="([^"]+)"\r?\n\r?\n([\s\S]*?)\r?\n?$/);
                if (match && match[1]) {
                    setParam(match[1], match[2]);
                }
            }
        } else {
            const lines = body.split(/\r?\n/).filter((l) => l.trim().length > 0);
            for (const line of lines) {
                try {
                    const lp = new URLSearchParams(line);
                    const lineEn = lp.get("en");
                    if (eventName && lineEn && lineEn !== eventName) continue;
                    lp.forEach((v, k) => setParam(k, v));
                } catch {}
            }
            try {
                const parsed = JSON.parse(body);
                if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                    const obj = parsed as Record<string, unknown>;
                    const nested = [obj, obj.params, obj.properties, obj.ecommerce];
                    for (const source of nested) {
                        if (!source || typeof source !== "object" || Array.isArray(source)) continue;
                        for (const [k, v] of Object.entries(source as Record<string, unknown>)) {
                            if (k === "event" || k === "gtm.uniqueEventId") continue;
                            if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
                                params[k] = String(v).slice(0, 220);
                            } else if (Array.isArray(v) && k === "items") {
                                params.items = JSON.stringify(v).slice(0, 220);
                            }
                        }
                    }
                }
            } catch {}
        }
    }

    if (items.length > 0 && !params.items) {
        const joined = `[${items.join(", ")}]`;
        params.items = joined.length > 260 ? `${joined.slice(0, 257)}...` : joined;
    }

    return params;
}

export function extractMatchingEventsFromRecord(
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

    const isMeta = isMetaPixelUrl(record.url);
    if (isMeta) {
        const { pixelIds, eventName } = extractMetaPixelDetails(record);
        for (const pid of pixelIds) {
            addIfMatch(eventName, pid);
        }
    }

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
                    id = data?.context?.pixel?.code || data?.pixel_code || id;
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

export function resolveDestinationPlatformName(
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

export function detectEventPlatform(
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

export function withInteractionPlatforms<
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

export async function isPublicHostname(hostname: string): Promise<boolean> {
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

export function buildManualInteractionSummary(
    networkRequests: RequestRecord[],
    dataLayerEvents: string[],
    matcher: (name: string | null | undefined) => boolean,
    label: string,
    knownMetaIds: string[],
    hasGtm: boolean
) {
    const matchedDl = dataLayerEvents.filter(matcher);
    const detectedEvents: CartEventRecord[] = [];
    const matchedReqs: RequestRecord[] = [];

    for (const req of networkRequests) {
        const matches = extractMatchingEventsFromRecord(req, matcher);
        if (matches.length > 0) {
            matchedReqs.push(req);
            detectedEvents.push(...matches);
        }
    }

    const trackingRequestDetected = detectedEvents.length > 0;
    const dataLayerEventDetected = matchedDl.length > 0;
    const eventDetected = trackingRequestDetected || dataLayerEventDetected;
    const allMatched = unique([
        ...matchedDl,
        ...detectedEvents.map((e) => e.eventName),
    ]);

    const eventCounts: Record<string, number> = {};
    for (const name of allMatched) {
        const reqCount = detectedEvents.filter((e) => e.eventName === name).length;
        const dlCount = matchedDl.filter((e) => e === name).length;
        eventCounts[name] = Math.max(reqCount, dlCount) || 1;
    }

    const reqSummary = summarizeRequests(matchedReqs);
    let verificationStatus = "not_tested";
    let verificationDetails = `No ${label} event was observed during the manual session.`;

    if (trackingRequestDetected) {
        if (
            reqSummary.successfulResponses > 0 ||
            (reqSummary.total > 0 &&
                reqSummary.failedResponses === 0 &&
                reqSummary.pendingResponses === 0)
        ) {
            verificationStatus = "verified";
            verificationDetails = `Observed matching ${label} event (${allMatched.join(", ")}) with a successful HTTP response during manual testing.`;
        } else {
            verificationStatus = "inconclusive";
            verificationDetails = `Observed ${label} request (${allMatched.join(", ")}), but HTTP response failed or was pending.`;
        }
    } else if (dataLayerEventDetected) {
        verificationStatus = "event_detected_no_request";
        verificationDetails = `Observed ${label} in dataLayer (${matchedDl.join(", ")}), but no matching network tracking request was sent.`;
    }

    return withInteractionPlatforms(
        {
            tested: true,
            pageLoaded: true,
            buttonFound: eventDetected,
            clicked: eventDetected,
            eventSent: trackingRequestDetected,
            eventDetected,
            dataLayerEventDetected,
            trackingRequestDetected,
            verificationStatus,
            verificationDetails,
            events: detectedEvents.map((e) => ({
                eventName: e.eventName,
                destinationId: e.destinationId,
                method: e.method,
                responseStatus: e.responseStatus,
                responseSuccessful: e.responseSuccessful,
            })),
            eventNames: allMatched,
            eventCounts,
            requests: reqSummary,
            error: null as string | null,
        },
        knownMetaIds,
        hasGtm
    );
}

export function buildAuditResponsePayload(params: {
    storeUrl: string;
    html: string;
    scriptSources: string[];
    networkRequests: RequestRecord[];
    dataLayer: { exists: boolean; eventCount: number; events: string[] };
    consoleErrors: string[];
    interactions?: Record<string, unknown>;
}) {
    const {
        storeUrl,
        html,
        scriptSources,
        networkRequests,
        dataLayer,
        consoleErrors,
    } = params;

    const allSources = [
        html,
        ...scriptSources,
        ...networkRequests.map((item) => item.url),
    ].join("\n");

    const extract = (regex: RegExp): string[] =>
        unique(
            Array.from(allSources.matchAll(regex), (match) => match[1] || match[0])
        );

    const gtmIds = extract(/\b(GTM-[A-Z0-9]+)\b/g);
    const detectedGa4Ids = extract(/\b(G-[A-Z0-9]{6,})\b/g);
    const metaIdsFromCode = extract(
        /fbq\s*\(\s*['"]init['"]\s*,\s*['"](\d+)['"]/g
    );
    const clarityIds = extract(
        /clarity\.ms\/tag\/([a-z0-9]{10})(?:[/?#]|$)/gi
    );

    const gtmRequests = networkRequests.filter((item) =>
        /googletagmanager\.com\/gtm\.js/i.test(item.url)
    );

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

    const metaRequests = networkRequests.filter((item) =>
        isMetaPixelUrl(item.url)
    );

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

    const metaIdsFromRequests = unique(
        metaEvents
            .map((e) => e.pixelId)
            .filter((id): id is string => Boolean(id && /^\d+$/.test(id)))
    );

    const metaPixelIds = unique([...metaIdsFromCode, ...metaIdsFromRequests]);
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

    const metaEventCountsByPixel: Record<string, Record<string, number>> = {};
    for (const item of metaNamedEvents) {
        const pid = item.pixelId || "unknown";
        const en = item.eventName as string;
        if (!metaEventCountsByPixel[pid]) metaEventCountsByPixel[pid] = {};
        metaEventCountsByPixel[pid][en] =
            (metaEventCountsByPixel[pid][en] || 0) + 1;
    }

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

    const clarityRequests = networkRequests.filter((item) =>
        /clarity\.ms/i.test(item.url)
    );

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
            id !== "" && !/^G-[A-Z0-9]+$/i.test(id) && !/^AW-\d+$/i.test(id)
        );
    });
    const unclassifiedDestinationRequests = collectionRequests.filter(
        (item) => !getMeasurementId(item)
    );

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
        const namedEvents = events.filter((item) => Boolean(item.eventName));
        const eventNames = unique(
            namedEvents.map((item) => item.eventName as string)
        );
        const eventCounts = Object.fromEntries(
            eventNames.map((eventName) => [
                eventName,
                namedEvents.filter((item) => item.eventName === eventName).length,
            ])
        );
        return {
            events,
            eventNames,
            eventCounts,
            requestsWithoutEventName: events.filter((item) => !item.eventName)
                .length,
        };
    };

    const ga4EventData = buildEventDetails(ga4Requests, "Google Analytics 4");
    const googleAdsEventData = buildEventDetails(googleAdsRequests, "Google Ads");

    const otherDestinationGroups = new Map<string, RequestRecord[]>();
    for (const item of otherDestinationRequests) {
        const id = getMeasurementId(item);
        const existing = otherDestinationGroups.get(id) || [];
        existing.push(item);
        otherDestinationGroups.set(id, existing);
    }

    const otherDestinations = Array.from(otherDestinationGroups.entries()).map(
        ([id, items]) => {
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
                requests: summarizeRequests(items),
            };
        }
    );

    const ga4Ids = unique([
        ...detectedGa4Ids,
        ...ga4Requests.map((item) => getMeasurementId(item)).filter(Boolean),
    ]);
    const googleAdsIds = unique(
        googleAdsRequests.map((item) => getMeasurementId(item)).filter(Boolean)
    );

    const allObservedEvents = networkRequests.flatMap((reqRecord) => {
        const matched = extractMatchingEventsFromRecord(reqRecord, (name) =>
            Boolean(name && name.trim())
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
    for (const dlEventName of dataLayer.events) {
        if (!dlEventName || dlEventName.startsWith("gtm.")) continue;
        const existing = eventSummaryMap.get(dlEventName) || {
            eventName: dlEventName,
            count: 0,
            platforms: new Set<string>(),
            pages: new Set<string>(),
        };
        if (existing.count === 0) existing.count = 1;
        existing.platforms.add(
            gtmIds.length > 0 ? "Google Tag Manager" : "DataLayer"
        );
        eventSummaryMap.set(dlEventName, existing);
    }
    const eventSummary = Array.from(eventSummaryMap.values()).map((item) => ({
        eventName: item.eventName,
        count: item.count,
        platforms: Array.from(item.platforms),
        pages: Array.from(item.pages),
    }));

    const hasGtm = gtmIds.length > 0;
    const interactions = params.interactions || {
        pageView: buildManualInteractionSummary(
            networkRequests,
            dataLayer.events,
            isPageViewEventName,
            "page view",
            allKnownMetaPixelIds,
            hasGtm
        ),
        viewItem: buildManualInteractionSummary(
            networkRequests,
            dataLayer.events,
            isViewItemEventName,
            "view item",
            allKnownMetaPixelIds,
            hasGtm
        ),
        addToCart: buildManualInteractionSummary(
            networkRequests,
            dataLayer.events,
            isCartEventName,
            "add to cart",
            allKnownMetaPixelIds,
            hasGtm
        ),
        beginCheckout: buildManualInteractionSummary(
            networkRequests,
            dataLayer.events,
            isBeginCheckoutEventName,
            "begin checkout",
            allKnownMetaPixelIds,
            hasGtm
        ),
    };

    return {
        success: true,
        store: storeUrl,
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
                detected: clarityIds.length > 0 || clarityRequests.length > 0,
                ids: clarityIds,
                loaded: clarityRequests.length > 0,
                requests: summarizeRequests(clarityRequests),
            },
            interactions,
        },
        dataLayer,
        diagnostics: {
            totalNetworkRequests: networkRequests.length,
            unclassifiedDestinationRequests: summarizeRequests(
                unclassifiedDestinationRequests
            ),
            consoleErrors,
        },
    };
}

