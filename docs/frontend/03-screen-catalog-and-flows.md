# 60-Screen Design Catalog, Interactive Flows, Responsive & Accessibility Spec

## 1. Screen Coverage Map (All 7 Workspaces)

| Domain | Screens Covered | Route / Trigger |
|---|---|---|
| **Chat (1–14)** | Empty, Active, Streaming, Completed, Code-heavy, Math (KaTeX), Generation settings open, Response stats expanded, Conversation search, Context menu, Disconnected, Error, Stopped/Cancelled, Prompt-limit warning | `Chat` + starter cards + seeded traces + `GenerationDrawer` |
| **Playground (15–22)** | Empty, Active inference, Completed, JSON inspector, Raw SSE inspector, Token output inspector, Saved experiments, Side-by-side comparison | `Playground` + tabs + modals |
| **Monitoring (23–30)** | Overview, Performance, Hardware, CPU-only state, Request monitoring table, Request details drawer, Errors, Unavailable telemetry | `Dashboard` + sub-tabs + drawer |
| **Engine Viz (31–36)** | Pipeline diagram, Continuous batching (8 slots + CUDA buckets), Request scheduler (FIFO queue), KV cache map (24 layers), Request cache details, Educational replay | `Engine Visualization` + tabs + fullscreen modal |
| **Benchmarks (37–43)** | Overview KPIs, Custom vs vLLM (cap 8), Concurrency scaling, Pre-fix vs Post-fix correctness (`384/384`), Memory RSS investigation, Experiment results table, Methodology modal | `Benchmarks` + tabs + modal |
| **Token Inspector (44–48)** | Trace selector, Colored token boundaries, Selected token details (UTF-8 bytes), Arrival timeline playback, Future probability preview | `Token Inspector` |
| **Settings (49–54)** | General, Appearance (live preview + backdrop slider), Inference, Connection (security warning + Test Connection), Data management (danger zone), About | `Settings` + sub-tabs |
| **Global (55–60)** | Command Palette (`Ctrl+K`), Keyboard Shortcuts (`Ctrl+/`), Confirmation dialogs, Toast notifications, Skeletons/empty states, Component library (`feature/18` showcase) | Global overlays & `src/components/ui/` |

## 2. Interactive Prototype Flows (1–9)

1. **First conversation:** Launch → check `/health` dot → click starter card or verified France chip → stream SSE tokens → copy → expand stats.
2. **Configure generation:** Open Parameters drawer → select Creative → tweak Temperature/Max Tokens/Seed → verify preset badge switches to `Modified` / `Custom`.
3. **Stop generation:** Send prompt → click `Stop (Esc)` or press `Escape` → partial text preserved with `Stopped by user` badge → regenerate.
4. **Conversation management:** `New Chat` → context menu `Rename` / `Pin` / `Duplicate` / `Export JSON` / `Delete` with confirmation modal.
5. **Developer experimentation:** Open Playground → load example → `Ctrl+Enter` → inspect Raw SSE / Tokens / cURL / Python → Save Experiment → Compare Latest Two.
6. **Live monitoring:** Open Dashboard → toggle rolling vs lifetime throughput → open Table view → expand chart modal → export CSV.
7. **Engine exploration:** Open Engine Visualization → toggle CUDA 8-row buckets → Play Replay / Step → inject `+8 Burst` in Scheduler → inspect 24-layer KV map & Pipeline nodes.
8. **Benchmark comparison:** Open Benchmarks → inspect T4 cap-8 vLLM vs cap-32 corrected rerun → inspect Memory RSS timeline → open Methodology → Export CSV.
9. **Connection recovery:** Disconnected banner preserves chats → open Settings → Connection → Test Connection → reconnect seamlessly.

## 3. Responsive Breakpoints & Accessibility (WCAG 2.2 AA)

- **Large desktop / Desktop / Laptop (`1920`, `1440`, `1366`):** Persistent 248px (collapsible 64px) sidebar, optional 320px right drawer, 820px max chat reading column, multi-column dashboards.
- **Tablet (`1024`, `768`):** Collapsible sidebar, overlay Generation Settings drawer, 2-column dashboard cards, stacked Playground editors.
- **Mobile (`390`, `360`):** Hamburger slide-out navigation, bottom-sheet Generation Settings, sticky auto-expanding composer, single-column KPIs, expandable request cards replacing cramped tables.
- **Accessibility:** Dark & Light tokens tuned for `>= 4.5:1` body text contrast, visible keyboard focus rings (`--focus-ring`), semantic roles (`dialog`, `tablist`, `switch`, `aria-live`), `tabular-nums` for live updates, table alternatives for charts, and full `prefers-reduced-motion` + manual Reduced Motion support pausing the Canvas 2D backdrop and CSS animations.
