(function () {
  window.addEventListener("message", function (event) {
    if (event.source !== window || !event.data || typeof event.data !== "object") {
      return;
    }

    var data = event.data;

    if (data.__signalAuditHook) {
      chrome.runtime.sendMessage({
        type: "SA_PAGE_SIGNAL",
        payload: data,
      }).catch(function () {});
      return;
    }

    if (data.type === "SIGNAL_AUDIT_PING") {
      window.postMessage({ type: "SIGNAL_AUDIT_PONG", version: "1.0.0" }, "*");
      return;
    }

    if (data.type === "SIGNAL_AUDIT_START_MANUAL") {
      try {
        chrome.runtime.sendMessage(
          { type: "SA_START_MANUAL", url: data.url },
          function (response) {
            window.postMessage(
              { type: "SIGNAL_AUDIT_START_ACK", response: response || { ok: false } },
              "*"
            );
          }
        );
      } catch {
        window.postMessage({ type: "SIGNAL_AUDIT_START_ACK", response: { ok: false } }, "*");
      }
      return;
    }

    if (data.type === "SIGNAL_AUDIT_GET_STATUS") {
      chrome.runtime.sendMessage({ type: "SA_GET_STATUS" }, function (response) {
        window.postMessage(
          { type: "SIGNAL_AUDIT_STATUS_ACK", response: response || { active: false } },
          "*"
        );
      });
      return;
    }

    if (data.type === "SIGNAL_AUDIT_FINISH_MANUAL") {
      chrome.runtime.sendMessage(
        { type: "SA_FINISH_MANUAL", discard: Boolean(data.discard) },
        function (response) {
          if (!data.discard && response && response.payload) {
            window.postMessage(
              { type: "SIGNAL_AUDIT_RECORDING", payload: response.payload },
              "*"
            );
          } else {
            window.postMessage({ type: "SIGNAL_AUDIT_CANCELLED" }, "*");
          }
        }
      );
    }
  });

  chrome.runtime.onMessage.addListener(function (msg, _sender, sendResponse) {
    if (msg && msg.type === "SA_COLLECT_DOM") {
      var scripts = [];
      var els = document.scripts || [];
      for (var i = 0; i < els.length; i++) {
        if (els[i].src) scripts.push(els[i].src);
      }
      sendResponse({
        url: location.href,
        scripts: scripts,
        html: (document.documentElement.outerHTML || "").slice(0, 150000),
      });
      return true;
    }

    if (msg && msg.type === "SA_DELIVER_RECORDING") {
      window.postMessage(
        { type: "SIGNAL_AUDIT_RECORDING", payload: msg.payload },
        "*"
      );
      sendResponse({ ok: true });
      return true;
    }
  });
})();

