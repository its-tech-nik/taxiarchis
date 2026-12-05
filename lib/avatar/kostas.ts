import type { Alignment, AvatarHandles } from "@/lib/avatar/types";

const plain = (text: string) =>
  text
    .toLocaleLowerCase("el")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");

export function emotion(text: string): number {
  const words = plain(text);
  if (/ελεος|νευρ|απαραδεκ|κορνα|εκνευρ|προσβολ|μποτιλιαρ/.test(words)) {
    return 3;
  }
  if (/χαχα|αστει|γελα|πλακα|χιουμορ/.test(words)) return 1;
  if (/[;;?]|σιγα μη|αμφιβαλλ|σοβαρα|λαθος/.test(words)) return 2;
  return 0;
}

export function mouth(chars: string[], i: number): number {
  const c = plain(chars[i] || "");
  const pair = plain((chars[i - 1] || "") + c);
  if (/ου$/.test(pair) || /[οωou]/.test(c)) return 3;
  if (/αι$|ει$|οι$/.test(pair)) return 1;
  if (/[αa]/.test(c)) return 2;
  if (/[\sμπβmpb]/.test(c) || !/\p{L}/u.test(c)) return 0;
  return 1;
}

export function tagged(chars: string[]): boolean[] {
  let open = false;
  return chars.map((c) => {
    if (c === "<") open = true;
    const inside = open;
    if (c === ">") open = false;
    return inside;
  });
}

/** Port of vendor/commit-2026-avatar/kostas.mjs — element-bound, safe for React. */
export function createKostasController(handles: AvatarHandles) {
  const { jaw, sprite } = handles;
  const surfaceOrNull = jaw.getContext("2d");
  if (!surfaceOrNull) {
    throw new Error("Jaw canvas has no 2d context.");
  }
  const surface: CanvasRenderingContext2D = surfaceOrNull;

  const poses: HTMLCanvasElement[] = [];
  const portrait = new Image();
  portrait.onload = () => {
    const crop = document.createElement("canvas");
    crop.width = jaw.width;
    crop.height = jaw.height;
    const painter = crop.getContext("2d");
    if (!painter) return;
    painter.translate(80, 50);
    painter.rotate(-Math.PI / 12);
    painter.drawImage(portrait, -1104, -691);

    for (const opening of [0, 4, 12, 8]) {
      const tile = document.createElement("canvas");
      tile.width = crop.width;
      tile.height = crop.height;
      const ctx = tile.getContext("2d");
      if (!ctx) continue;
      ctx.drawImage(crop, 0, 0);
      ctx.fillStyle = "#51271c";
      for (let x = 25; x < 135; x++) {
        const curve = Math.sin((Math.PI * (x - 25)) / 110);
        const offset = Math.round(opening * curve);
        if (!offset) continue;
        const seam = Math.round(49 + 2 * curve);
        ctx.fillRect(x, seam, 1, offset);
        ctx.drawImage(
          crop,
          x,
          seam,
          1,
          100 - seam,
          x,
          seam + offset,
          1,
          100 - seam - offset,
        );
      }
      poses.push(tile);
    }
  };
  portrait.src = "/img/ride.jpg";

  let frame = 0;

  function pose(row: number, col: number) {
    if (col && poses[col]) surface.drawImage(poses[col], 0, 0);
    else surface.clearRect(0, 0, jaw.width, jaw.height);
    sprite.style.backgroundPosition = `${(col * 100) / 3}% ${(row * 100) / 3}%`;
  }

  function rest() {
    cancelAnimationFrame(frame);
    pose(0, 0);
  }

  function animate(audio: HTMLAudioElement, alignment: Alignment | null, text: string) {
    const row = emotion(text);
    const starts = alignment?.character_start_times_seconds || [];
    const ends = alignment?.character_end_times_seconds || [];
    const chars = alignment?.characters || [];
    const silent = tagged(chars);
    let i = 0;

    function tick() {
      const t = audio.currentTime;
      while (i + 1 < starts.length && starts[i + 1] <= t) i++;
      const speaking =
        !audio.paused && t >= (starts[i] ?? 0) && t < (ends[i] ?? 0) && !silent[i];
      pose(row, speaking ? mouth(chars, i) : 0);
      if (!audio.ended) frame = requestAnimationFrame(tick);
    }

    tick();
  }

  return { animate, rest };
}
