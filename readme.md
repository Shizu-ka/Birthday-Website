# ⭐⭐ Give a star if you are helped by this repo 🙏⭐⭐
# Happy Birthday

<img width="1440" height="900" alt="preview" src="assets/images/preview-v3.jpg" />


## A Happy Birthday surprise in HTML5, CSS3 and JavaScript.

URL: http://tiny.cc/brthday-web

Technology Used: HTML5 CSS3 JavaScript (no jQuery, no Bootstrap, nothing to install)

## UPDATE V.3 · "Your Name in Lights"
- A brand new show. She opens a dark room, and every light in it is hers to turn on: the string lights, the record, the projector and the candles.
- She makes a wish and blows out the candles (hold the button, or blow into the mic). The room goes dark... then her name lights up in bulbs while the song sings it. 💡
- Works on phones now! Made phone-first, and it still looks good on tablets and desktop.
- Your photos are projected on the wall: 1 to 12 of them, any shape, never cropped.
- Your message comes on hand-lettered cue cards she flips herself, and she can save the whole letter as a picture.
- Optional countdown that keeps the page locked until midnight on her birthday.
- Optional "Write back" button at the end that opens your WhatsApp (or any link).
- Everything you change is in ONE file: config.js. No more digging through index.html.
- Still just files: double-click index.html, or put it on GitHub Pages.
- Respects "reduce motion", works with a keyboard, and pauses when the tab is hidden.

## UPDATE V.2
- Reorganized Files, assets, css, js.
- Added an album which contains all photos with your love one.
- Added zoom to album photos.
- Improved UI.
- Changed font.
- Fixed Bug.
## Old Looks
<img width="1440" height="900" alt="preview" src="https://github.com/user-attachments/assets/264fa78c-3edb-48ca-9f4a-2816e92e3d72" />

You can find the legacy codes on https://github.com/Shizu-ka/Birthday-Website/tree/legacy

The V.2 codes (jQuery + Bootstrap) are still here: https://github.com/Shizu-ka/Birthday-Website/tree/3c757f5

## Future Plan
- ~~idk maybe make the website responsive or just block usage on mobile.~~ Done in V.3 🎉

## FAQ
<sub>Click a question to open it.</sub>

<details>
<summary><b>Where do i change things?</b></summary>

```
Only in config.js. Open it with any text editor (Notepad, TextEdit, VS Code...).
Change the words between the quote marks, keep the commas, and save.
Then open index.html?preview in your browser to check everything.
You never need to touch index.html, the css or the js.
```

</details>

<details>
<summary><b>How can i change the name?</b></summary>

```
config.js, part 1:
  name: "Baabyy",      her name, shown all through the show
  nickname: "Baby",    used for "Not yet, Baby." and "For Baby" on the letter ("" = her name)
```

</details>

<details>
<summary><b>How can i change the alphabet on the baloons?</b></summary>

```
No more balloons in V.3, her name lights up in bulbs instead!
By default the lights spell her name. To spell something else, config.js, part 1:
  lights: "HBD BABY",
Up to 20 characters. Accents are fine (JOSÉ, ZOË). Two words can wrap to two lines.
Emoji can't light up and are left out, but a heart works: "HBD BABY ♥".
```

</details>

<details>
<summary><b>How can i change the picture?</b></summary>

```
Put your photos in assets/images, then list them in config.js, part 5:
  { src: "assets/images/photo1.jpg", caption: "The day we met" },
1 to 12 photos, any size and any shape. They are shown whole, never cropped.
caption is optional ("" = no caption).
Tip: keep each photo under ~2000 px and ~1 MB so it opens fast on her phone.
Her picture for the "Starring" slide is portrait: "assets/images/person.png" (part 1).
Heads-up: photo3.jpg to photo5.jpg are copies of photo1.jpg and photo2.jpg. Replace or delete them.
```

</details>

<details>
<summary><b>How can i change the messages?</b></summary>

```
config.js, part 7. Your message sits between two backticks ` ... `
Type it line by line. Leave ONE empty line to start a new card.
Up to 5 lines fit on a card (a longer card is split into smaller cards for you).
No empty lines at all? Then the lines are grouped into cards of about 3.
Apostrophes and emoji are fine. Just never type a backtick inside it.
```

</details>

