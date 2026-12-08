# Dependencies, licences and "our own code"

Opaque is free (closed source, LICENSE.txt) and built for free. The rule: **everything is our own code**, except a
short list of third-party libraries with licences that allow use in a free closed-source app. New subsystems
(language, compiler, interpreter, native code generator, terminal emulator, plugin wrappers, export runtime) are
written by us.

## Third-party code in the app

| Library | Used for | Licence | Cost |
|---|---|---|---|
| JUCE 8 | app window, UI, audio devices | JUCE 8 licence, Starter tier | free under the Starter revenue limit |
| dr_wav | WAV reading/writing | public domain / MIT-0 | free |
| nlohmann/json | reading and writing JSON | MIT (notice in THIRD_PARTY_NOTICES.md) | free |
| Catch2 | tests only, not shipped | BSL-1.0 | free |

The engine (everything except the app window) uses no JUCE. Planned replacements, to shrink the list further:
our own JSON reader/writer once the text patch format lands (M13).

## Operating-system facilities (not third-party code)
Audio devices through JUCE; pseudo-terminals for the terminal pane: ConPTY on Windows, `forkpty`/`posix_openpt`
on macOS and Linux. The terminal's escape-sequence parser and screen model are ours.

## Exported code and plugins
What users export must be theirs to ship, free or commercially:
* **Exported C++** contains the generated patch plus **Opaque's runtime library**, which we license under **MIT**
  (our code, published as a small open-source library) so exports carry no restrictions.
* **Plugin formats** — the export writes our own wrapper code against each format's published interface:

| Format | Interface licence | Notes |
|---|---|---|
| CLAP | MIT (clap headers) | free; the recommended format |
| VST3 | MIT since VST 3.8 (October 2025) | free; the "VST" name/logo is optional and then follows Steinberg's trademark rules |
| AU (macOS) | Apple's AudioUnitSDK (Apache 2.0) plus the AUv2 wrapper in the VST3 SDK (MIT) | free; builds with Xcode |
| VST2 | not licensable since 2018 | Opaque can generate a VST2 wrapper, but building it needs a VST2 SDK the user is already licensed to use; Opaque does not ship VST2 headers |
| Standalone app | our own wrapper | free |

The export templates fetch the CLAP headers (1.2.10), the VST3 SDK (v3.8.1_build_84) and the AudioUnitSDK (1.4.0)
at build time from their official repositories; they are not part of Opaque. Opaque's own test build fetches only
the CLAP headers (MIT).

## What is never used
Code, data or text from CDP, Soundshaper, SoundThread, Max/gen~/RNBO, GRM Tools or any other product. These
were studied for ideas only (features, workflows, documented behaviour). Cmajor (GPL/commercial) and Faust
(GPL compiler) are not embedded: their licences do not fit a free closed-source app, and the language is ours.
