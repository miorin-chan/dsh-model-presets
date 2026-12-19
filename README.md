# Model presets

[简体中文](README.zh.md)

Open the model menu in the composer and choose **Save selection as preset**.
Click a row to apply its provider, model and reasoning effort together.
Click the gear above the list to open **Manage presets** and edit, reorder or remove entries.
Presets show the model and effort.
Custom names are no longer supported.

## Use the slider

Expand **Plugins → Session Modular Improvement Plan → Model presets**,
or open **Model presets** for a standalone installation.
Turn on **Use preset slider** and arrange the presets from low to high, starting on the left.
The switch is off by default and preserves your order.
With at least two presets and no duplicates, the model menu opens directly to the slider.
Otherwise it shows the list.

- Drag to preview each step and release to switch.
  You can also preview with the arrow keys, confirm with Enter or Space, and cancel with Esc.
- Click the model name to see the list or the top right button to manage presets.
  Click the top left button or the effort below the model name to return to the native menu.
  Choose **Preset slider** there to go back.
- Selecting a model or effort manually closes the native menu.
  The next time you open it, the slider shows the matching preset.
  If nothing matches, the thumb disappears and you can click the plus button to save the selection.

## Add recently used combinations

Find **Recently used** on the same settings page.
Each of up to 50 recent main chats contributes its last used combination from the session list.
**Add** appends a suggestion to the list. With the slider enabled, choose a position and save first.
Adding a suggestion leaves the current model unchanged.
The plugin never opens chats or reads message text.

## Installation

Requires the DSH Web interface, including Desktop, on `>=0.3.0-rc.4 <0.3.1-0`.
Use the switch inside **Session Modular Improvement Plan** if it already includes this member.
For a standalone installation, run `pnpm install` in this checkout,
then select its directory under **Plugins → Add plugin**.
Install only one copy per profile.

Selecting a preset has the same effect on future sessions as using the built-in model selector.
If a provider, model or effort disappears, a hollow dot marks its position on the slider.
You can edit or remove the preset. Read-only settings still allow you to select available presets.
Legacy names are hidden and dropped the next time you save the list.
Existing combinations keep their order.

[Project documentation](docs/README.md)
