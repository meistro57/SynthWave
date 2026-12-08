"use client";

import { useMemo, useRef, useState } from "react";

import { getMasterEffects } from "@/audio/audioEngine";
import { getMachineEffectChain } from "@/audio/effects/machineEffects";
import { listEffectDefinitions } from "@/audio/effects/registry";
import type { EffectSlotState, EffectType } from "@/audio/effects/types";
import type { MachineType } from "@/audio/machines/types";

const TARGETS: Array<{ id: "master" | MachineType; label: string }> = [
  { id: "master", label: "Master" },
  { id: "subsynth", label: "SubSynth" },
  { id: "pcmsynth", label: "PCMSynth" },
  { id: "beatbox", label: "BeatBox" },
  { id: "fmsynth", label: "FMSynth" },
  { id: "bassline", label: "BassLine" },
];

function storageKey(target: string) {
  return `synthwave.effects.${target}`;
}

function createDefaultSlots(slotCount: number): EffectSlotState[] {
  return Array.from({ length: slotCount }, () => ({ type: null, bypass: true, params: {} }));
}

/**
 * A preset pack carries named effect-rack settings per target (master or a
 * machine). Slots must match the target's chain length exactly, so importing a
 * pack can never leave a half-configured chain behind.
 */
type PresetEntry = {
  name: string;
  target: (typeof TARGETS)[number]["id"];
  description?: string;
  slots: EffectSlotState[];
};

type PresetPack = {
  format: string;
  version: number;
  name?: string;
  presets: PresetEntry[];
};

const PRESET_FORMAT = "synthwave.effectpresets";
const EFFECT_TYPES: EffectType[] = [
  "distortion",
  "filter",
  "delay",
  "reverb",
  "chorus",
  "phaser",
  "compressor",
  "eq",
];

function isEffectSlotState(value: unknown): value is EffectSlotState {
  if (!value || typeof value !== "object") return false;
  const slot = value as Partial<EffectSlotState>;
  if (slot.type !== null && !EFFECT_TYPES.includes(slot.type as EffectType)) return false;
  if (typeof slot.bypass !== "boolean") return false;
  if (!slot.params || typeof slot.params !== "object") return false;
  return Object.values(slot.params).every((param) => typeof param === "number");
}

function parsePresetPack(raw: string): PresetEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  const pack = parsed as Partial<PresetPack>;
  if (!pack || typeof pack !== "object" || !Array.isArray(pack.presets)) {
    throw new Error("No presets found. Expected a SynthWave effect preset pack.");
  }
  const valid = pack.presets.filter(
    (entry): entry is PresetEntry =>
      !!entry &&
      typeof entry.name === "string" &&
      TARGETS.some((target) => target.id === entry.target) &&
      Array.isArray(entry.slots) &&
      entry.slots.every(isEffectSlotState),
  );
  if (valid.length === 0) {
    throw new Error("No usable presets in that file (each needs a name, target and slots).");
  }
  return valid;
}

function loadSlotsForTarget(target: (typeof TARGETS)[number]["id"]) {
  if (typeof window === "undefined") {
    return createDefaultSlots(target === "master" ? 4 : 2);
  }
  const chain = target === "master" ? getMasterEffects() : getMachineEffectChain(target);
  const defaultSlots = createDefaultSlots(chain.slots.length);
  const raw = window.localStorage.getItem(storageKey(target));
  if (!raw) return defaultSlots;
  try {
    const parsed = JSON.parse(raw) as EffectSlotState[];
    if (parsed.length !== chain.slots.length) return defaultSlots;
    parsed.forEach((slot, index) => {
      chain.setSlotEffect(index, slot.type);
      chain.setSlotBypass(index, slot.bypass);
      if (slot.type) {
        chain.updateSlotParams(index, slot.params);
      }
    });
    return parsed;
  } catch {
    return defaultSlots;
  }
}

