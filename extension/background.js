let session = null;
const requestMap = new Map();

function isTrackingUrl(url) {
  return /facebook\.com\/tr|google-analytics\.com|googletagmanager\.com|googleadservices\.com|doubleclick\.net|clarity\.ms|\/(g\/)?collect|tiktok|pinterest|snapchat/i.test(
    url || ""
  );
}

function decodeRequestBody(requestBody) {
  if (!requestBody) return undefined;
  if (requestBody.formData) {
    const params = new URLSearchParams();
    for (const [k, vals] of Object.entries(requestBody.formData)) {
      if (Array.isArray(vals)) {
        for (const v of vals) params.append(k, String(v));
      }
    }
    return params.toString();
  }
  if (Array.isArray(requestBody.raw) && requestBody.raw.length > 0) {
    try {
      const decoder = new TextDecoder("utf-8");
      return requestBody.raw
        .map((chunk) => (chunk.bytes ? decoder.decode(chunk.bytes) : ""))
        .join("");
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function safePath(rawUrl) {
  try {
    return new URL(rawUrl).pathname || "/";
  } catch {
    return "/";
  }
}

function isTrackedTab(tabId) {
  if (!session || !session.active) return false;
  return session.tabIds.has(tabId);
}

chrome.tabs.onCreated.addListener((tab) => {
  if (!session || !session.active) return;
  if (tab.openerTabId && session.tabIds.has(tab.openerTabId) && tab.id) {
    session.tabIds.add(tab.id);
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (!session || !session.active) return;
  if (session.tabIds.has(tabId) && changeInfo.url && /^https?:/i.test(changeInfo.url)) {
    session.currentUrl = changeInfo.url;
  }
});

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (!isTrackedTab(details.tabId)) return;
    if (!isTrackingUrl(details.url) && session.requests.length >= 4000) return;

    const record = {
      url: details.url,
      method: details.method || "GET",
      postData: decodeRequestBody(details.requestBody),
      status: 200,
      ok: true,
      timestamp: Date.now(),
      page: safePath(session.currentUrl),
    };

    session.requests.push(record);
    requestMap.set(details.requestId, record);
    if (isTrackingUrl(details.url)) {
      session.trackingCount += 1;
    }
  },
  { urls: ["<all_urls>"] },
  ["requestBody"]
);

chrome.webRequest.onCompleted.addListener(
  (details) => {
    const record = requestMap.get(details.requestId);
    if (record) {
      record.status = details.statusCode;
      record.ok = details.statusCode >= 200 && details.statusCode < 400;
      requestMap.delete(details.requestId);
    }
  },
  { urls: ["<all_urls>"] }
);

chrome.webRequest.onErrorOccurred.addListener(
  (details) => {
    const record = requestMap.get(details.requestId);
    if (record) {
      record.status = 0;
      record.ok = false;
      requestMap.delete(details.requestId);
    }
  },
  { urls: ["<all_urls>"] }
);

async function finishAndBuildPayload(discard) {
  if (!session) return null;
  const activeSession = session;
  session = null;
  requestMap.clear();

  if (discard) return null;

  let domData = { url: activeSession.currentUrl, scripts: [], html: "" };
  for (const tabId of activeSession.tabIds) {
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: "SA_COLLECT_DOM" });
      if (res && res.url) {
        domData = res;
        break;
      }
    } catch {}
  }

  return {
    url: domData.url || activeSession.currentUrl,
    requests: activeSession.requests,
    dataLayerEvents: Array.from(activeSession.dataLayerEvents),
    dataLayerExists: activeSession.dataLayerExists,
    dataLayerCount: activeSession.dataLayerCount,
    scripts: domData.scripts || [],
    html: domData.html || "",
    consoleErrors: activeSession.consoleErrors,
  };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;

  if (msg.type === "SA_START_MANUAL") {
    const targetUrl = String(msg.url || "");
    const dashboardTabId = sender.tab ? sender.tab.id : null;
    requestMap.clear();
    session = {
      active: true,
      storeUrl: targetUrl,
      currentUrl: targetUrl,
      dashboardTabId,
      tabIds: new Set(),
      requests: [],
      trackingCount: 0,
      dataLayerEvents: new Set(),
      dataLayerExists: false,
      dataLayerCount: 0,
      consoleErrors: [],
    };

    chrome.tabs.create({ url: targetUrl, active: true }, (tab) => {
      if (tab && tab.id && session) {
        session.tabIds.add(tab.id);
      }
      sendResponse({ ok: true, store: targetUrl });
    });
    return true;
  }

  if (msg.type === "SA_PAGE_SIGNAL") {
    if (!session || !session.active || !sender.tab || !session.tabIds.has(sender.tab.id)) {
      return;
    }
    const p = msg.payload || {};
    if (p.kind === "dl_event" && p.eventName) {
      session.dataLayerExists = true;
      session.dataLayerEvents.add(String(p.eventName));
      if (typeof p.dataLayerCount === "number") {
        session.dataLayerCount = Math.max(session.dataLayerCount, p.dataLayerCount);
      }
    } else if (p.kind === "request_body" && p.url && p.postData) {
      session.requests.push({
        url: String(p.url),
        method: String(p.method || "POST"),
        postData: String(p.postData),
        status: 200,
        ok: true,
        timestamp: Date.now(),
        page: String(p.page || safePath(session.currentUrl)),
      });
      if (isTrackingUrl(String(p.url))) {
        session.trackingCount += 1;
      }
    } else if (p.kind === "console_error" && p.message && session.consoleErrors.length < 30) {
      session.consoleErrors.push(String(p.message));
    }
    return;
  }

  if (msg.type === "SA_GET_STATUS") {
    if (!session) {
      sendResponse({
        active: false,
        currentUrl: "",
        totalRequests: 0,
        capturedEventsCount: 0,
      });
      return;
    }
    sendResponse({
      active: session.active,
      currentUrl: session.currentUrl,
      totalRequests: session.requests.length,
      capturedEventsCount: session.trackingCount + session.dataLayerEvents.size,
      dashboardTabId: session.dashboardTabId,
    });
    return;
  }

  if (msg.type === "SA_FINISH_MANUAL") {
    const dashboardTabId = session ? session.dashboardTabId : null;
    finishAndBuildPayload(Boolean(msg.discard)).then(async (payload) => {
      if (!msg.discard && msg.fromPopup && dashboardTabId && payload) {
        try {
          await chrome.tabs.sendMessage(dashboardTabId, {
            type: "SA_DELIVER_RECORDING",
            payload,
          });
          await chrome.tabs.update(dashboardTabId, { active: true });
        } catch {}
      }
      sendResponse({ ok: true, payload });
    });
    return true;
  }
});

