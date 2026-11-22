# manager of robots

A tiny robot town you can watch but can't touch, live at https://managerofrobots.com.

One robot climbs out of a crashed escape pod and starts building: a workbench, then an assembler, then another robot. From there the colony grows on its own, slowly and in real time: sleeping docks, charging pads, sheds, a mine, gardens, windmills, lamp posts, and more robots. Tap a robot or a building to see who it is and who built it. There's nothing to click that changes anything.

- Each browser grows its own colony, saved in localStorage. When you come back, it catches up on the time you were away (up to 30 days).
- Day and night follow your local clock. Most robots sleep from 10pm to 6am; a few night owls keep working.
- Plain static files, no build step: `index.html`, `style.css`, `js/sim.js` (the colony), `js/draw.js` (the pictures), `js/main.js` (loop, camera, cards).
- Font: Patrick Hand (SIL Open Font License, see `fonts/OFL.txt`).
