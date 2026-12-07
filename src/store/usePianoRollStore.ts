import { create } from "zustand";

export type PianoRollNote = {
  id: string;
  pitch: number;
  start: number;
  duration: number;
  velocity: number;
};

export type PianoRollState = {
  notes: PianoRollNote[];
  length: number;
  lowestPitch: number;
  highestPitch: number;
  addNote: (note: Omit<PianoRollNote, "id">) => void;
  removeNote: (id: string) => void;
  updateNote: (id: string, patch: Partial<Omit<PianoRollNote, "id">>) => void;
  moveNote: (id: string, start: number, pitch: number) => void;
  resizeNote: (id: string, duration: number) => void;
  setVelocity: (id: string, velocity: number) => void;
  clear: () => void;
  setNotes: (notes: PianoRollNote[]) => void;
  setLength: (length: number) => void;
  setRange: (lowest: number, highest: number) => void;
};

export function createNoteId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "note-" + Math.random().toString(36).slice(2, 10);
}

export const MIN_PITCH = 24;
export const MAX_PITCH = 96;
export const DEFAULT_CLIP_LENGTH = 32;

function clampPitch(pitch: number) {
  return Math.max(MIN_PITCH, Math.min(MAX_PITCH, Math.round(pitch)));
}

export const usePianoRollStore = create<PianoRollState>((set) => ({
  notes: [],
  length: DEFAULT_CLIP_LENGTH,
  lowestPitch: 36,
  highestPitch: 84,

  addNote: (note) =>
    set((state) => ({
      notes: [
        ...state.notes,
        {
          id: createNoteId(),
          pitch: clampPitch(note.pitch),
          start: Math.max(0, Math.round(note.start)),
          duration: Math.max(1, Math.round(note.duration)),
          velocity: Math.max(0, Math.min(1, note.velocity)),
        },
      ],
    })),

  removeNote: (id) => set((state) => ({ notes: state.notes.filter((n) => n.id !== id) })),

  updateNote: (id, patch) =>
    set((state) => ({
      notes: state.notes.map((n) =>
        n.id === id
          ? {
              ...n,
              ...patch,
              pitch: patch.pitch === undefined ? n.pitch : clampPitch(patch.pitch),
              start: patch.start === undefined ? n.start : Math.max(0, Math.round(patch.start)),
              duration:
                patch.duration === undefined ? n.duration : Math.max(1, Math.round(patch.duration)),
              velocity:
                patch.velocity === undefined ? n.velocity : Math.max(0, Math.min(1, patch.velocity)),
            }
          : n,
      ),
    })),

  moveNote: (id, start, pitch) =>
    set((state) => ({
      notes: state.notes.map((n) =>
        n.id === id ? { ...n, start: Math.max(0, Math.round(start)), pitch: clampPitch(pitch) } : n,
      ),
    })),

  resizeNote: (id, duration) =>
    set((state) => ({
      notes: state.notes.map((n) =>
        n.id === id ? { ...n, duration: Math.max(1, Math.round(duration)) } : n,
      ),
    })),

  setVelocity: (id, velocity) =>
    set((state) => ({
      notes: state.notes.map((n) =>
        n.id === id ? { ...n, velocity: Math.max(0, Math.min(1, velocity)) } : n,
      ),
    })),

  clear: () => set({ notes: [] }),

  setNotes: (notes) => set({ notes }),

  setLength: (length) => set({ length: Math.max(4, Math.round(length)) }),

  setRange: (lowest, highest) =>
    set({
      lowestPitch: clampPitch(Math.min(lowest, highest)),
      highestPitch: clampPitch(Math.max(lowest, highest)),
    }),
}));
