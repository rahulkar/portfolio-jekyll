// The footer's readout: a 16 x 2 character LCD like the one on the 6502
// board in the About photo, drawn on a canvas. It starts with what that
// display shows, then gives the time in Kolkata and what this page cost to
// load, and clicking cycles through a simulated W65C02S bus/register readout.
// The command menu (Ctrl+K) can also write custom text via "lcdwrite".
import { istNow, hhmm } from "./clock.js";
import { measure } from "./page-weight.js";

var COLS = 16;
var ROWS = 2;
var PITCH = 3;      // one dot and the gap after it, in CSS px
var DOT = 2;
var ADVANCE_X = 17; // five dots and the space between characters
var ADVANCE_Y = 27; // eight dots and the space between the rows
var PAD = 9;
var WIDTH = 287;
var HEIGHT = 68;

// 5 x 7 glyphs, one base-32 digit per row of dots, top row first (0-v).
var GLYPHS = {
  " ": "0000000", "!": "4444404", "\"": "aa00000", "#": "avava0a", "$": "4fggf14",
  "%": "o924930", "&": "c94caj0", "'": "4480000", "(": "2488842", ")": "8422248",
  "*": "04e4a00", "+": "044v440", ",": "0000048", "-": "000v000", ".": "00000cc",
  "/": "1248g00",
  "0": "ehjlphe", "1": "4c4444e", "2": "eh1248v", "3": "v2421he", "4": "26aiv22",
  "5": "vgu11he", "6": "68guhhe", "7": "v124888", "8": "ehhehhe", "9": "ehhf12c",
  ":": "0cc0cc0", ";": "0cc0480", "<": "2484200", "=": "00v0v00", ">": "8424800",
  "?": "eh12404", "@": "ehjpjg6",
  "A": "ehhvhhh", "B": "uhhuhhu", "C": "ehggghe", "D": "uhhhhhu", "E": "vgugggv",
  "F": "vgugggg", "G": "ehgiihf", "H": "hhhvhhh", "I": "e44444e", "J": "1111hhc",
  "K": "hikokih", "L": "ggggggv", "M": "hrlhghh", "N": "hljnhhh", "O": "ehhhhhe",
  "P": "uhhukgg", "Q": "ehhhjhd", "R": "uhhukih", "S": "fgge11u", "T": "v444444",
  "U": "hhhhhhe", "V": "hhhhha4", "W": "hhhhlrh", "X": "hha4ahh", "Y": "hha4444",
  "Z": "v1248gv",
  "[": "e88888e", "\\": "g842100", "]": "e22222e", "^": "4a00000", "_": "000000v",
  "`": "8400000",
  "a": "00e1fhf", "b": "ggmphhu", "c": "00egghe", "d": "11dhihf", "e": "00ehvge",
  "f": "694e444", "g": "00fhhfe", "h": "ggmphhh", "i": "40c444e", "j": "206222c",
  "k": "ggikoki", "l": "c44444e", "m": "00qllhh", "n": "00ehhhh", "o": "00ehhhe",
  "p": "00uhhkg", "q": "00djf11", "r": "00mpggg", "s": "00ege1u", "t": "88s8896",
  "u": "00hhhjd", "v": "00hhhha", "w": "00hhlla", "x": "00ha4ah", "y": "00hhhfe",
  "z": "00v248v",
  "{": "648c446", "|": "4444444", "}": "c42624c", "~": "0a50000",
};

function centre(text) {
  var gap = Math.max(0, COLS - text.length);
  var left = Math.floor(gap / 2);
  return new Array(left + 1).join(" ") + text + new Array(gap - left + 1).join(" ");
}

function padRight(text) {
  return (text + new Array(COLS + 1).join(" ")).slice(0, COLS);
}

function hex2(n) {
  return (n & 255).toString(16).toUpperCase().padStart(2, "0");
}

function hex4(n) {
  return (n & 65535).toString(16).toUpperCase().padStart(4, "0");
}

// The first of the candidates that fits on a row.
function fit(candidates) {
  for (var i = 0; i < candidates.length; i++) if (candidates[i].length <= COLS) return candidates[i];
  return candidates[candidates.length - 1].slice(0, COLS);
}

