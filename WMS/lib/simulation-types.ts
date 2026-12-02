import type { Location, Lot, Order, Product, State } from "./wms";

export type WarehouseScope = string | "ALL";
export type SimulationModule = "A" | "B" | "C" | "D" | "E";
export type SimulationData = Pick<State, "products" | "warehouses" | "locations" | "lots" | "orders" | "purchaseOrders" | "rackGrids" | "layoutBlocks" | "layoutSections">;
export type SimulationSnapshot<TInputs, TResult> = { inputs: TInputs; result: TResult; ranAt: string };
export type ScopedData = SimulationData & { warehouse: WarehouseScope };
export type ModuleContext = { products: Product[]; locations: Location[]; lots: Lot[]; orders: Order[]; warehouse: WarehouseScope; today: string };
