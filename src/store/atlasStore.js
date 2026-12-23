/**
 * atlasStore.js — transient interaction state for the 3D atlas.
 *
 * Hover changes 60+ times a second while the pointer moves over the model.
 * Keeping it in App.jsx's state re-rendered the entire 3,800-line tree (and
 * every sidebar row) on each pointer move. Components subscribe to the slices
 * they care about, so a hover only re-renders the model and the hovered row.
 */
import { create } from 'zustand';

export const useAtlasStore = create((set, get) => ({
  hoveredOrgan: null,

  setHoveredOrgan: (id) => {
    if (get().hoveredOrgan === id) return;
    set({ hoveredOrgan: id });
  },

  clearHoveredOrgan: () => {
    if (get().hoveredOrgan === null) return;
    set({ hoveredOrgan: null });
  },
}));
