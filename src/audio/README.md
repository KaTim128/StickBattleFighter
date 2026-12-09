# src/audio
**Owner:** Rendering Specialist (2D) until an audio owner is assigned. Original sound synthesised at runtime with the Web Audio API (TD-033, TD-051): no audio files, and no music.

**Key interfaces:**
- `SoundBoard`: `unlock()` on first input, `play(id)`, `muted`, `setVolume`; `hasSound(id)`. Sound ids come from impact profiles (`src/data/combat/impacts.ts`), ability sound hooks and the KO (`ko`, `dust`).
- `AmbiencePlayer` (`ambience.ts`): `attach`, `play(AmbienceDef)`, `setMuted`, `setVolume`. It plays the soundscapes in `src/data/audio/ambiences.ts`.
- `custom-sounds.ts`: admin-uploaded replacements for any sound id (IndexedDB file, localStorage list; about 2 MB cap). `SoundBoard.play` plays the replacement instead of the synthesised recipe (never both); `sound-catalogue.ts` lists the replaceable ids per fighter (activation, execute, hit) for the Admin Console's Assets > Audio pane.
- `pauseAudioWhenHidden`: silences the game while its tab is hidden.
- `HideSeekAudio` (`hide-seek-audio.ts`): the Hide and Seek mode's positional horror sound (footsteps, doors, hiding, thrown objects, heartbeat, stingers); `spatialise` is the pure pan, level and muffle rule shared with the hunter's hearing.
