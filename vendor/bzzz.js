// bzzz 0.1.1 by Pavle Lucic, MIT (see vendor/LICENSE-bzzz.txt). https://github.com/pavlito/bzzz
// Unmodified dist/index.js, wrapped to expose window.bzzz without a bundler.
(function () {
var module = { exports: {} };
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  createHaptics: () => createHaptics,
  defaultPatterns: () => defaultPatterns,
  dispose: () => dispose,
  getCapabilities: () => getCapabilityState,
  haptics: () => haptics,
  isEnabled: () => isEnabled,
  setEnabled: () => setEnabled
});
module.exports = __toCommonJS(index_exports);

// src/capabilities.ts
function getAudioContextConstructor() {
  const runtime = globalThis;
  return runtime.AudioContext ?? runtime.webkitAudioContext;
}
function isIOS() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  if (navigator.maxTouchPoints > 1) {
    if (navigator.platform === "MacIntel") return true;
    const uad = navigator.userAgentData;
    if (uad?.platform === "macOS") return true;
  }
  return false;
}
function hasVibrationHardware() {
  if (typeof navigator === "undefined") return false;
  if (typeof navigator.vibrate !== "function") return false;
  if (typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches) {
    return true;
  }
  return false;
}
function prefersReducedMotion() {
  if (typeof matchMedia === "undefined") return false;
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function getCapabilityState() {
  return {
    haptics: hasVibrationHardware(),
    audio: Boolean(getAudioContextConstructor()),
    ios: isIOS(),
    reducedMotion: prefersReducedMotion()
  };
}

// src/patterns.ts
var defaultPatterns = {
  selection: [
    { type: "pulse", duration: 8, intensity: 0.4 },
    { type: "gap", duration: 12 },
    { type: "pulse", duration: 10, intensity: 0.6 }
  ],
  success: [
    { type: "pulse", duration: 15, intensity: 0.4 },
    { type: "gap", duration: 40 },
    { type: "pulse", duration: 25, intensity: 0.7 },
    { type: "gap", duration: 60 },
    { type: "pulse", duration: 35, intensity: 1 }
  ],
  error: [
    { type: "pulse", duration: 30, intensity: 0.7 },
    { type: "gap", duration: 30 },
    { type: "pulse", duration: 30, intensity: 0.7 },
    { type: "gap", duration: 30 },
    { type: "pulse", duration: 35, intensity: 0.9 },
    { type: "gap", duration: 30 },
    { type: "pulse", duration: 40, intensity: 1 }
  ],
  toggle: [
    { type: "pulse", duration: 12, intensity: 0.5 },
    { type: "gap", duration: 24 },
    { type: "pulse", duration: 18, intensity: 0.8 },
    { type: "gap", duration: 24 },
    { type: "pulse", duration: 12, intensity: 0.5 }
  ],
  snap: [
    { type: "pulse", duration: 8, intensity: 0.3 },
    { type: "gap", duration: 8 },
    { type: "pulse", duration: 10, intensity: 0.5 },
    { type: "gap", duration: 8 },
    { type: "pulse", duration: 12, intensity: 0.7 },
    { type: "gap", duration: 8 },
    { type: "pulse", duration: 14, intensity: 0.9 },
    { type: "gap", duration: 8 },
    { type: "pulse", duration: 16, intensity: 1 }
  ]
};
for (const pattern of Object.values(defaultPatterns)) {
  Object.freeze(pattern);
  for (const block of pattern) {
    Object.freeze(block);
  }
}
Object.freeze(defaultPatterns);
function clonePattern(pattern) {
  return pattern.map((block) => ({ ...block }));
}

// src/audio.ts
var CLICK_DURATION = 5e-3;
var CLICK_GAIN = 0.3;
var FILTER_FREQ = 2200;
var FILTER_Q = 3;
var engine = null;
function getAudioEngine() {
  if (engine) return engine;
  try {
    let createClickBuffer2 = function() {
      const buffer = ctx.createBuffer(1, bufferLength, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        const envelope = (1 - t) * (1 - t);
        data[i] = (Math.random() * 2 - 1) * envelope;
      }
      return buffer;
    }, playTap2 = function(startTime, intensity = 1) {
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => void 0);
      }
      const level = Math.max(0, Math.min(1, intensity));
      if (level === 0) return;
      const buffer = createClickBuffer2();
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(
        FILTER_FREQ + (Math.random() - 0.5) * 400,
        startTime
      );
      filter.Q.setValueAtTime(FILTER_Q, startTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(CLICK_GAIN * level, startTime);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(startTime);
      source.stop(startTime + CLICK_DURATION);
    };
    var createClickBuffer = createClickBuffer2, playTap = playTap2;
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    const bufferLength = Math.ceil(CLICK_DURATION * ctx.sampleRate);
    engine = { playTap: playTap2, context: ctx };
    return engine;
  } catch {
    return null;
  }
}
function resetAudioEngine() {
  if (engine) {
    try {
      engine.context.close().catch(() => {
      });
    } catch {
    }
  }
  engine = null;
}

