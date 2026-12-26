const STORAGE_KEY = "displayMode";
const DEFAULT_MODE = "always";

function initSettingsUi() {
  const statusEl = document.getElementById("status");
  const radios = document.querySelectorAll('input[name="displayMode"]');

  function setStatus(message) {
    if (!statusEl) return;
    statusEl.textContent = message;
    if (!message) return;
    window.clearTimeout(setStatus._timer);
    setStatus._timer = window.setTimeout(() => {
      statusEl.textContent = "";
    }, 1500);
  }

  function selectMode(mode) {
    const value = mode === "always" ? "always" : "hover";
    radios.forEach((radio) => {
      radio.checked = radio.value === value;
    });
  }

  chrome.storage.sync.get({ [STORAGE_KEY]: DEFAULT_MODE }, (result) => {
    selectMode(result[STORAGE_KEY] || DEFAULT_MODE);
  });

  radios.forEach((radio) => {
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      chrome.storage.sync.set({ [STORAGE_KEY]: radio.value }, () => {
        if (chrome.runtime.lastError) {
          setStatus("Could not save setting.");
          return;
        }
        setStatus("Saved.");
      });
    });
  });
}

document.addEventListener("DOMContentLoaded", initSettingsUi);
