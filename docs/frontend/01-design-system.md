# Infera Design System Specification

## 1. Visual Direction & Futuristic Backdrop

Infera pairs a restrained **Graphite / Charcoal + Cool Indigo + Teal** developer-tool palette with subtle translucent glass surfaces (`backdrop-filter: blur(14px)`) layered over an interactive **Canvas 2D neural fiber-optic wave backdrop** (`AnimatedNeuralBackdrop`).

- Dark mode is the primary experience; Light mode mirrors every token with WCAG 2.2 AA contrast.
- Decorative glow is kept subtle (`--glow-indigo`, `--glow-teal`) and never compromises reading contrast.
- Users can adjust backdrop intensity (`0–100%`), toggle it off, or honor `prefers-reduced-motion`.

## 2. Color Tokens

### Dark Theme (`[data-theme='dark']`)
| Token | Value | Usage |
|---|---|---|
| `--bg` | `#0B0D10` | Application canvas |
| `--sidebar` | `#101216` | Persistent navigation |
| `--surface` | `#15181D` | Cards & content panels |
| `--surface-elevated` | `#1B1F26` | Dropdowns, popovers, controls |
| `--surface-hover` | `#222730` | Hover state |
| `--surface-selected` | `#282E38` | Active nav & selected chips |
| `--border` | `#292E37` | Subtle structural dividers |
| `--border-strong` | `#3A414D` | Focused / emphasized containers |
| `--text-primary` | `#F3F4F6` | Headings & primary reading content |
| `--text-secondary` | `#A6ADBB` | Supporting prose |
| `--text-muted` | `#8993A4` | Metadata & timestamps |
| `--accent` | `#818CF8` | Primary actions & highlights |
| `--accent-hover` | `#A5B4FC` | Accent hover |
| `--chart-secondary` | `#2DD4BF` | Comparison & teal neural wave |
| `--success` | `#34D399` | Healthy / connected |
| `--warning` | `#FBBF24` | Latency / backpressure warnings |
| `--error` | `#F87171` | Errors & failed requests |
| `--info` | `#60A5FA` | Informational badges |

### Light Theme (`[data-theme='light']`)
| Token | Value |
|---|---|
| `--bg` | `#FAFAFB` |
| `--sidebar` | `#F3F4F6` |
| `--surface` | `#FFFFFF` |
| `--surface-hover` | `#F0F1F4` |
| `--border` | `#E2E5EA` |
| `--text-primary` | `#111827` |
| `--text-secondary` | `#4B5563` |
| `--text-muted` | `#5D6678` (adjusted for >= 4.5:1 AA contrast) |
| `--accent` | `#4F46E5` |
| `--chart-secondary` | `#0F766E` |
| `--success` | `#047857` |
| `--warning` | `#92400E` |
| `--error` | `#B91C1C` |

## 3. Typography Scale

- **UI Sans:** `Inter`, system sans fallback.
- **Technical Mono:** `JetBrains Mono`, `Geist Mono`, `IBM Plex Mono`, monospace fallback.
- **Tabular numerals:** Mandatory on all KPIs, latencies, token IDs, and tables (`tabular-nums`).

| Element | Size | Weight |
|---|---:|---:|
| Welcome heading | `32px` | `600` |
| Page heading | `26px` | `600` |
| Section heading | `20px` | `600` |
| Card heading | `16px` | `500–600` |
| Chat message | `15.5–16px` | `400` (`line-height: 1.72`) |
| Body / Nav / Button | `14px` | `400 / 500` |
| Technical metadata / Chart | `12px` | `400` |
| KPI value | `28px` | `600` |

## 4. Spacing, Radius & Shell Dimensions

- **4px spacing grid:** `4, 8, 12, 16, 20, 24, 32, 40, 48, 64px`
- **Radii:** Small `6px`, Buttons `8px`, Inputs `10px`, Cards/Popovers `12px`, Modals `16px`, Composer `20px`, Badges `9999px`
- **Desktop Shell:** Sidebar `248px` (collapsed `64px`), Topbar `60px`, Right Drawer `320px`, Status bar `30px`, Chat max width `760–860px` (`820px` default)

## 5. Motion Tokens

| Interaction | Duration |
|---|---:|
| Button feedback | `100ms` |
| Hover | `120ms` |
| Tooltip / Dropdown | `150ms` |
| Page transition | `180ms` |
| Sidebar / Modal / Drawer | `200–220ms` |

All animations collapse to `0ms` / static frames under `prefers-reduced-motion: reduce` or the in-app Reduced Motion toggle.
