# Custom Video Player

## Stage 1
HTML & CSS layout complete (custom controls visually present).

## Stage 2
Canvas API: custom seek timeline drawn using `<canvas>`.
- Shows played progress and knob based on `currentTime / duration`
- Updates while playing
- Supports seeking by clicking the timeline
- Keyboard seeking supported (left/right, home/end)

## Stage 3 (Audio API)
Web Audio API implementation (simple):
- AudioContext created on user gesture
- `createMediaElementSource(video)` routes the video audio into Web Audio
- GainNode controls volume (slider) and mute
- AnalyserNode drives:
  - Live “wave bars” visualizer (canvas)
  - Volume meter (RMS level)

Project by Diaconu Sebastian and Popescu Horia Nicolae group 1104
