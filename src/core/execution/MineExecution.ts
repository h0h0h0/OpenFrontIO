import { Execution, Game, Unit } from "../game/Game";

export class MineExecution implements Execution {
  private active: boolean = true;

  constructor(private mine: Unit) {}

  init(_mg: Game, _ticks: number): void {}

  tick(_ticks: number): void {
    if (!this.mine.isActive()) {
      this.active = false;
      return;
    }

    // Do nothing while the structure is under construction
    if (this.mine.isUnderConstruction()) {
      return;
    }

    // Collision detection deferred to later feature slice
  }

  isActive(): boolean {
    return this.active;
  }

  activeDuringSpawnPhase(): boolean {
    return false;
  }
}
