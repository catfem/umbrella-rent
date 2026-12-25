import type { PublicStatus, WeatherView } from '@ckasa/core';
import { createContext, type EngineOptions } from './context.ts';
import { Fleet } from './fleet.ts';
import { Rentals } from './rentals.ts';
import { Stations } from './stations.ts';
import { Users } from './users.ts';
import { models, stationViews } from './views.ts';

/** Everything the system knows how to do, with no HTTP, no sockets and no Node: the server and the demo share it. */
export class Engine {
  readonly ctx: ReturnType<typeof createContext>;
  readonly users: Users;
  readonly rentals: Rentals;
  readonly stations: Stations;
  readonly fleet: Fleet;
  weather: WeatherView | null = null;

  constructor(readonly options: EngineOptions) {
    this.ctx = createContext(options);
    this.users = new Users(this.ctx);
    this.rentals = new Rentals(this.ctx, this.users);
    this.stations = new Stations(this.ctx, this.rentals);
    this.fleet = new Fleet(this.ctx, this.rentals);
  }

  status(school: string): PublicStatus {
    return { school, stations: stationViews(this.ctx), models: models(this.ctx), weather: this.weather, updatedAt: this.ctx.now() };
  }
}

export * from './context.ts';
export { models, stationViews, rentalView, openRentalView } from './views.ts';
export { qrCodeAt } from './stations.ts';
