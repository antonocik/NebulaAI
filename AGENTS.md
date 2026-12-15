# Nebula AI — Studio Kreatif

Single-page, build-free web app (vanilla ES modules + plain CSS). Indonesian UI copy, light/dark theme,
three-column layout: icon rail → conversation sidebar → chat column (+ studio panel on the right).

## Run

```bash
python3 -m http.server 12000   # from /workspace/project, then open the served URL
```

No bundler, no dependencies. Everything is served as static files.

## Layout of the code

| File | Responsibility |
| --- | --- |
| `index.html` | Static shell: rail, sidebar, chat column, studio panel, modals host |
| `assets/css/app.css` | Design tokens (light/dark + accents), layout, components |
| `assets/js/main.js` | App state wiring, send/stream loop, image + clip jobs, keyboard shortcuts |
| `assets/js/providers.js` | Free text/image providers, SSE parsing, retry, clip recording |
| `assets/js/markdown.js` | Minimal, XSS-safe markdown → HTML renderer |
| `assets/js/store.js` | localStorage persistence (`nebula.ai.v1`), export/import, quota handling |
| `assets/js/ui.js` | Render functions: sidebar, messages, media cards, gallery, prompts |
| `assets/js/modals.js` | Settings, command palette, shortcuts, lightbox |
| `assets/js/util.js` | DOM/format helpers (`el`, `esc`, `icon`, downloads, clipboard) |
| `assets/js/content.js` | Suggestion cards, prompt library, shortcut list |

## Providers

- Text: `https://api.free.ai/v1/chat/completions` (OpenAI-compatible, SSE streaming, CORS enabled).
  Model presets map to `auto`, `auto-coding`, `auto-reasoning`.
- Image: `https://image.pollinations.ai/prompt/<encoded>` (`model=sana`, `nologo=true`).
- Video: generated locally — 3 keyframes are cross-faded with a slow zoom on a canvas and recorded
  with `MediaRecorder` into a WebM blob. The blob is a session-only object URL; after reload the poster
  keyframe is shown instead, so never persist `media.url` for transient media.
- Optional custom OpenAI-compatible endpoint (base URL + key + model) can be set in Settings.

## Conventions

- UI strings are Indonesian; code identifiers and comments are English.
- `renderMarkdown` escapes HTML first — never inject raw model output.
- Media entries in state: `{ type, status, aspect, prompt, url, poster?, transient? }`.
- Conversation `mode` (`chat` | `image` | `video`) is persisted per conversation and restored on open.

## Verification

- `node --check` each module after editing (they are ESM, so copy to `.mjs` first).
- Manual checks: streaming answer, image generation, clip playback, theme toggle, palette, lightbox.
