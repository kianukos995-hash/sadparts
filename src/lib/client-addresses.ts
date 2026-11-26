import type { Client, ClientAddress } from "@/lib/types";

export function addressesOf(client: Client | null | undefined): ClientAddress[] {
  return client?.addresses ?? [];
}

export function defaultAddress(client: Client | null | undefined): ClientAddress | null {
  const list = addressesOf(client);
  return list.find((item) => item.default) ?? list[0] ?? null;
}

export function formatAddress(address: ClientAddress) {
  return [address.city, address.street, address.house, address.office]
    .filter(Boolean)
    .join(", ");
}

export function emptyAddress(): ClientAddress {
  return {
    id: crypto.randomUUID(),
    title: "",
    city: "",
    street: "",
    house: "",
    office: "",
    comment: "",
    default: false,
  };
}

export function upsertAddress(client: Client, address: ClientAddress): Client {
  const list = addressesOf(client).filter((item) => item.id !== address.id);
  const next = [...list, address];
  const normalized = address.default
    ? next.map((item) => ({ ...item, default: item.id === address.id }))
    : next;
  return { ...client, addresses: normalized };
}

export function removeAddress(client: Client, addressId: string): Client {
  const list = addressesOf(client).filter((item) => item.id !== addressId);
  if (list.length && !list.some((item) => item.default)) {
    list[0] = { ...list[0], default: true };
  }
  return { ...client, addresses: list };
}

export function withDefaultAddress(client: Client, addressId: string): Client {
  return {
    ...client,
    addresses: addressesOf(client).map((item) => ({
      ...item,
      default: item.id === addressId,
    })),
  };
}
