export type Alignment = {
  characters?: string[];
  character_start_times_seconds?: number[];
  character_end_times_seconds?: number[];
};

export type AvatarHandles = {
  jaw: HTMLCanvasElement;
  sprite: HTMLElement;
  video: HTMLVideoElement;
};