function formatCustom(str) {
  var clean = String(str || "").replace(/[\r\n]+/g, " ").trim();
  if (!clean) return null;
  if (clean.length <= COLS) return [centre(clean), padRight("")];
  var cut = clean.lastIndexOf(" ", COLS);
  if (cut < 6) cut = COLS;
  return [padRight(clean.slice(0, cut)), padRight(clean.slice(cut).trim())];
}

export function initLcd(doc) {
  var canvas = doc.querySelector("[data-lcd]");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var look = window.getComputedStyle(canvas);
  var bg = look.getPropertyValue("--lcd-bg").trim() || "#9CBF2A";
  var on = look.getPropertyValue("--lcd-on").trim() || "#1B2A0A";
  var off = look.getPropertyValue("--lcd-off").trim() || "rgba(27,42,10,0.1)";
  var still = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var board = [centre("6502 SBC"), "www.rahulkar.com"];
  var weight = "";
  var custom = null;
  // Screens: 0 = board, 1 = Kolkata time + page weight, 2 = W65C02S bus/registers, 3 = custom
  var screen = still ? 1 : 0;
  var pc = 0x8000;
  var acc = 0x41;
  var xReg = 0x06;
  var timer = 0;
  var boardTimer = 0;

  var dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(WIDTH * dpr);
  canvas.height = Math.round(HEIGHT * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  function rows() {
    if (screen === 3 && custom) return custom;
    if (screen === 0) return board;
    if (screen === 2) {
      return [
        padRight("PC:" + hex4(pc) + " A:" + hex2(acc) + " X:" + hex2(xReg)),
        padRight("65C02  NV-bdIzc"),
      ];
    }
    var time = hhmm(istNow());
    return ["Kolkata" + new Array(COLS - 7 - time.length + 1).join(" ") + time, weight];
  }

  function draw() {
    var text = rows();
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var glyph = GLYPHS[(text[r] || "").charAt(c)] || GLYPHS[" "];
        for (var y = 0; y < 8; y++) {
          var bits = y < 7 ? parseInt(glyph.charAt(y), 32) : 0;
          for (var x = 0; x < 5; x++) {
            ctx.fillStyle = bits & (16 >> x) ? on : off;
            ctx.fillRect(PAD + c * ADVANCE_X + x * PITCH, PAD + r * ADVANCE_Y + y * PITCH, DOT, DOT);
          }
        }
      }
    }
  }

  // On the minute, like the datum's tick.
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (screen === 2) {
        pc = (pc + 3) & 0xffff;
        acc = (acc + 7) & 0xff;
      }
      draw();
      schedule();
    }, 60000 - (Date.now() % 60000) + 40);
  }

  function weigh() {
    var w = measure();
    if (!w) return;
    var kb = w.bytes < 1024 ? w.bytes + "b" : Math.round(w.bytes / 1024) + "kb";
    weight = centre(fit([
      kb + " " + w.requests + "req " + w.ms + "ms",
      kb + " " + w.requests + "rq " + w.ms + "ms",
      kb + " " + w.ms + "ms",
      kb,
    ]));
    draw();
  }

  draw();
  doc.documentElement.classList.add("has-lcd");
  schedule();

  function loaded() {
    setTimeout(weigh, 0);
    // The board's own message holds for a moment, then the readings take over.
    if (screen === 0) boardTimer = setTimeout(function () { screen = 1; draw(); }, 2400);
  }
  if (doc.readyState === "complete") loaded();
  else window.addEventListener("load", loaded);

  canvas.addEventListener("click", function () {
    clearTimeout(boardTimer);
    if (screen === 2) {
      pc = (pc + 0x0d) & 0xffff;
      acc = (acc + 0x13) & 0xff;
      xReg = (xReg + 1) & 0xff;
    }
    screen = custom ? (screen + 1) % 4 : (screen + 1) % 3;
    draw();
  });

  doc.addEventListener("lcdwrite", function (e) {
    clearTimeout(boardTimer);
    var detail = e && e.detail ? e.detail : {};
    var next = formatCustom(detail.text);
    if (next) {
      custom = next;
      screen = 3;
    } else {
      screen = (screen + 1) % (custom ? 4 : 3);
    }
    draw();
  });

  doc.addEventListener("visibilitychange", function () {
    if (doc.hidden) clearTimeout(timer);
    else { draw(); schedule(); }
  });
}
