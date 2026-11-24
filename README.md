# Christmas Night: living room loop

A cozy animated Christmas living room, late on Christmas night after everyone
has gone to bed. It's meant as the picture behind a long ambient music video.

Everything that moves repeats on a 120-second cycle, so the rendered clip loops
with no visible seam:

- snow falling past the window, twinkling stars, chimney smoke from a house
- a tiny sleigh crossing the moon (once a loop, around 1:06)
- the fire flickering and throwing warm light into the room, rising sparks
- tree lights, the star, mantel garland lights and candles twinkling
- the clock's second hand (frozen at 11:52)
- a sleeping ginger cat breathing, an ear twitch (0:48) and a tail flick (1:35)
- LEDs on the little modular synth pulsing in time

## Use

Open `index.html` in a browser to watch it live.

Render the loop (uses the installed Google Chrome headless, plus ffmpeg):

```bash
node render.mjs
```

That writes `christmas-night-loop.mp4` (1920x1080, 30 fps, 2 minutes).
Make a 2-hour version without re-encoding:

```bash
ffmpeg -stream_loop 59 -i christmas-night-loop.mp4 -c copy christmas-night-2hr.mp4
```

Quick stills: `node render.mjs --stills 0,66,95`
