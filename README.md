# Model presets

[简体中文](README.zh.md)

Open the model menu in the composer and choose **Save selection as preset**.
Give it a name or leave the name blank to use the model name.
Click a preset below the native controls to apply its provider, model and reasoning effort together.
Click the gear above the list on the right to open **Manage presets** and edit, reorder or remove entries.

In **Plugins → Session Modular Improvement Plan → Model presets**, expand the member to see **Recently used**.
Each of up to 50 recent main chats contributes its last used combination from the session list.
Adding a suggestion saves it without switching models.
The plugin never opens chats or reads message text.

## Installation

Requires the DSH Web interface, including Desktop, on `>=0.3.0-rc.4 <0.3.1-0`.
Use the switch inside **Session Modular Improvement Plan** if it already includes this member.
For a standalone installation, run `pnpm install` in this checkout,
then select its directory under **Plugins → Add plugin**.
Open **Model presets** directly to manage suggestions.
Install only one copy per profile.

Selecting a preset has the same effect on future sessions as using the built-in model selector.
If a provider, model or effort disappears, the preset stays visible so you can edit or remove it.

[Project documentation](docs/README.md)
