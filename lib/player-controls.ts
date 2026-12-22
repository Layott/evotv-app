/** What a watch party needs from a player, the same for the native one and the browser one. */
export interface PlayerControls {
  /** False until the player can be read and moved. */
  ready(): boolean;
  playing(): boolean;
  position(): number;
  duration(): number;
  seek(sec: number): void;
  play(): void;
  pause(): void;
}
