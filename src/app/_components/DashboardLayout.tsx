"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Responsive, WidthProvider, type Layout, type Layouts } from "react-grid-layout";

import { AudioTest } from "./AudioTest";
import { EffectsRack } from "./EffectsRack";
import { MachineRack } from "./MachineRack";
import { MasterMeter } from "./MasterMeter";
import { MasterSection } from "./MasterSection";
import { MixerDesk } from "./MixerDesk";
import { SongArranger } from "./SongArranger";
import { PianoRoll } from "./PianoRoll";
import { StepSequencer } from "./StepSequencer";
import { TempoDisplay } from "./TempoDisplay";
import { TransportControls } from "./TransportControls";
import { ISSUES_URL, SYNTHWAVE_VERSION } from "@/lib/version";
import { CHANGELOG } from "@/lib/changelog";

const ResponsiveGridLayout = WidthProvider(Responsive);

const LAYOUT_STORAGE_KEY = "synthwave.layout.v1";
const GRID_ROW_HEIGHT = 24;
const GRID_MARGIN: [number, number] = [24, 24];

const CARD_IDS = [
  "audioTest",
  "transport",
  "masterMeter",
  "machineRack",
  "stepSequencer",
  "pianoRoll",
  "songArranger",
  "effectsRack",
  "mixerDesk",
  "masterSection",
] as const;

type CardId = (typeof CARD_IDS)[number];

type CardDefinition = {
  id: CardId;
  title: string;
  component: React.ReactElement;
};

const CARD_DEFINITIONS: CardDefinition[] = [
  { id: "audioTest", title: "Engine Smoke Test", component: <AudioTest /> },
  { id: "transport", title: "Transport", component: <TransportControls /> },
  { id: "masterMeter", title: "Master Meter", component: <MasterMeter /> },
  { id: "machineRack", title: "Machine Rack", component: <MachineRack /> },
  { id: "stepSequencer", title: "Step Sequencer", component: <StepSequencer /> },
  { id: "pianoRoll", title: "Piano Roll", component: <PianoRoll /> },
  { id: "songArranger", title: "Song Arranger", component: <SongArranger /> },
  { id: "effectsRack", title: "Effects Rack", component: <EffectsRack /> },
  { id: "mixerDesk", title: "Mixer Desk", component: <MixerDesk /> },
  { id: "masterSection", title: "Master Section", component: <MasterSection /> },
];

function buildStackedLayout(cols: number): Layout[] {
  let cursorY = 0;
  return CARD_IDS.map((id) => {
    const height = id === "stepSequencer" ? 24 : id === "songArranger" ? 16 : 14;
    const entry: Layout = {
      i: id,
      x: 0,
      y: cursorY,
      w: cols,
      h: height,
      minW: Math.min(cols, id === "stepSequencer" ? 4 : 3),
      minH: id === "stepSequencer" ? 16 : id === "songArranger" ? 10 : 8,
    };
    cursorY += height;
    return entry;
  });
}

const DEFAULT_LAYOUTS: Layouts = {
  xl: [
    { i: "masterSection", x: 0, y: 0, w: 12, h: 20, minW: 6, minH: 14 },
    { i: "audioTest", x: 0, y: 20, w: 6, h: 12, minW: 3, minH: 8 },
    { i: "transport", x: 6, y: 20, w: 6, h: 12, minW: 3, minH: 8 },
    { i: "masterMeter", x: 0, y: 32, w: 6, h: 12, minW: 3, minH: 8 },
    { i: "machineRack", x: 6, y: 32, w: 6, h: 24, minW: 3, minH: 14 },
    { i: "stepSequencer", x: 0, y: 56, w: 12, h: 32, minW: 6, minH: 24 },
    { i: "songArranger", x: 0, y: 88, w: 12, h: 16, minW: 6, minH: 10 },
    { i: "effectsRack", x: 0, y: 104, w: 6, h: 16, minW: 3, minH: 10 },
    { i: "mixerDesk", x: 6, y: 104, w: 6, h: 18, minW: 3, minH: 12 },
  ],
  lg: [
    { i: "masterSection", x: 0, y: 0, w: 12, h: 20, minW: 6, minH: 14 },
    { i: "audioTest", x: 0, y: 20, w: 6, h: 12, minW: 3, minH: 8 },
    { i: "transport", x: 6, y: 20, w: 6, h: 12, minW: 3, minH: 8 },
    { i: "masterMeter", x: 0, y: 32, w: 6, h: 12, minW: 3, minH: 8 },
    { i: "machineRack", x: 6, y: 32, w: 6, h: 24, minW: 3, minH: 14 },
    { i: "stepSequencer", x: 0, y: 56, w: 12, h: 32, minW: 6, minH: 24 },
    { i: "songArranger", x: 0, y: 88, w: 12, h: 16, minW: 6, minH: 10 },
    { i: "effectsRack", x: 0, y: 104, w: 6, h: 16, minW: 3, minH: 10 },
    { i: "mixerDesk", x: 6, y: 104, w: 6, h: 18, minW: 3, minH: 12 },
  ],
  md: buildStackedLayout(8),
  sm: buildStackedLayout(6),
  xs: buildStackedLayout(4),
};