// src/safari-haptics.ts
var TAP_INTERVAL = 26;
var label = null;
function ensureDOM() {
  if (label) return;
  if (typeof document === "undefined") return;
  label = document.createElement("label");
  label.ariaHidden = "true";
  Object.assign(label.style, {
    position: "fixed",
    left: "-9999px",
    top: "-9999px",
    opacity: "0.01",
    pointerEvents: "none"
  });
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.ariaHidden = "true";
  input.tabIndex = -1;
  label.appendChild(input);
  document.body.appendChild(label);
}
function triggerSafariHaptic() {
  if (typeof document === "undefined") return;
  ensureDOM();
  label?.click();
}
var pendingTimers = [];
function playSafariPattern(pattern) {
  for (const id of pendingTimers) clearTimeout(id);
  pendingTimers = [];
  let cursorMs = 0;
  const pulseTimes = [];
  for (const block of pattern) {
    if (block.type === "pulse" && block.duration >= 5) {
      pulseTimes.push(cursorMs);
    }
    cursorMs += block.duration;
  }
  if (pulseTimes.length === 0) return;
  triggerSafariHaptic();
  for (let i = 1; i < pulseTimes.length; i++) {
    const delay = Math.max(pulseTimes[i] - pulseTimes[0], i * TAP_INTERVAL);
    pendingTimers.push(setTimeout(() => triggerSafariHaptic(), delay));
  }
}
function destroySafariHaptic() {
  for (const id of pendingTimers) clearTimeout(id);
  pendingTimers = [];
  if (label?.parentNode) label.parentNode.removeChild(label);
  label = null;
}

// src/playback.ts
var PWM_CYCLE = 20;
function modulateVibration(duration, intensity) {
  if (intensity >= 1) return [duration];
  if (intensity <= 0) return [];
  if (duration <= PWM_CYCLE) return [duration];
  const onTime = Math.max(1, Math.round(PWM_CYCLE * intensity));
  const offTime = PWM_CYCLE - onTime;
  const result = [];
  let remaining = duration;
  while (remaining >= PWM_CYCLE) {
    result.push(onTime, offTime);
    remaining -= PWM_CYCLE;
  }
  if (remaining > 0) {
    const remainOn = Math.min(remaining, onTime);
    result.push(remainOn);
    const remainOff = remaining - remainOn;
    if (remainOff > 0) {
      result.push(remainOff);
    }
  }
  return result;
}
function toVibrationPattern(pattern) {
  const result = [];
  for (const block of pattern) {
    if (block.type === "pulse") {
      const intensity = block.intensity ?? 1;
      const modulated = modulateVibration(block.duration, intensity);
      if (modulated.length > 0) {
        if (result.length > 0 && result.length % 2 === 1) {
          result.push(0, ...modulated);
        } else {
          result.push(...modulated);
        }
      }
    } else if (block.type === "gap") {
      if (result.length === 0) continue;
      if (result.length % 2 === 0) {
        result[result.length - 1] += block.duration;
      } else {
        result.push(block.duration);
      }
    }
  }
  return result;
}
function playAudioClicks(pattern) {
  const engine2 = getAudioEngine();
  if (!engine2) return false;
  const startTime = engine2.context.currentTime + 0.01;
  let cursorMs = 0;
  let scheduled = false;
  for (const block of pattern) {
    if (block.type === "pulse" && block.duration >= 5) {
      engine2.playTap(startTime + cursorMs / 1e3, block.intensity ?? 1);
      scheduled = true;
    }
    cursorMs += block.duration;
  }
  return scheduled;
}
function validatePattern(pattern) {
  return pattern.map((b) => {
    const duration = Math.max(0, Number.isFinite(b.duration) ? b.duration : 0);
    if (b.type === "pulse") {
      return {
        type: "pulse",
        duration,
        intensity: b.intensity != null ? Math.max(0, Math.min(1, b.intensity)) : void 0
      };
    }
    return { type: "gap", duration };
  });
}
function shouldPlayHaptics(output) {
  return output === "auto" || output === "haptics" || output === "both";
}
function shouldPlayAudio(output, hapticsSucceeded) {
  if (output === "audio" || output === "both") return true;
  if (output === "auto" && !hapticsSucceeded) return true;
  return false;
}
function playPattern(pattern, options) {
  const capabilities = getCapabilityState();
  const output = options?.output ?? "auto";
  if (capabilities.reducedMotion || options?.enabled === false) {
    return { mode: "none", haptics: false, audio: false };
  }
  const validated = validatePattern(pattern);
  const hasPulse = validated.some((b) => b.type === "pulse" && b.duration >= 5);
  let hapticsPlayed = false;
  let audioPlayed = false;
  if (shouldPlayHaptics(output) && hasPulse) {
    if (capabilities.ios) {
      playSafariPattern(validated);
      hapticsPlayed = true;
    } else {
      const vibrationPattern = toVibrationPattern(validated);
      if (vibrationPattern.length > 0 && capabilities.haptics && navigator.vibrate(vibrationPattern)) {
        hapticsPlayed = true;
      }
    }
  }
  if (shouldPlayAudio(output, hapticsPlayed) && capabilities.audio) {
    try {
      audioPlayed = playAudioClicks(validated);
    } catch {
    }
  }
  const mode = hapticsPlayed ? "haptics" : audioPlayed ? "audio" : "none";
  return { mode, haptics: hapticsPlayed, audio: audioPlayed };
}

