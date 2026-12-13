# Voice Jot

## Interaction

Use the [Raycast Command](https://artifact.cafe/a/raycast-command-tasteboard-6fn5yn) direction. Keep the key, recent transcripts and manual recording action visible together. Use a 16 DIP heading, a single instruction and a 30 DIP keycap in the shortcut strip. Longer combinations get their own row. The whole strip opens the settings. Keep each transcript on one row with the preview, time and a separate copy action. A check marks successful insertion. Put the full delivery status in the accessible name and transcript detail header.

Holding a key starts a single session. Ignore auto-repeat. On release, drain the audio, apply any corrections and attempt one insertion into the original field. A release before microphone startup cancels the request. A release cannot stop a panel session. If the target changes, offer manual copy and leave the clipboard untouched.

## Flyout

Voice Jot (声笺) opens at 440 × 480 DIP. The header and action bar stay in place while the transcript, groups or fields scroll. A wider window centers the content at up to 560 DIP. The host supplies the window surface. Use solid material for the multiline editor.

The first action names the 169 MB model. Preparation shows progress and Cancel. Microphone access is required to start. Text insertion is optional. A recording started in the panel leaves its result available for manual copying. A shortcut can target the original text field. Correction and extraction each have an optional multiline instruction field. Append nonblank preferences to their own built-in instructions, after any spelling hints. While correction is enabled, show a short text-sharing and cost disclosure beside Record. If permission or standalone transcript actions occupy that space, put the disclosure above them. The correction setting explains which details are sent.

The Record button keeps its position and caption. The icon and accessible label distinguish Start from Finish. Only the permissions shortcut and the action that clears all history need tooltips in the panel. Preserve accessible names on all controls. Use a single rounded hover background across each history and vocabulary row. Give the copy button or switch its own feedback within that row. Leave space between rows for keyboard focus and omit row dividers. A shortcut recording shows Release to finish. Cancel remains available during startup, recording, finalization and correction. Live text follows the end until the reader scrolls away. The completed transcript supports native selection and scrolling. Open a recent row to read, select, copy or delete the full transcript. Clearing requires confirmation, with Cancel as the default.

## Recent transcripts

Keep the newest 100 entries by default. Setting the limit to zero deletes stored transcripts and keeps the current recording available for manual copy. A failed delivery leaves a copyable result. Show the macOS Accessibility action when the system grant is missing, separately from the dashboard text permission.

Hotword suggestions require confirmation of the provider and sample count before any request. The detail action sends only the open note. The Recent action uses up to ten recent notes. Limit each sample to 1,200 characters. Return to the originating view on cancellation or completion. Review at most twelve distinct terms found in those samples. Save only the confirmed choices. Recent use of known Chinese terms influences recognition locally, up to 1.5 times their configured weight.

## Vocabulary

Personal hotwords take priority over enabled industry groups. A switch changes the next dictation. Its native input layer sits over a separate track and thumb. Editing the group name or entries never toggles the switch.

Each line accepts a term alone or a term, positive weight and comma-separated aliases separated into fields by vertical bars. For example, `OpenAI | 2 | open ai, open a i` uses the default weight of 2. The recognizer can boost supported Chinese terms. Alias replacement also works for English. Correction can use up to 16 relevant spellings from active entries. Protect exact matches and offer local Chinese homophones and similar English spellings as optional hints within the remaining budget.

Enter inserts a new line. Command or Control with Enter saves. Escape goes back one level. The Worker keeps drafts across flyout dismissal, theme changes and shortcut recordings. Failed saves leave the editor open. Discarding edits, emptying a list or replacing personal hotwords changed from another app requires confirmation.

## Privacy and feedback

The tray shows a microphone outline, filled during recording. The bottom overlay wraps the full live transcript above 15 real microphone levels. Let the overlay grow upward to fit the content and follow the latest line when the display is full. Hide it immediately on release, before recognition and optional correction finish. It ignores input and has no focus targets or Escape hint. Avoid displaying words in the tray, toasts or diagnostics.

The selection popover briefly identifies a hotword beside the selection. Only a new addition offers Undo. A duplicate keeps the existing entry. A failed addition omits the selection. The host handles dragging and Escape.

## Appearance

Align the shortcut card, list headings, primary row text and footer contents at a 16 DIP inset. Keep the copy and history controls on the same right axis. A local search field replaces the section actions while filtering. Show context around a transcript match and retain the full text for reading and copying. Preserve the original group index when searching by name, word or alias.

The native panel follows the host appearance and uses English or Simplified Chinese. The dashboard uses a coral accent, `#BC343B` in light mode and `#FF8982` in dark mode. The same palette supplies hover, press, caret, selection and focus colors. The overlay uses a fixed dark surface for contrast against the desktop. Controls retain native keyboard, focus and input method behavior. Icons use Remix Icon names, and icon-only actions have localized labels.
