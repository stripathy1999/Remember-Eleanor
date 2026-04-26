# tools/ — Remember Eleanor operator scripts

Stand-alone scripts that aren't part of the runtime backend. Each one is
explicitly invoked by a human (or by another machine) — never auto-run by the
server.

## Setup (one-time)

```bash
cd tools
npm install
```

## `build-eleanor-audio.js`

Generates the four canonical voice clips and uploads them to Cloudinary with
deterministic public_ids, then patches `ai-prompts/audio-manifest.js`.

Reads ElevenLabs + Cloudinary creds from `../backend/.env`. Voice IDs come from
either env (`ELEANOR78_VOICE_ID`, `YOUNG_ELEANOR_VOICE_ID`, `NARRATOR_VOICE_ID`)
or CLI flags.

```bash
cd tools

# preview the plan (no API calls)
npm run build-audio:dry -- --eleanor78=xi_a --young=xi_b --narrator=xi_c

# do it
node build-eleanor-audio.js \
  --eleanor78=xi_voice_id_for_eleanor_78 \
  --young=xi_voice_id_for_young_eleanor_35 \
  --narrator=xi_voice_id_for_narrator
```

Re-running is safe — Cloudinary `overwrite=true` keeps the same public_ids,
only the underlying mp3 changes. Local mp3s are cached under
`tools/audio-cache/` so a re-upload doesn't burn ElevenLabs quota; pass
`--no-cache` to disable, or `--reuse` to upload from cache without regenerating.

Single clip:

```bash
node build-eleanor-audio.js --only=ELEANOR_PUZZLE_HINT --young=xi_b
```

## `cloudinary-upload-widget.html`

Browser fallback for the same uploads when running the Node pipeline isn't
viable (CI without secrets, demo prep on a non-dev box, etc.). Open the file
in a browser, pick the target public_id, click upload. Requires the unsigned
preset `remember_eleanor_unsigned` to exist in Cloudinary first.
