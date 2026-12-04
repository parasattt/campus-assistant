import type { Route } from "@sdu/shared";
import type { BrowserState, DomHelpers } from "../state/types";
type SpeechState = "idle" | "starting" | "playing" | "paused";
export function createSpeech({
  S,
  $$,
  t,
  esc,
  ico,
}: Pick<DomHelpers, "$$" | "t" | "esc" | "ico"> & { S: BrowserState }) {
  function speechEngine() {
    try {
      return typeof window.SpeechSynthesisUtterance === "function" &&
        window.speechSynthesis &&
        typeof window.speechSynthesis.speak === "function"
        ? window.speechSynthesis
        : null;
    } catch (error) {
      console.warn("Speech synthesis unavailable", error);
      return null;
    }
  }
  const speech: {
    engine: SpeechSynthesis | null;
    state: SpeechState;
    utterance: SpeechSynthesisUtterance | null;
    serial: number;
    routeKey: string | null;
    error: string | null;
    quietUntil: number;
  } = {
    engine: speechEngine(),
    state: "idle",
    utterance: null,
    serial: 0,
    routeKey: null,
    error: null,
    quietUntil: 0,
  };
  const SPEECH_LANG = { en: "en-US", ru: "ru-RU", kk: "kk-KZ" };
  function speechVoice() {
    if (!speech.engine) return { voice: null, missing: false };
    let voices: SpeechSynthesisVoice[] = [];
    try {
      voices =
        typeof speech.engine.getVoices === "function"
          ? speech.engine.getVoices() || []
          : [];
    } catch (error) {
      console.warn("Speech synthesis operation failed", error);
    }
    const lang = SPEECH_LANG[S.lang] || SPEECH_LANG.en,
      base = lang.toLowerCase().split("-")[0];
    const matches = voices.filter(
      (v) =>
        String(v.lang || "")
          .toLowerCase()
          .replace("_", "-")
          .split("-")[0] === base && v.localService !== false,
    );
    matches.sort((a, b) => {
      const score = (v: SpeechSynthesisVoice) =>
        (v.localService === true ? 4 : 0) +
        (String(v.lang || "")
          .toLowerCase()
          .replace("_", "-") === lang.toLowerCase()
          ? 2
          : 0) +
        (v.default ? 1 : 0);
      return score(b) - score(a);
    });
    return {
      voice: matches[0] || null,
      missing: voices.length > 0 && !matches.length,
    };
  }
  function speechControlsHTML() {
    return `<div class="speech-controls" role="group" aria-label="${esc(t("speech_group"))}"><div class="acts"><button type="button" class="btn sm" data-act="speech-play">${ico("volume")}${esc(t("speech_play"))}</button><button type="button" class="btn sm" data-act="speech-pause" disabled>${ico("pause")}${esc(t("speech_pause"))}</button><button type="button" class="btn sm" data-act="speech-stop" disabled>${ico("stop")}${esc(t("speech_stop"))}</button></div><div class="speech-status" role="status" aria-live="polite"></div></div>`;
  }
  function syncSpeechControls() {
    const R = S.routeRes,
      hasSteps = !!(R && !R.same && Array.isArray(R.steps) && R.steps.length),
      available = speechVoice();
    if (speech.error === "speech_voice_missing" && !available.missing)
      speech.error = null;
    const active = ["starting", "playing", "paused"].includes(speech.state);
    const status = !speech.engine
      ? "speech_unsupported"
      : speech.error ||
        (!hasSteps
          ? "speech_empty"
          : available.missing
            ? "speech_voice_missing"
            : speech.state === "starting"
              ? "speech_starting"
              : speech.state === "playing"
                ? "speech_playing"
                : speech.state === "paused"
                  ? "speech_paused"
                  : "speech_ready");
    $$(".speech-controls").forEach((group) => {
      const play = group.querySelector<HTMLButtonElement>(
          '[data-act="speech-play"]',
        )!,
        pause = group.querySelector<HTMLButtonElement>(
          '[data-act="speech-pause"]',
        )!,
        stop = group.querySelector<HTMLButtonElement>(
          '[data-act="speech-stop"]',
        )!,
        message = group.querySelector<HTMLElement>(".speech-status")!;
      play.disabled = !speech.engine || !hasSteps || available.missing;
      play.innerHTML =
        ico("volume") + esc(t(active ? "speech_restart" : "speech_play"));
      pause.disabled =
        !speech.engine || !["playing", "paused"].includes(speech.state);
      pause.innerHTML =
        ico(speech.state === "paused" ? "play" : "pause") +
        esc(t(speech.state === "paused" ? "speech_resume" : "speech_pause"));
      stop.disabled = !speech.engine || !active;
      message.textContent = t(status);
      message.dataset.error = String(
        [
          "speech_unsupported",
          "speech_voice_missing",
          "speech_error",
          "speech_empty",
        ].includes(status),
      );
    });
  }
  function stopSpeech() {
    const active =
        !!speech.utterance ||
        ["starting", "playing", "paused"].includes(speech.state),
      wasPaused = speech.state === "paused";
    speech.serial++;
    speech.utterance = null;
    speech.state = "idle";
    speech.error = null;
    if (active && speech.engine)
      try {
        speech.quietUntil = Date.now() + 250;
        speech.engine.cancel();
        if (wasPaused && typeof speech.engine.resume === "function")
          speech.engine.resume();
      } catch (error) {
        console.warn("Speech synthesis operation failed", error);
      }
    syncSpeechControls();
  }
  function setSpeechRoute(R: Route | null) {
    const key =
      R && !R.same && Array.isArray(R.steps) && R.steps.length
        ? JSON.stringify([S.lang, R.from.id, R.to.id, R.steps])
        : null;
    if (key !== speech.routeKey) {
      stopSpeech();
      speech.routeKey = key;
    }
  }
  function playSpeech() {
    const R = S.routeRes,
      engine = speech.engine;
    if (!engine) {
      syncSpeechControls();
      return;
    }
    if (!R || R.same || !Array.isArray(R.steps) || !R.steps.length) {
      speech.error = "speech_empty";
      syncSpeechControls();
      return;
    }
    const available = speechVoice();
    if (available.missing) {
      speech.error = "speech_voice_missing";
      syncSpeechControls();
      return;
    }
    const wasPaused = speech.state === "paused" || engine.paused === true,
      active = !!speech.utterance || engine.speaking || engine.pending,
      serial = ++speech.serial;
    try {
      if (active) {
        speech.quietUntil = Date.now() + 250;
        engine.cancel();
      }
      if (wasPaused && typeof engine.resume === "function") engine.resume();
      const u = new window.SpeechSynthesisUtterance(R.steps.join(" "));
      u.lang = SPEECH_LANG[S.lang] || SPEECH_LANG.en;
      if (available.voice) u.voice = available.voice;
      u.onstart = () => {
        if (serial !== speech.serial) return;
        speech.state = "playing";
        syncSpeechControls();
      };
      u.onpause = () => {
        if (serial !== speech.serial) return;
        speech.state = "paused";
        syncSpeechControls();
      };
      u.onresume = () => {
        if (serial !== speech.serial) return;
        speech.state = "playing";
        syncSpeechControls();
      };
      u.onend = () => {
        if (serial !== speech.serial) return;
        const neverStarted = speech.state === "starting";
        speech.utterance = null;
        speech.state = "idle";
        speech.error = neverStarted ? "speech_error" : null;
        syncSpeechControls();
      };
      u.onerror = () => {
        if (serial !== speech.serial) return;
        speech.utterance = null;
        speech.state = "idle";
        speech.error = "speech_error";
        syncSpeechControls();
      };
      speech.utterance = u;
      speech.state = "starting";
      speech.error = null;
      syncSpeechControls();
      const begin = () => {
        if (serial !== speech.serial) return;
        try {
          engine.speak(u);
        } catch {
          if (serial === speech.serial) {
            speech.utterance = null;
            speech.state = "idle";
            speech.error = "speech_error";
            syncSpeechControls();
          }
        }
      };
      const wait = Math.max(0, speech.quietUntil - Date.now());
      if (wait) setTimeout(begin, wait);
      else begin();
    } catch {
      if (serial === speech.serial) {
        speech.utterance = null;
        speech.state = "idle";
        speech.error = "speech_error";
        syncSpeechControls();
      }
    }
  }
  function pauseSpeech() {
    if (!speech.engine) return;
    try {
      if (speech.state === "playing") {
        speech.engine.pause();
        speech.state = "paused";
      } else if (speech.state === "paused") {
        speech.engine.resume();
        speech.state = "playing";
      }
      syncSpeechControls();
    } catch {
      stopSpeech();
      speech.error = "speech_error";
      syncSpeechControls();
    }
  }
  if (speech.engine && typeof speech.engine.addEventListener === "function")
    speech.engine.addEventListener("voiceschanged", syncSpeechControls);
  return {
    speech,
    speechControlsHTML,
    syncSpeechControls,
    stopSpeech,
    setSpeechRoute,
    playSpeech,
    pauseSpeech,
  };
}