function normalizeLayouts(payload: unknown): Layouts | null {
  if (!payload || typeof payload !== "object") return null;
  if ("layouts" in payload && payload.layouts && typeof payload.layouts === "object") {
    return payload.layouts as Layouts;
  }
  const maybeLayouts = payload as Layouts;
  if (maybeLayouts.lg || maybeLayouts.md || maybeLayouts.sm || maybeLayouts.xs) {
    return maybeLayouts;
  }
  return null;
}

function mergeLayouts(current: Layouts, defaults: Layouts): Layouts {
  const merged: Layouts = { ...current };
  (Object.keys(defaults) as Array<keyof Layouts>).forEach((breakpoint) => {
    const currentLayout = current[breakpoint] ?? [];
    const defaultLayout = defaults[breakpoint] ?? [];
    const currentIds = new Set(currentLayout.map((item) => item.i));
    const missing = defaultLayout.filter((item) => !currentIds.has(item.i));
    merged[breakpoint] = [...currentLayout, ...missing];
  });
  return merged;
}

export function DashboardLayout() {
  const [layouts, setLayouts] = useState<Layouts>(DEFAULT_LAYOUTS);
  const [ready, setReady] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const changelogRef = useRef<HTMLDivElement | null>(null);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const lastSavedRef = useRef<string | null>(null);
  const [breakpoint, setBreakpoint] = useState<keyof Layouts>("lg");
  const contentRefs = useRef<Record<CardId, HTMLDivElement | null>>({
    audioTest: null,
    transport: null,
    masterMeter: null,
    machineRack: null,
    stepSequencer: null,
    pianoRoll: null,
    songArranger: null,
    effectsRack: null,
    mixerDesk: null,
    masterSection: null,
  });

  const persistLayouts = (nextLayouts: Layouts) => {
    if (typeof window === "undefined") return;
    const payload = {
      version: 1,
      updatedAt: new Date().toISOString(),
      layouts: nextLayouts,
    };
    const serialized = JSON.stringify(payload);
    if (serialized === lastSavedRef.current) return;
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, serialized);
    lastSavedRef.current = serialized;
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) {
      setReady(true);
      return;
    }
    try {
      const parsed = JSON.parse(raw) as unknown;
      const normalized = normalizeLayouts(parsed);
      if (normalized) {
        setLayouts(mergeLayouts(normalized, DEFAULT_LAYOUTS));
      }
    } catch {
      setLayouts(DEFAULT_LAYOUTS);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    persistLayouts(layouts);
  }, [layouts, ready]);

  useEffect(() => {
    if (!changelogOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const node = changelogRef.current?.parentElement;
      if (node && event.target instanceof Node && node.contains(event.target)) return;
      setChangelogOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setChangelogOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [changelogOpen]);

  const handleExport = () => {
    const payload = {
      version: 1,
      updatedAt: new Date().toISOString(),
      layouts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "synthwave-layout.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const normalized = normalizeLayouts(parsed);
      if (normalized) {
        setLayouts(normalized);
      }
    } catch (error) {
      console.warn("Failed to import layout", error);
    }
  };

  const handleReset = () => {
    setLayouts(DEFAULT_LAYOUTS);
  };

  const expandToContent = useCallback((id: CardId) => {
    const content = contentRefs.current[id];
    if (!content) return;
    const contentHeight = content.scrollHeight;
    const [, marginY] = GRID_MARGIN;
    const rows = Math.max(
      1,
      Math.ceil((contentHeight + marginY) / (GRID_ROW_HEIGHT + marginY)),
    );
    setLayouts((prev) => {
      const current = prev[breakpoint] ?? [];
      const next = current.map((item) => {
        if (item.i !== id) return item;
        const minH = item.minH ?? 1;
        return { ...item, h: Math.max(rows, minH) };
      });
      const nextLayouts = { ...prev, [breakpoint]: next };
      if (ready) persistLayouts(nextLayouts);
      return nextLayouts;
    });
  }, [breakpoint, ready]);

  const cards = useMemo(() => {
    return CARD_DEFINITIONS.map((card) => (
      <div key={card.id} className="h-full min-h-0 rounded-2xl ring-2 ring-amber-400/40">
        <div className="group relative h-full min-h-0 overflow-hidden">
          <div
            className="card-drag-handle absolute inset-x-3 top-4 flex h-8 items-center justify-center rounded-full border-2 border-amber-400/90 bg-amber-400 text-xs font-bold uppercase tracking-[0.25em] text-slate-900"
            onDoubleClick={() => expandToContent(card.id)}
            title="Double click to expand to fit content"
          >
            {card.title}
          </div>
          <div
            ref={(node) => {
              contentRefs.current[card.id] = node;
            }}
            className="theme-scrollbar h-full min-h-0 overflow-auto pt-14"
          >
            {card.component}
          </div>
        </div>
      </div>
    ));
  }, [expandToContent]);

  return (
    <div className="mx-auto flex w-full max-w-none flex-col gap-10 px-6 py-16">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-4">
          <p className="flex items-center gap-3 font-mono text-xs uppercase tracking-[0.3em] text-violet-300">
            <svg width="26" height="26" viewBox="0 0 36 36" aria-hidden="true" className="drop-shadow-[0_0_8px_rgba(242,169,59,0.55)]">
              <polygon points="18,2 32,10 32,26 18,34 4,26 4,10" fill="none" stroke="#f2a93b" strokeWidth="2" />
              <polygon points="18,10 25,14 25,22 18,26 11,22 11,14" fill="#f2a93b" />
              <circle cx="18" cy="18" r="2.6" fill="#9b7bea" />
            </svg>
            <span>
              <span className="text-cyan-400">SynthWave</span> ·{" "}
              <span className="text-violet-300">The Night Hub</span>
            </span>
          </p>
          <h1 className="text-4xl font-semibold tracking-tight text-slate-100 md:text-5xl">
            Modular DAW foundation build
          </h1>
          <p className="max-w-2xl text-base text-slate-400">
            Phase 1 kickoff: audio engine boot, transport scaffolding, SubSynth prototype,
            and a 16-step sequencer UI.
          </p>
          <p className="font-mono text-xs tracking-[0.15em] text-amber-300/80">
            The Hive never sleeps. It just changes tempo.
          </p>
        </div>
        <div className="flex flex-col items-end gap-4">
          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setChangelogOpen((value) => !value)}
                aria-expanded={changelogOpen}
                aria-haspopup="dialog"
                className="rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 font-mono text-xs font-semibold tracking-[0.15em] text-amber-300 transition hover:border-amber-300 hover:bg-amber-500/20"
              >
                v{SYNTHWAVE_VERSION}
              </button>
              {changelogOpen && (
                <div
                  ref={changelogRef}
                  role="dialog"
                  aria-label="Changelog"
                  className="absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-amber-500/30 bg-slate-950/95 p-4 text-left shadow-2xl backdrop-blur"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-300">
                      Changelog
                    </p>
                    <button
                      type="button"
                      onClick={() => setChangelogOpen(false)}
                      aria-label="Close changelog"
                      className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] text-slate-400 transition hover:border-slate-500 hover:text-slate-200"
                    >
                      Close
                    </button>
                  </div>
                  <div className="theme-scrollbar max-h-72 space-y-4 overflow-y-auto pr-1">
                    {CHANGELOG.map((entry) => (
                      <div key={`${entry.version}-${entry.date}`}>
                        <p className="font-mono text-xs font-semibold text-slate-100">
                          v{entry.version}
                          <span className="ml-2 text-[10px] font-normal tracking-[0.1em] text-slate-500">
                            {entry.date}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-amber-200/80">{entry.title}</p>
                        <ul className="mt-1.5 space-y-1">
                          {entry.notes.map((note) => (
                            <li key={note} className="flex gap-2 text-xs leading-relaxed text-slate-400">
                              <span aria-hidden="true" className="text-amber-500">
                                ·
                              </span>
                              <span>{note}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <a
              href={ISSUES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-slate-600 px-3 py-1 text-xs font-semibold uppercase tracking-[0.15em] text-slate-300 transition hover:border-amber-400 hover:text-amber-300"
            >
              Issues
            </a>
          </div>
          <TempoDisplay />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="rounded-full border border-slate-700 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-200 transition hover:border-slate-500"
            >
              Export Layout
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-full border border-slate-700 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-200 transition hover:border-slate-500"
            >
              Import Layout
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-full border border-slate-700 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-200 transition hover:border-slate-500"
            >
              Reset Layout
            </button>
          </div>
        </div>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          void handleImport(file);
          event.currentTarget.value = "";
        }}
      />

      <ResponsiveGridLayout
        className="layout"
        layouts={layouts}
        breakpoints={{ xl: 1536, lg: 1200, md: 900, sm: 640, xs: 0 }}
        cols={{ xl: 12, lg: 12, md: 8, sm: 6, xs: 4 }}
        rowHeight={24}
        margin={GRID_MARGIN}
        containerPadding={[0, 0]}
        draggableHandle=".card-drag-handle"
        resizeHandles={["n", "e", "s", "w"]}
        compactType="vertical"
        onBreakpointChange={(next) => setBreakpoint(next)}
        onLayoutChange={(_layout, nextLayouts) => {
          setLayouts(nextLayouts);
          if (ready) persistLayouts(nextLayouts);
        }}
        onDragStop={(_layout, _oldItem, _newItem, _placeholder, nextLayouts) => {
          if (ready) persistLayouts(nextLayouts);
        }}
        onResizeStop={(_layout, _oldItem, _newItem, _placeholder, nextLayouts) => {
          if (ready) persistLayouts(nextLayouts);
        }}
      >
        {cards}
      </ResponsiveGridLayout>
    </div>
  );
}
