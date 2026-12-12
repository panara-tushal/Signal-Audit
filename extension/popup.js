const descEl = document.getElementById("desc");
const statEl = document.getElementById("stat");
const finishBtn = document.getElementById("finish");

function refreshStatus() {
  chrome.runtime.sendMessage({ type: "SA_GET_STATUS" }, (res) => {
    if (!res || !res.active) {
      descEl.textContent = "Start a Manual test from the Signal Audit dashboard to begin recording.";
      statEl.style.display = "none";
      finishBtn.disabled = true;
      return;
    }
    descEl.textContent = "Recording live store events and tracking requests.";
    statEl.style.display = "block";
    statEl.textContent = `${res.capturedEventsCount || 0} events · ${res.totalRequests || 0} requests`;
    finishBtn.disabled = false;
  });
}

finishBtn.addEventListener("click", () => {
  finishBtn.disabled = true;
  finishBtn.textContent = "Sending to Signal Audit...";
  chrome.runtime.sendMessage({ type: "SA_FINISH_MANUAL", fromPopup: true }, () => {
    window.close();
  });
});

refreshStatus();
setInterval(refreshStatus, 1500);