// src/runtime.ts
var VALID_OUTPUTS = /* @__PURE__ */ new Set(["auto", "haptics", "audio", "both"]);
function validateOutput(mode) {
  if (!VALID_OUTPUTS.has(mode)) {
    throw new Error(`Invalid output mode: ${mode}. Expected one of: ${[...VALID_OUTPUTS].join(", ")}`);
  }
}
function createRegistry(overrides) {
  const registry = /* @__PURE__ */ new Map();
  for (const [name, pattern] of Object.entries(defaultPatterns)) {
    registry.set(name, clonePattern(pattern));
  }
  if (overrides) {
    for (const [name, pattern] of Object.entries(overrides)) {
      registry.set(name, clonePattern(pattern));
    }
  }
  return registry;
}
function resolvePattern(registry, nameOrPattern) {
  if (typeof nameOrPattern !== "string") {
    return clonePattern(nameOrPattern);
  }
  const pattern = registry.get(nameOrPattern);
  if (!pattern) {
    throw new Error(`Unknown haptics pattern: ${nameOrPattern}`);
  }
  return clonePattern(pattern);
}
var singletonEnabled = true;
var singletonOutput = "auto";
function playNamedPattern(name) {
  return playPattern(clonePattern(defaultPatterns[name]), {
    enabled: singletonEnabled,
    output: singletonOutput
  });
}
var haptics = {
  selection: () => playNamedPattern("selection"),
  success: () => playNamedPattern("success"),
  error: () => playNamedPattern("error"),
  toggle: () => playNamedPattern("toggle"),
  snap: () => playNamedPattern("snap"),
  play: (pattern) => playPattern(clonePattern(pattern), {
    enabled: singletonEnabled,
    output: singletonOutput
  }),
  getCapabilities: () => getCapabilityState(),
  setEnabled: (enabled) => {
    singletonEnabled = enabled;
  },
  isEnabled: () => singletonEnabled,
  setOutput: (mode) => {
    validateOutput(mode);
    singletonOutput = mode;
  },
  getOutput: () => singletonOutput,
  dispose: () => {
    resetAudioEngine();
    destroySafariHaptic();
  }
};
function createHaptics(options = {}) {
  const registry = createRegistry(options.patterns);
  let enabled = true;
  let output = options.output ?? "auto";
  if (options.output) validateOutput(options.output);
  return {
    play: (nameOrPattern) => playPattern(resolvePattern(registry, nameOrPattern), { enabled, output }),
    register: (name, pattern) => {
      registry.set(name, clonePattern(pattern));
    },
    getCapabilities: () => getCapabilityState(),
    setEnabled: (value) => {
      enabled = value;
    },
    isEnabled: () => enabled,
    setOutput: (mode) => {
      validateOutput(mode);
      output = mode;
    },
    getOutput: () => output,
    dispose: () => {
      resetAudioEngine();
      destroySafariHaptic();
    }
  };
}
function dispose() {
  resetAudioEngine();
  destroySafariHaptic();
}
function setEnabled(enabled) {
  haptics.setEnabled(enabled);
}
function isEnabled() {
  return haptics.isEnabled();
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createHaptics,
  defaultPatterns,
  dispose,
  getCapabilities,
  haptics,
  isEnabled,
  setEnabled
});

window.bzzz = module.exports;
})();
