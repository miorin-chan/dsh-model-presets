# Changelog

## Unreleased

- Clarify top-to-bottom list and left-to-right slider ordering in plugin settings and the preset manager.
- Save and manage presets per ACP agent, reuse the slider and recent suggestions, and reset to the last request.
- Keep observed effort choices available offline and show partial model changes when an agent rejects the effort.

## 0.1.5 — 2026-12-30

- Support DSH 0.4.1 and align the installation range and build dependencies with this release line.

## 0.1.4 — 2026-12-29

- Add full-window showcase scene for organization profile.
- Keep the model menu anchored and touch-friendly on mobile.
- Guard pointer capture calls and wrap active hover style.

## 0.1.3 — 2026-12-28

- Use shared pointer controls to reorder presets and minify the client bundle.

## 0.1.2 — 2026-12-26

- Support the DSH 0.4.0 release line (colon separator for remote service keys).

## 0.1.1 — 2026-12-22

- Reset to the session last-used model from the model menu, prevent slider flicker during preview,
  and expose the native switch to Atlas.
- Shorten the plugin detail page, unify third-party notices, and align localized copy across eight locales.

## 0.1.0 — 2026-12-19

- Save, edit, reorder and select model presets in the native composer menu.
- Enable the stepped slider by default and preserve explicit opt-outs.
  Use a circular white thumb, a theme-aware blue fill and a smaller model name below the effort.
  Preview with the keyboard and adjust individual settings through the native menu.
- Remove custom preset names. Existing combinations keep their order.
  Saving the list drops legacy names.
- Offer recently used combinations on the standalone and Session Atlas settings pages.
