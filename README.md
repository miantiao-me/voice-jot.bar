English | [简体中文](README.zh-CN.md)

# Voice Jot for Metrix.Bar

Dictate in English and Chinese directly on your device with [Metrix.Bar](https://metrix.bar/). Hold a shortcut to write into supported text fields, or record from the menu bar panel and keep a searchable local history with personal hotwords and industry vocabulary.

[Download voice-jot.bar](dist/voice-jot.bar?raw=1) · [Get Metrix.Bar](https://metrix.bar/)

|                                                                                                                                           Recent transcripts                                                                                                                                           |                                                                                                                                         Listening                                                                                                                                          |
| :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/journal-en-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/journal-en-light.webp" /><img alt="Dictation key, recent transcripts and copy actions" src="docs/journal-en-light.webp" width="440" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/listening-en-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/listening-en-light.webp" /><img alt="Live transcript and input levels" src="docs/listening-en-light.webp" width="440" /></picture> |

## What you can do

- **Dictate offline in English and Chinese**: Speech recognition runs locally on your device after a one-time download—no audio ever leaves your computer.
- **Hold to talk anywhere**: Hold a dedicated key (such as **Fn / Globe**, **Right Option / Alt**, **Right Ctrl**, or a custom shortcut) to speak with live captions above the waveform, and release to insert text at the cursor.
- **Customize names and terminology**: Add selected text to your personal hotwords from any app, enable any of the 12 built-in industry groups (288 bilingual terms), or create your own groups with weights and aliases.
- **Keep a searchable local history**: Browse and search up to 500 recent transcripts stored only on your device, or set the limit to `0` to turn history off completely.
- **Polish with optional AI**: Optionally connect any OpenAI-compatible cloud or local model to fix recognition typos (using relevant hotwords) or suggest new hotwords from your transcripts.

## Install and get started

Requires **Metrix.Bar 0.5.0 or later**.

1. Download [voice-jot.bar](dist/voice-jot.bar?raw=1) and import it into [Metrix.Bar](https://metrix.bar/).
2. Open **Voice Jot** from the menu bar and choose **Download Model · 169 MB**. The speech model and engine total about 183 MB. Once cached, speech recognition works completely offline.
3. Open **Privacy** (the shield icon in the header) and allow **Microphone** access. Approve your system's microphone prompt the first time you record.
4. Choose **Record** to start speaking, then choose **Record** again to finish. Use the copy icon beside a transcript to copy it, or choose **Cancel** to discard an active session. Each recording ends automatically after about five minutes.

### Dictate into another app

1. Open **Settings** and configure **Hold to talk**. Choose **Fn / Globe** (Mac), **Right Option / Alt** or **Right Ctrl** (Mac and Windows), or record a custom combination or **F1–F12** key. Global shortcuts require **Metrix.Bar Plus**.
2. In **Privacy**, allow **Text Insertion**. On macOS, if **Open System Settings** appears at the bottom of the panel, click it and enable the running Metrix.Bar app under **Privacy & Security → Device Control and Data Access** (**Accessibility** on older macOS versions). Release and development builds need separate grants.
3. Place the cursor in a text field, hold your key, speak once the audio meter appears, and release to insert the text. Live captions wrap above the waveform and disappear as soon as you release the key. Keep in mind that people viewing a shared screen may see the live overlay while you speak.

Inserting text replaces the current selection in the original field. If focus changes, the field is protected (such as a password box), or the target cannot be verified, Voice Jot leaves your clipboard untouched and keeps the result ready to copy in the panel.

### Platform support

| Platform    | Hold shortcut presets                             | Automatic text insertion                                                     | Selection Bar (**Add Hotword**)            | Manual copy in panel |
| ----------- | ------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------ | -------------------- |
| **macOS**   | Fn / Globe, Right Option, Right Ctrl, custom      | Supported macOS fields, browsers, and editors such as VS Code                | Supported                                  | Supported            |
| **Windows** | Right Alt, Right Ctrl, custom                     | Native Edit and RichEdit controls (use manual copy for browsers and VS Code) | Supported                                  | Supported            |
| **Linux**   | Custom shortcut (where supported by your desktop) | Not available (copy from panel)                                              | X11 (use **Vocabulary** on native Wayland) | Supported            |

## Recent transcripts

Voice Jot keeps the latest **100** transcripts on your device by default.

- **Search locally**: Click the search icon next to **Recent** to search full transcripts on your device. Matches show surrounding context while keeping the full text ready to read or copy.
- **Inspect or copy**: A double check marks text that was inserted into another app. Click the copy icon on any row to copy the full text immediately, or click the row to read, select, copy, extract hotwords, or delete that entry.
- **Control retention**: Adjust **Recent transcripts** in Settings up to **500**. Lowering the limit deletes older entries. Setting it to **0** clears existing history and stops saving new transcripts while still letting you copy the current result.

## Vocabulary and hotwords

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/vocab-en-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/vocab-en-light.webp" /><img alt="Personal hotwords and industry groups" src="docs/vocab-en-light.webp" width="440" /></picture>

### Quick add from any app

Enable **Add Hotword** in Metrix.Bar's Selection Bar settings. Select any single-line word or phrase (up to 64 characters) in another app and choose **Add Hotword**. New additions offer an **Undo** button; existing entries keep their weights and aliases. On desktops without the Selection Bar (including native Wayland), manage entries under **Vocabulary → Personal Hotwords**.

### Industry groups and entry format

Voice Jot includes **12 optional industry groups** with **288 English and Chinese terms** covering software development, artificial intelligence, finance, cloud & infrastructure, product & design, marketing & commerce, audio & video, office & projects, data & analytics, legal & compliance, education & research, and manufacturing & logistics.

All groups start off—enable the ones you need, search by group name, term, or alias, or create custom groups. Changes apply to the next recording, and personal hotwords take priority over industry groups.

Enter one term per line in the editor (press `Cmd/Ctrl + Enter` to save):

```text
Metrix.Bar
OpenAI | 2 | open ai, open a i
星河智联 | 2 | 星河制联
```

- **Field 1 (required)**: Preferred spelling. Matching English words automatically adopt this capitalization.
- **Field 2 (optional)**: Positive recognition weight (defaults to `2`). Higher weights boost supported Chinese terms during recognition, though very high values can cause false matches.
- **Field 3 (optional)**: Comma-separated aliases replaced locally after recognition. Useful for English, Chinese, and mixed-language phrases.

Voice Jot also gently boosts known Chinese terms that appear repeatedly in your latest 20 transcripts (up to 50% locally). Clearing history restores their original weights.

### Extract hotwords with AI

After configuring an AI service in Settings, you can extract recurring names and technical terms without turning on automatic correction:

- **Single transcript**: Open any transcript and choose **Extract hotwords** to analyze only that note.
- **Batch extraction**: Choose **Extract hotwords** next to **Recent** to analyze up to the 10 latest transcripts.

Before any request is sent, Voice Jot asks you to confirm the provider and sample scope. Each transcript is capped at 1,200 characters, and your **Hotword extraction instructions** are appended to the extraction rules. Review up to 12 suggestions, keep only the terms you want, and choose **Add hotwords**.

## Optional AI correction

AI correction is **off by default**. To enable it, configure an OpenAI-compatible **API base URL**, **AI model**, and optional **API key** in Settings, then turn on **Correct transcription errors**. Both HTTPS APIs and local servers (such as Ollama at `http://127.0.0.1:11434/v1`) are supported.

- **Reasoning control**: **Auto** disables or lowers reasoning for recognized models so corrections stay fast. You can also pick a specific off option for your provider or keep the model default.
- **Vocabulary-aware hints**: Before calling the API, Voice Jot matches exact terms and aliases on your device, then finds relevant Chinese homophones and near English spellings from your personal hotwords and enabled groups. Only up to **16 relevant spellings** are included with the transcript—never your full vocabulary.
- **Custom instructions**: Add multiline preferences in **Correction instructions** (for example, “Keep product names in English.”) to append after the built-in rules. Leave blank to use the defaults.
- **Safe fallback**: If the service times out, fails, or alters protected numbers, URLs, or confirmed terms, Voice Jot discards the response and keeps your local transcript intact. Always review important text before sending.

## Settings

| Setting                             | Default                     | What it controls                                                                              |
| ----------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------- |
| **Hold to talk**                    | _Unset_                     | Global hold-to-talk key preset or custom shortcut (requires Metrix.Bar Plus)                  |
| **Recent transcripts**              | `100`                       | Number of transcripts kept locally (`0`–`500`; `0` clears and disables history)               |
| **Correct transcription errors**    | `Off`                       | Sends final transcripts, up to 16 relevant spellings, and correction instructions to your API |
| **Correction instructions**         | _Empty_                     | Optional multiline preferences appended only to AI correction requests                        |
| **Hotword extraction instructions** | _Empty_                     | Optional multiline preferences appended only when extracting hotwords                         |
| **OpenAI-compatible API base URL**  | `https://api.openai.com/v1` | HTTPS or local OpenAI-compatible API endpoint                                                 |
| **AI model**                        | `gpt-5-mini`                | Model ID used for optional correction and hotword extraction                                  |
| **API key**                         | _Empty_                     | Secret stored by Metrix.Bar; leave blank for local services that do not require auth          |
| **Reasoning**                       | `Auto`                      | Controls reasoning/thinking mode (`Auto`, `Model default`, or provider-specific off modes)    |

## Troubleshooting

- **Globe / Fn key opens the emoji picker or switches input sources (macOS)**: Open macOS **System Settings → Keyboard** and set **Press 🌐 key to** to **Do Nothing**, or pick another key in Voice Jot settings.
- **Text is not inserted into other apps on macOS**: Make sure **Text Insertion** is enabled in Metrix.Bar **Privacy**, then click **Open System Settings** at the bottom of Voice Jot to allow the running Metrix.Bar build under **Privacy & Security → Device Control and Data Access** (**Accessibility** on older macOS). If you switched between release and dev builds, remove the stale entry and re-add the running app.
- **Shortcut says unavailable**: Global shortcuts require **Metrix.Bar Plus**, or another app may already hold that shortcut. Choose a different key in Settings.
- **Text is not inserted in a specific app or field**: Password inputs, focus changes during dictation, Windows browsers/VS Code, and Linux intentionally fall back to manual copy in the panel without modifying your clipboard.
- **AI correction kept the local result**: Check the API base URL, model name, API key, and **Reasoning** setting. Voice Jot also falls back to local text if a request exceeds 8 seconds or if the model rewrites numbers, URLs, or confirmed hotwords.

## Privacy and permissions

- **On-device audio**: Microphone audio is processed locally and never uploaded or saved as recordings.
- **Local data and credentials**: Transcripts (when enabled) and vocabulary stay on your device. Metrix.Bar stores your **API key** in the system credential store. Instruction fields are ordinary settings—never put secrets in them.
- **Verified model downloads**: First-time setup downloads the speech engine and model (~183 MB) and checks SHA-256 integrity before caching. With Simplified Chinese selected, downloads prefer jsDelivr and HF-Mirror and fall back automatically to the original hosts.
- **Scoped network access**: Only connects to the declared model/package hosts during setup, plus your configured API base URL when AI correction is enabled or when you explicitly confirm hotword extraction.
- **Clipboard respect**: Voice Jot writes to your clipboard only when you click **Copy**.

## License

[Apache-2.0](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