export function EffectsRack() {
  const [target, setTarget] = useState<(typeof TARGETS)[number]["id"]>("master");
  const [slots, setSlots] = useState<EffectSlotState[]>(() => loadSlotsForTarget("master"));
  const [presets, setPresets] = useState<PresetEntry[]>([]);
  const [presetName, setPresetName] = useState("");
  const [presetMessage, setPresetMessage] = useState<string | null>(null);
  const presetFileRef = useRef<HTMLInputElement | null>(null);

  const effectDefs = useMemo(() => listEffectDefinitions(), []);

  const handleSlotType = (index: number, type: EffectType | null) => {
    const chain = target === "master" ? getMasterEffects() : getMachineEffectChain(target);
    chain.setSlotEffect(index, type);
    setSlots((prev) => {
      const next = [...prev];
      const base = next[index] ?? { type: null, bypass: true, params: {} };
      next[index] = {
        ...base,
        type,
        bypass: type ? false : true,
        params: type
          ? effectDefs.find((def) => def.type === type)?.defaultParams ?? {}
          : {},
      };
      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey(target), JSON.stringify(next));
      }
      return next;
    });
  };

  const handleBypass = (index: number) => {
    const chain = target === "master" ? getMasterEffects() : getMachineEffectChain(target);
    setSlots((prev) => {
      const next = [...prev];
      const slot = next[index];
      if (!slot) return prev;
      const bypass = !slot.bypass;
      next[index] = { ...slot, bypass };
      chain.setSlotBypass(index, bypass);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey(target), JSON.stringify(next));
      }
      return next;
    });
  };

  const handleParamChange = (index: number, key: string, value: number) => {
    const chain = target === "master" ? getMasterEffects() : getMachineEffectChain(target);
    setSlots((prev) => {
      const next = [...prev];
      const slot = next[index];
      if (!slot) return prev;
      const params = { ...slot.params, [key]: value };
      next[index] = { ...slot, params };
      chain.updateSlotParams(index, { [key]: value });
      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey(target), JSON.stringify(next));
      }
      return next;
    });
  };

  /** Push a preset's slots into the live chain and persist them. */
  const applySlots = (nextTarget: (typeof TARGETS)[number]["id"], nextSlots: EffectSlotState[]) => {
    const chain = nextTarget === "master" ? getMasterEffects() : getMachineEffectChain(nextTarget);
    if (nextSlots.length !== chain.slots.length) {
      return false;
    }
    nextSlots.forEach((slot, index) => {
      chain.setSlotEffect(index, slot.type);
      chain.setSlotBypass(index, slot.bypass);
      if (slot.type) chain.updateSlotParams(index, slot.params);
    });
    if (typeof window !== "undefined") {
      window.localStorage.setItem(storageKey(nextTarget), JSON.stringify(nextSlots));
    }
    setTarget(nextTarget);
    setSlots(nextSlots);
    return true;
  };

  const handleImportPresets = async (file: File) => {
    try {
      const entries = parsePresetPack(await file.text());
      setPresets(entries);
      setPresetMessage(`Loaded ${entries.length} preset${entries.length === 1 ? "" : "s"}.`);
    } catch (error) {
      setPresets([]);
      setPresetMessage(error instanceof Error ? error.message : "Could not read that preset pack.");
    }
  };

  const handleApplyPreset = () => {
    const preset = presets.find((entry) => entry.name === presetName);
    if (!preset) return;
    const applied = applySlots(preset.target, preset.slots);
    const label = TARGETS.find((entry) => entry.id === preset.target)?.label ?? preset.target;
    setPresetMessage(
      applied
        ? `Applied "${preset.name}" to ${label}.`
        : `"${preset.name}" has ${preset.slots.length} slots but ${label} expects a different count.`,
    );
  };

  const handleSavePreset = () => {
    if (!presetName.trim()) {
      setPresetMessage("Give the preset a name first.");
      return;
    }
    const entry: PresetEntry = { name: presetName.trim(), target, slots };
    setPresets((prev) => {
      const without = prev.filter((item) => !(item.name === entry.name && item.target === entry.target));
      return [...without, entry];
    });
    setPresetMessage(`Captured "${entry.name}" from ${target}.`);
  };

  const handleExportPresets = () => {
    if (presets.length === 0) {
      setPresetMessage("There is nothing to export yet.");
      return;
    }
    const pack: PresetPack = {
      format: PRESET_FORMAT,
      version: 1,
      name: "SynthWave Effect Presets",
      presets,
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "synthwave-effect-presets.json";
    link.click();
    URL.revokeObjectURL(url);
    setPresetMessage(`Exported ${presets.length} preset${presets.length === 1 ? "" : "s"}.`);
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-lg">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Effects Rack</p>
            <h2 className="text-xl font-semibold text-slate-100">Serial Effects</h2>
          </div>
          <select
            value={target}
            onChange={(event) => {
              const nextTarget = event.target.value as typeof target;
              setTarget(nextTarget);
              setSlots(loadSlotsForTarget(nextTarget));
            }}
            className="rounded-full border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-semibold text-slate-200"
          >
            {TARGETS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">
            Presets
          </span>
          <input
            value={presetName}
            onChange={(event) => setPresetName(event.target.value)}
            placeholder="Preset name"
            aria-label="Preset name"
            className="min-w-[8rem] flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
          />
          <button
            type="button"
            onClick={handleSavePreset}
            className="rounded-full border border-slate-700 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-200 transition hover:border-emerald-400"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => presetFileRef.current?.click()}
            className="rounded-full border border-slate-700 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-200 transition hover:border-cyan-400"
          >
            Import Presets
          </button>
          <button
            type="button"
            onClick={handleExportPresets}
            className="rounded-full border border-slate-700 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-200 transition hover:border-amber-400"
          >
            Export Presets
          </button>
          <input
            ref={presetFileRef}
            type="file"
            accept="application/json,.json"
            aria-label="Preset pack file"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleImportPresets(file);
              event.target.value = "";
            }}
          />
          <select
            value={presetName && presets.some((p) => p.name === presetName) ? presetName : ""}
            onChange={(event) => setPresetName(event.target.value)}
            aria-label="Load preset"
            className="rounded-full border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="">{presets.length ? "Pick a preset" : "No presets loaded"}</option>
            {presets.map((preset) => (
              <option key={`${preset.target}-${preset.name}`} value={preset.name}>
                {preset.name} ({preset.target})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleApplyPreset}
            disabled={!presets.some((p) => p.name === presetName)}
            className="rounded-full border border-slate-700 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-200 transition hover:border-violet-400 disabled:opacity-40"
          >
            Apply
          </button>
          {presetMessage && (
            <p className="w-full text-xs text-slate-400" role="status">
              {presetMessage}
            </p>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {slots.map((slot, index) => {
            const definition = slot.type ? effectDefs.find((def) => def.type === slot.type) : null;
            return (
              <div key={`slot-${index}`} className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Slot {index + 1}</p>
                  <button
                    type="button"
                    onClick={() => handleBypass(index)}
                    className={
                      "rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] transition " +
                      (slot.bypass
                        ? "border-slate-700 text-slate-400"
                        : "border-cyan-400 text-cyan-200")
                    }
                    disabled={!slot.type}
                  >
                    {slot.bypass ? "Bypassed" : "Active"}
                  </button>
                </div>
                <select
                  value={slot.type ?? ""}
                  onChange={(event) =>
                    handleSlotType(index, (event.target.value || null) as EffectType | null)
                  }
                  className="mt-3 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                >
                  <option value="">Empty</option>
                  {effectDefs.map((def) => (
                    <option key={def.type} value={def.type}>
                      {def.label}
                    </option>
                  ))}
                </select>

                {definition && (
                  <div className="mt-4 grid gap-3">
                    {definition.params.map((param) => (
                      <label key={param.key} className="space-y-2 text-xs text-slate-500">
                        {param.label}
                        <input
                          type="range"
                          min={param.min}
                          max={param.max}
                          step={param.step}
                          value={slot.params[param.key] ?? definition.defaultParams[param.key]}
                          onChange={(event) =>
                            handleParamChange(index, param.key, Number(event.target.value))
                          }
                          className="w-full"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
