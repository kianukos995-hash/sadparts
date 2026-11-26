import type { Client, ClientVehicle } from "@/lib/types";

export function vehiclesOf(client: Client | null | undefined): ClientVehicle[] {
  if (!client) return [];
  if (client.vehicles?.length) return client.vehicles;
  if (client.carMake || client.carModel || client.vin || client.plate || client.car) {
    return [
      {
        id: "legacy",
        make: client.carMake || client.car?.split(/\s+/)[0] || "",
        model: client.carModel || client.car?.split(/\s+/).slice(1).join(" ") || "",
        vin: client.vin,
        plate: client.plate,
        year: client.year,
        color: client.color,
        active: true,
      },
    ];
  }
  return [];
}

export function activeVehicle(client: Client | null | undefined): ClientVehicle | null {
  const list = vehiclesOf(client);
  return list.find((item) => item.active) ?? list[0] ?? null;
}

/** Проставить active и зеркало car/vin на карточке клиента. */
export function withActiveVehicle(client: Client, vehicleId: string): Client {
  const list = vehiclesOf(client).map((item) => ({
    ...item,
    active: item.id === vehicleId,
  }));
  const active = list.find((item) => item.id === vehicleId) ?? list[0];
  if (!active) return { ...client, vehicles: list };
  const car = [active.make, active.model].filter(Boolean).join(" ").trim();
  return {
    ...client,
    vehicles: list,
    carMake: active.make,
    carModel: active.model,
    car,
    vin: active.vin ?? "",
    plate: active.plate ?? "",
    year: active.year ?? "",
    color: active.color ?? "",
  };
}

export function upsertVehicle(client: Client, vehicle: ClientVehicle): Client {
  const list = vehiclesOf(client).filter((item) => item.id !== "legacy" && item.id !== vehicle.id);
  const next = [...list, vehicle];
  const base = { ...client, vehicles: next };
  return vehicle.active || next.length === 1 ? withActiveVehicle(base, vehicle.id) : base;
}

export function removeVehicle(client: Client, vehicleId: string): Client {
  const list = vehiclesOf(client).filter(
    (item) => item.id !== vehicleId && item.id !== "legacy",
  );
  if (!list.length) {
    return {
      ...client,
      vehicles: [],
      carMake: "",
      carModel: "",
      car: "",
      vin: "",
      plate: "",
      year: "",
      color: "",
    };
  }
  const keepActive = list.some((item) => item.active) ? list.find((item) => item.active)!.id : list[0].id;
  return withActiveVehicle({ ...client, vehicles: list }, keepActive);
}

export function emptyVehicle(): ClientVehicle {
  return {
    id: crypto.randomUUID(),
    make: "",
    model: "",
    vin: "",
    plate: "",
    year: "",
    color: "",
    active: false,
  };
}
