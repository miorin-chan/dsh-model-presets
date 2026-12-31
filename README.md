# Model presets

[简体中文](README.zh.md)

Open the model menu in the composer and choose **Save selection as preset**.
Each preset switches the provider, model and reasoning effort together.
Open **Manage presets** from the model menu.
If you see the slider first, click the top left button.
Click a preset to edit it or use the trash icon to delete it.
Drag the handle to reorder, or focus it and press ↑ or ↓.
Esc cancels a drag.

## Use the slider

Open **Plugins → Model presets** to find the settings.
**Use preset slider** is on by default.
With at least two presets and no duplicates, the model menu opens directly to the slider.
The first preset is on the left. Turn the switch off to keep the list.
Changing this setting preserves your order.
If the current model is unavailable, DSH opens its model picker first.

- Drag to preview each step and release to switch.
  You can also preview with the arrow keys, confirm with Enter or Space, and cancel with Esc.
- Click the effort at the top or the top left button to return to the native menu.
  **Manage presets** is at the top. Choose **Preset slider** just below it to go back.
  When your selection differs from the combination last used in this session,
  **Reset to last used model** appears below the preset links and above **Model**.
- In a root session, click the agents icon at the top right to toggle **Agent teamwork**.
  The icon lights up when teamwork is on. The native menu keeps the same setting.
  After the first model request, turning teamwork off requires confirmation.
- Click the model name on the second line to see all presets.
- Selecting a model or effort manually closes the native menu.
  The next time you open it, the slider shows the matching preset.
  If nothing matches, the thumb disappears and you can click the plus button to save the selection.

## Add recently used combinations

In **New preset**, choose a suggestion under **Recently used** to fill in the form.
Only available combinations you have not saved appear.
Review the selection and click **Save**. New presets go to the end of the list.
Reorder them in **Manage presets**.

You can also expand **Recently used** in plugin settings.
With the slider on, choosing a row opens the form.
With the slider off, it appends the preset immediately.
Neither action switches the current model.
Suggestions use the last combination from each of up to 50 recent main chats in the session list.
The plugin never opens chats or reads message text.

## Use presets with ACP agents

With **ACP agent profiles** enabled, load an agent in a new chat or open an existing ACP chat.
Once the agent offers model choices, open its model menu to save or select a preset.
Each agent keeps its own list and recent chats. The slider switch applies to all lists.
The team shortcut is available only in native DSH chats.

In **Plugins → Model presets**, manage each agent’s presets using the last model and effort lists it reported.
Opening settings does not start an agent. Choose **Model only** to leave the effort to the agent.
If a model switches but the effort cannot be applied, the menu shows the actual selection.
Confirm a valid combination and send again.
Your draft, attachments and queued messages stay in place.

## Installation

Select the built plugin directory under **Plugins → Add plugin**.
The build includes the session filters.
Install only one copy per profile.

To build from source, check out `@miorin/dsh-session-list` at `../../packages/dsh-session-list`.
From the plugin directory, run `pnpm --dir ../../packages/dsh-session-list install --frozen-lockfile`
and then `pnpm install --frozen-lockfile`.

Selecting a preset has the same effect on future sessions as using the built-in model selector.
If a provider, model or effort disappears, a hollow dot marks its position on the slider.
You can edit or remove the preset. Read-only settings still allow you to select available presets.
Legacy names are hidden and dropped the next time you save the list.
Existing combinations keep their order.

## Screenshots

<picture> <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/main-en-dark.png">
<img width="218" alt="Model menu showing a three-step preset slider set to Medium"
src="docs/assets/screenshots/main-en-light.png"> </picture>

[Project documentation](docs/README.md)
