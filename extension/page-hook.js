(function () {
  if (window.__signalAuditPageHooked) return;
  window.__signalAuditPageHooked = true;

  var emitEvent = function (name, count) {
    if (!name || typeof name !== "string") return;
    window.postMessage(
      {
        __signalAuditHook: true,
        kind: "dl_event",
        eventName: name,
        dataLayerCount: count,
      },
      "*"
    );
  };

  var readItem = function (item, count) {
    if (!item || typeof item !== "object") return;
    if (item[0] === "event" && typeof item[1] === "string") {
      emitEvent(item[1], count);
    } else if (typeof item.event === "string") {
      emitEvent(item.event, count);
    }
  };

  var wrapDataLayer = function () {
    var dl = window.dataLayer;
    if (Array.isArray(dl) && !dl.__saHooked) {
      dl.__saHooked = true;
      for (var i = 0; i < dl.length; i++) {
        readItem(dl[i], dl.length);
      }
      var origPush = dl.push;
      dl.push = function () {
        var res = origPush.apply(this, arguments);
        for (var j = 0; j < arguments.length; j++) {
          readItem(arguments[j], dl.length);
        }
        return res;
      };
    }
  };

  wrapDataLayer();
  setInterval(wrapDataLayer, 400);

  if (navigator.sendBeacon) {
    var origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      try {
        var postData =
          typeof data === "string"
            ? data
            : data instanceof URLSearchParams
              ? data.toString()
              : undefined;
        if (postData && typeof url === "string") {
          window.postMessage(
            {
              __signalAuditHook: true,
              kind: "request_body",
              url: url,
              method: "POST",
              postData: postData,
              page: location.pathname || "/",
            },
            "*"
          );
        }
      } catch {}
      return origBeacon(url, data);
    };
  }

  window.addEventListener("error", function (ev) {
    if (ev && ev.message) {
      window.postMessage(
        {
          __signalAuditHook: true,
          kind: "console_error",
          message: String(ev.message),
        },
        "*"
      );
    }
  });
})();

