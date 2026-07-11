import { ConstructionExecution } from "../src/core/execution/ConstructionExecution";
import {
  Game,
  Player,
  PlayerInfo,
  PlayerType,
  UnitType,
} from "../src/core/game/Game";
import { GameID } from "../src/core/Schemas";
import { setup } from "./util/Setup";
import { executeTicks } from "./util/utils";

const gameID: GameID = "game_id";
let game: Game;
let player: Player;
let waterTileIdx = 0;

function allWaterTiles(game: Game): { x: number; y: number }[] {
  const tiles: { x: number; y: number }[] = [];
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < 16; y++) {
      try {
        const tile = game.ref(x, y);
        if (game.isWater(tile)) tiles.push({ x, y });
      } catch {
        // Skip invalid coords
      }
    }
  }
  return tiles;
}

function nextWaterTile(game: Game) {
  const tiles = allWaterTiles(game);
  if (tiles.length === 0) throw new Error("No water tile found on map");
  const { x, y } = tiles[waterTileIdx % tiles.length];
  waterTileIdx++;
  return game.ref(x, y);
}

function buildMineOnWater(game: Game, player: Player): void {
  const tile = nextWaterTile(game);
  player.buildUnit(UnitType.NavalMine, tile, {});
  executeTicks(game, 1);
}

describe("NavalMine", () => {
  describe("placement", () => {
    beforeEach(async () => {
      waterTileIdx = 0;
      game = await setup(
        "half_land_half_ocean",
        { instantBuild: true },
        [new PlayerInfo("player_id", PlayerType.Human, null, "player_id")],
      );
      player = game.player("player_id");
      player.addGold(10_000_000n);
      // Give the player tiles so isAlive() returns true (required by canBuild)
      player.conquer(game.ref(1, 1));
    });

    test("can be built on any water tile", () => {
      const waterTile = nextWaterTile(game);
      const spawn = player.canBuild(UnitType.NavalMine, waterTile);
      expect(spawn).not.toBe(false);
    });

    test("cannot be built on land", () => {
      const spawn = player.canBuild(UnitType.NavalMine, game.ref(1, 1));
      expect(spawn).toBe(false);
    });

    test("mine is created as a unit", () => {
      buildMineOnWater(game, player);
      const mines = player.units(UnitType.NavalMine);
      expect(mines).toHaveLength(1);
    });
  });

  describe("cost scaling", () => {
    beforeEach(async () => {
      waterTileIdx = 0;
      game = await setup(
        "half_land_half_ocean",
        { infiniteGold: false, instantBuild: true },
        [new PlayerInfo("player_id", PlayerType.Human, null, "player_id")],
      );
      player = game.player("player_id");
      player.addGold(10_000_000n);
      player.conquer(game.ref(1, 1));
    });

    test("first mine costs 50k", () => {
      const cost = game.unitInfo(UnitType.NavalMine).cost(game, player);
      expect(cost).toBe(50_000n);
    });

    test("mines 2-8 cost 100k", () => {
      buildMineOnWater(game, player);
      const cost = game.unitInfo(UnitType.NavalMine).cost(game, player);
      expect(cost).toBe(100_000n);
    });

    test("mines 9+ cost 1M", () => {
      for (let i = 0; i < 8; i++) {
        buildMineOnWater(game, player);
      }
      const cost = game.unitInfo(UnitType.NavalMine).cost(game, player);
      expect(cost).toBe(1_000_000n);
    });
  });

  describe("construction", () => {
    beforeEach(async () => {
      waterTileIdx = 0;
      game = await setup(
        "half_land_half_ocean",
        { instantBuild: false, infiniteGold: true },
        [new PlayerInfo("player_id", PlayerType.Human, null, "player_id")],
      );
      player = game.player("player_id");
      player.conquer(game.ref(1, 1));
    });

    test("naval mine has construction duration", () => {
      const info = game.unitInfo(UnitType.NavalMine);
      expect(info.constructionDuration).toBe(50); // 5 seconds * 10 ticks/sec
    });

    test("naval mine is under construction during build", () => {
      const waterTile = nextWaterTile(game);

      game.addExecution(
        new ConstructionExecution(player, UnitType.NavalMine, waterTile),
      );

      // Tick 1: init. Tick 2: tick() builds the mine and starts construction.
      executeTicks(game, 2);
      const mines = player.units(UnitType.NavalMine);
      expect(mines).toHaveLength(1);
      expect(mines[0].isUnderConstruction()).toBe(true);

      // After construction completes (50 ticks to decrement + 1 to complete)
      executeTicks(game, 51);
      expect(mines[0].isUnderConstruction()).toBe(false);
    });
  });

  describe("feature flag", () => {
    beforeEach(async () => {
      waterTileIdx = 0;
      game = await setup(
        "half_land_half_ocean",
        { instantBuild: true, disabledUnits: [UnitType.NavalMine] },
        [new PlayerInfo("player_id", PlayerType.Human, null, "player_id")],
      );
      player = game.player("player_id");
      player.addGold(10_000_000n);
      player.conquer(game.ref(1, 1));
    });

    test("cannot build naval mine when disabled", () => {
      const waterTile = nextWaterTile(game);
      const spawn = player.canBuild(UnitType.NavalMine, waterTile);
      expect(spawn).toBe(false);
    });
  });

  describe("MineExecution", () => {
    beforeEach(async () => {
      waterTileIdx = 0;
      game = await setup(
        "half_land_half_ocean",
        { instantBuild: true },
        [new PlayerInfo("player_id", PlayerType.Human, null, "player_id")],
      );
      player = game.player("player_id");
      player.addGold(10_000_000n);
      player.conquer(game.ref(1, 1));
    });

    test("mine becomes inactive when deleted", () => {
      buildMineOnWater(game, player);

      const mines = player.units(UnitType.NavalMine);
      expect(mines).toHaveLength(1);
      expect(mines[0].isActive()).toBe(true);

      // Delete the mine
      mines[0].delete(false);
      executeTicks(game, 1);

      expect(mines[0].isActive()).toBe(false);
    });
  });
});
