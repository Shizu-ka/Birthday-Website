
/* =========================================================================
   config.js - Birthday Website V3
   Personalised birthday surprise for Hariharan
   ========================================================================= */

window.BDAY_CONFIG = {

  /* ---------- 1. Who it's for --------------------------------------------- */
  name: "Hariharan",
  nickname: "Hari",
  lights: "HBD HARI",
  portrait: "assets/images/person.png",

  /* ---------- 2. Who it's from -------------------------------------------- */
  from: "Delulu",
  replyLink: "",

  /* ---------- 3. Dates and clocks ----------------------------------------- */
  birthdayDate: "2026-12-24",
  locale: "en-IN",
  clock: "12h",

  /* ---------- 4. The cake -------------------------------------------------- */
  age: 27,
  candles: 5,

  /* ---------- 5. Photos ---------------------------------------------------- */
  photos: [
    { src: "assets/images/photo1.jpg", caption: "" },
    { src: "assets/images/photo2.jpg", caption: "" },
  ],

  /* ---------- 6. Music ----------------------------------------------------- */
  music: {
    src: "assets/audio/hbd.mp3",
    volume: 0.9,
    nameAt: 50.36,
    beat: 0.673,
    songLength: 77.45
  },

  /* ---------- 7. Your message --------------------------------------------- */
  message: `
Happy 27th birthday nga

Intha Year Mattum ilama ini vara pora elam years um nallathavey nenga asai patamari amaiyum

Ethukum Feel Pannama irunga elamey nenga asai patamari life pogum sikirama

that's why
Let's make it...
the best celebration ever

and let me share...
a piece of happiness to you
I made all this...
as a birthday present to you

I'm glad we met on zzz
thanks for the friendship we made
thanks for everything

I wish you all the best
May your life be at ease
May all your wishes come true

Remember
your ambitions
you live as a free bird...
flying in the blue sky

Now things are different...
real story of your life
is just about to begin
indeed..

but...
don't worry

because...
God has your back

and
this year will be better
and I hope
you'll find...
happiness along the way

keep your spirit up
enjoy every single moment...
that you experience today

fill it with your most beautiful smile
and make it the best memory..

lastly...
I'd like to wish you one more time
a very happy birthday Hari ❤️
`,

  /* ---------- 8. Analytics ----------------------------------------------- */
  googleAnalyticsId: "G-8SQ2H9J48M",

  /* ---------- 9. Every word on the screen ------------------------------- */
  ui: {
    meta: {
      title: "Happy 27th birthday, {name}"
    },

    chrome: {
      slate: "Page {n} of {total}",
      soundHint: "(Sound on, if you can)",
      pauseMusic: "Pause music",
      playMusic: "Play music"
    },

    countdown: {
      slug: "INT. A DARK ROOM — NOT YET",
      lead: "Not yet, {nickname}.",
      line: "This room opens at midnight on your birthday.",
      oneDay: "{n} DAY",
      manyDays: "{n} DAYS",
      hint: "(Leave this open. It starts by itself.)",
      timerLabel: "Time left until midnight"
    },

    dark: {
      slug: "One Little Surprise For You",
      leadOfficial: "Happy 27th birthday, {name}!",
      leadToday: "Happy 27th birthday, {name}!",
      leadDefault: "Happy 27th birthday, {name}!",
      line: "Every light in here is yours to turn on.",
      cordLabel: "Pull for the lights",
      cordAria: "Pull the cord to turn on the lights",
      cordHint: "(A tap works too.)",
      lightsUp: "(Lights up. It's all for you.)",
      midnight: "(You came at midnight. Of course you did.)",
      playRecord: "Put the record on"
    },

    record: {
      playing: "(It's your song today.)",
      blocked: "(No sound? Tap Play music, up top.)",
      missing: "(The record's quiet tonight. The show goes on.)",
      projectorOn: "Turn on the projector"
    },

    projector: {
      starring: "STARRING",
      portraitAlt: "{name}",
      next: "Next photo",
      back: "Back",
      skip: "Skip to the cake",
      counter: "Photo {n} / {total}",
      photoAlt: "Photo {n} of {total}",
      captionHint: "(add a caption in config.js)",
      bringCake: "Bring out the cake"
    },

    cake: {
      enter: "(Candles first. Then a wish.)",
      strike: "Strike a match",
      strikeHint: "(Tap it, or swipe the match along the box.)",
      light: "Light the candles",
      lightHint: "(Touch the flame to each wick, or tap Light the candles.)",
      counter: "{n} of {total} lit",
      candleAria: "Light candle {n} of {total}",
      wish: "Make a wish. Take your time.",
      hold: "Hold to blow out the candles",
      holdLonger: "Hold it a little longer.",
      useMic: "or blow into your mic",
      micNote: "(Nothing is recorded.)",
      listening: "Blow now. I'm listening.",
      micFailed: "Couldn't hear you. Hold the label instead."
    },

    peak: {
      title: "Happy birthday,",
      wishMade: "(Wish made at {time}. Don't tell anyone.)",
      openCard: "Open your card",
      encore: "Light your name again",
      sr: "Happy birthday, {name}. Your name is in lights.",
      srCustom: "Happy birthday, {name}. The sign says {lights}."
    },

    card: {
      next: "Next card",
      back: "Back",
      counter: "{n} / {total}",
      cardLabel: "Card {n} of {total}",
      lightsOff: "Turn off the lights",
      readAll: "Read it all at once"
    },

    letter: {
      heading: "For {nickname}",
      stamp: "({date} · {time})",
      signoff: "— {from}",
      save: "Save it as a picture",
      saved: "(Saved. Look in your downloads.)",
      savedIos: "(Press and hold the picture to keep it.)",
      close: "Close",
      fileName: "a-letter-for-{name}"
    },

    curtain: {
      direction: "(The show's over. One light stays on for you.)",
      title: "Happy birthday, {name}.",
      playbill: "Opening night · {date} · {time}",
      credit: "Lights, music and words by {from}.",
      replay: "Start from the top",
      relight: "or light the candles again",
      reply: "Write back to {from}",
      replyNoName: "Write back"
    },

    rehearsal: {
      heading: "REHEARSAL NOTES",
      start: "(Tap anywhere to start the show.)",
      roll: "(Rehearsal: {scene}. Tap anywhere to roll.)",
      photoFailed: "{file} didn't load, so it's skipped.",
      tooManyPhotos: "Only the first 12 photos are shown.",
      portraitFailed: "{file} didn't load. The Starring slide shows the name only.",
      musicFailed: "{file} didn't load. The show runs without music.",
      songSync: "Your song isn't {seconds} seconds long, so the big moment restarts it from the top.",
      signTrimmed: "The sign fits 20 characters, so it shows “{lights}”.",
      signEmoji: "The sign can't light up emoji (a heart works), so it shows “{lights}”.",
      signSmall: "On phones the sign comes out small. A shorter word, or two words, reads bigger.",
      dateInvalid: "birthdayDate “{value}” isn't a date like 2026-12-01, so there's no countdown.",
      cardSplit: "A card had more than 5 lines, so it was split to fit.",
      replyRefused: "replyLink should start with https://, so the Write back button is hidden.",
      missingText: "Some words are missing in config.js: {key}.",
      unknownWord: "{key} has {word}, which the page doesn't know, so it's left out. Check the spelling."
    }
  }
};
