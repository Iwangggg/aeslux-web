export const marketplaces = [
  { key: "tokopediaUrl", label: "Tokopedia", icon: "/images/marketplaces/tokopedia.png", domains: ["tokopedia.com", "tokopedia.link"] },
  { key: "shopeeUrl", label: "Shopee", icon: "/images/marketplaces/shopee.svg", domains: ["shopee.co.id", "shopee.id"] },
] as const;

export function marketplaceShips(channel: string) {
  return marketplaces.some(({ label }) => label === channel);
}
