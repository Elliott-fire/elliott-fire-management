export type QrResolvedObject = {
  type: "ems_supply" | "apparatus" | "scba_pack";
  id: string;
  label: string;
  value: string;
};

export function scbaPackQrValue(packId: string) {\n  return `scba-pack:${packId}`;\n}\n\nexport function parseScbaPackQrValue(value: string) {\n  const match = /^scba-pack:([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(value.trim());\n  return match?.[1] ?? null;\n}\n\nexport function apparatusQrValue(apparatusId: string) {
  return `apparatus:${apparatusId}`;
}

export function parseApparatusQrValue(value: string) {
  const match = /^apparatus:([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(value.trim());
  return match?.[1] ?? null;
}