<details>
<summary><b>The words say her/his - how do I change them?</b></summary>

```
Every word on the screen lives in config.js (mostly part 9, "ui"), and the notes
in config.js talk about "her" (the birthday girl) and "you" (the one who sends it).
Want it the other way round, or for anyone else? Open config.js, search for
her / his / she / he and change the words you see. Keep the quote marks and the
{curly} words. Nothing outside config.js needs to change.
```

</details>

<details>
<summary><b>How can i change the music?</b></summary>

```
Put your mp3 in assets/audio, then in config.js, part 6:
  src: "assets/audio/your-song.mp3",
Leave nameAt, beat and songLength alone. They only fit hbd.mp3, and with another
song the big moment simply restarts your song from the top.
(Advanced: want your song to "sing her name" too? Set nameAt to the second where the
name is sung, beat to the seconds per beat, and songLength to the song's length.)
```

</details>

<details>
<summary><b>How can i put her age on the cake?</b></summary>

```
config.js, part 4:
  age: 24,     number candles "2" and "4"
  age: null,   plain candles instead, as many as candles: 5 (1 to 9)
```

</details>

<details>
<summary><b>Can it stay locked until her birthday?</b></summary>

```
config.js, part 3:
  birthdayDate: "2026-12-01",
Before midnight of that day (on her phone's clock) she sees a countdown,
and the show opens by itself at 00:00. "" = never locked.
To test it before the day, open index.html?preview (it skips the lock).
```

</details>

<details>
<summary><b>How can i add a "Write back" button?</b></summary>

```
config.js, part 2:
  from: "Alex",
  replyLink: "https://wa.me/6281234567890",
At the very end she gets a "Write back to Alex" button that opens your chat.
For WhatsApp, use your number with the country code, no + and no spaces.
Instagram works too: "https://ig.me/m/yourusername"
```

</details>

<details>
<summary><b>How can i translate it or change the words on the buttons?</b></summary>

```
config.js, part 9 ("ui"). Every word on the screen is there.
Change the words but keep the {curly} ones, they are filled in for you.
Set locale (for example "id-ID") and clock ("24h") so dates and times match.
```

</details>

<details>
<summary><b>How can i test the big moment without clicking through everything?</b></summary>

```
index.html?preview       skips the countdown and shows "rehearsal notes" if something needs fixing
index.html?scene=peak    jumps straight to her name in lights (tap once to roll)
Other scenes: dark, record, projector, cake, peak, card, curtain
Quick checks: ?fast=1 (4x speed), ?name=Jose, ?photos=0, ?age=24, ?lines=5, ?audio=0
Testing the mic? Some browsers only allow it from a web address, not a double-clicked file:
run  python3 -m http.server  in this folder and open http://localhost:8000/?preview
```

</details>

<details>
<summary><b>What is googleAnalyticsId?</b></summary>

```
It counts visits with Google Analytics. The id in the file belongs to the original author,
so put your own (G-XXXXXXXXXX) or "" for no tracking at all.
Visits from ?preview and ?scene= are never counted.
```

</details>

<details>
<summary><b>It says "This page couldn't start"</b></summary>

```
There's a typo in config.js. Undo your last change there and reload.
Usual suspects: a missing comma at the end of a line, a missing quote mark,
or a backtick inside your message.
```

</details>

<details>
<summary><b>How do i send it to her?</b></summary>

```
She needs a link. The easiest is GitHub Pages: fork this repo, change config.js,
then Settings > Pages > Deploy from a branch > main, / (root) > Save.
After a minute it's live at https://<your-username>.github.io/Birthday-Website/
The link preview says "A surprise for you", so nothing gets spoiled
(want other words? change <title> and the description lines near the top of index.html).
Then send it at midnight 😉 It's made for phones, and sound on is best.
```

</details>

### LICENSE
<a href="https://creativecommons.org/licenses/by-nc/4.0/">
  <img width="700" height="189" alt="image" src="https://github.com/user-attachments/assets/079a8923-befa-4be8-be7a-7cbbc7500b5b" />
</a>
<a href="https://creativecommons.org/licenses/by-nc/4.0/">
  <img width="700" height="497" alt="image" src="https://github.com/user-attachments/assets/126d922d-2255-4699-bc8a-355e2b3195d2" />
</a>
