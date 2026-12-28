[![Nodosaur: my face is the gamepad](pictures/cover.png)](https://www.youtube.com/watch?v=-39IZLVhRfU)

[Watch it being played](https://www.youtube.com/watch?v=-39IZLVhRfU) (two minutes)

# Nodosaur

A game controller you work with your face, by Berat Yurgiden, for anyone who can't or doesn't want to use their hands. Turn your head, raise your eyebrows or open your mouth, and the game gets a key press.

It does not come with a game. It plays the ones people already play: open Crossy Road, Monkey Mart, Cat Pizza, My Perfect Hotel or Hill Climb Racing from the menu, play chess against the computer, or paste the link of any browser game.

## How it plays

| | Playing | Pointer |
|---|---|---|
| Head left, right, up, down | the keys of that game; in Crossy Road, chin up hops too | the pointer glides that way |
| Eyebrows up | the keys of that game | click |
| Mouth open | calls the pointer, or a key | back to playing |
| Look away for a moment | the menu | the menu |

Lean your head a little and the pointer glides that way, slowly; head back in the middle and it stops. It has a speed limit, and stands still while the face clicks. Lost? Open your mouth and the pointer is back where you last clicked, which is usually "play again". It also reaches the app's own buttons, Close among them. You try it on three buttons before your first game. The app's own menus need no hands either: one turn of the head goes one button further, and eyebrows that stay up fill a circle that chooses it. Lower them early and nothing happens. The mouse and the arrow keys work there too. Walking games know one speed, so for a small lean the app lets go of the arrow and presses it again a few times a second: small lean, slow walk. It lets go as soon as the head starts back. While a game is open you see yourself beside it, with Nod doing the same underneath ("Your picture" under Settings makes that small). Under Settings you choose how light each movement may be, what it presses, and the pointer's speed and way of moving; every change works at once. Starting the app and pasting a new link do take a hand, for now.

"Add your own game" takes any link, a name and a kind: steps, walking, driving or mouse. That gives it a first set of movements, and it stays in the menu until you change or delete it. The games that came with the app can get another link as well. Some sites refuse to open inside another program; for those, More has "Play another program instead", which sends the keys to your own browser (Windows only).

Others solved parts of this before, and it shows here. In [a York University study](https://www.yorku.ca/mack/hcii2017.html), moving the pointer with the head's position missed 7.6% of targets and with its angle 25.7%. [Project Gameface](https://github.com/google/project-gameface) and [Enable Viacam](https://github.com/cmauri/eviacam) follow the head directly too. Under Settings the pointer can do that here as well, but in my own trials it was far too fast to control, so the slow glide comes first. The steadying of the direct one is the [1€ filter](https://gery.casiez.net/1euro/) by Casiez, Roussel and Vogel.

Any movement can press any key. Pick the movement, press the key; it is kept for that game.

## What the face signals do

Presage SmartSpectra reads the face. The app uses three of its signals:

- **Face landmarks** become head turns, nods, raised brows and an open mouth, scaled to your own face. The first half minute learns how far *you* move. Before a game you try each button, and a movement that doesn't get through is made easier on the spot.
- **Talking** and **expressions** hold presses back. Talking and laughing move the same muscles as playing does, so without them a chat with a friend plays the game for you. "Test it" in the menu counts both, with and without this filter, on your own face.

If your movements get smaller over a long game, the app asks for less.

## Run it

Windows 10 or 11, a webcam, [Node.js](https://nodejs.org) 22 or newer, and a Presage API key (create an account at <https://physiology.presagetech.com/auth/register>).

```
npm install
npm start
```

Paste the key into the app. It is never written to a file unless you tick "Remember it", and then it is encrypted by Windows. "Look around without a camera" runs everything with a pretend face on the number keys, with no key and no measuring time used.

`npm test` runs the tests of the movement logic.

The game window should also work on macOS and Linux, but that has not been tried with a real face. Sending keys to *other* programs works on Windows only.

## Good to know

- Presage counts measuring time. The camera goes off by itself after a minute without a face, and the bottom line shows how long has been measured.
- If the computer is too busy or the internet drops, the SDK ends the session. Presage advises against restarting without asking. That would need a hand, so this app picks up again by itself, at most five times in ten minutes, and says so before the camera comes on.
- One movement is one press. There is no autoplay and no turbo. Don't use it where a game's rules forbid other input devices.
- The games belong to their makers and open as their own web pages, ads included. This project is not connected to them.
- It is for play. It is not a medical device and says nothing about your health.

What happens to your data is in [TERMS.md](TERMS.md).

## Inside

`camera.js` and `pump.js` take small frames off the webcam in a worker, `reader.js` hands them to SmartSpectra in the main process, `face.js` turns 478 points into a few movements, `gestures.js` decides what is a press, `glide.js` glides the pointer the way the head leans (`follow.js` is the direct way, under Settings), `feel.js` keeps the settings, `mine.js` the player's own games, and `gameview.js` gives it all to the game.

Nod, the T-Rex who copies your face, is drawn live with three.js from the shapes in `nod.mjs`; `electron pictures.js` makes the small pictures on the buttons. The lettering is Figtree (`fonts/OFL.txt`).

Made by Berat Yurgiden. MIT licence, © 2026 Berat Yurgiden. The Presage SDK has its own licence.
