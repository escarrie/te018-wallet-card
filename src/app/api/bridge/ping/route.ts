import { plain, requireBridgeDevice } from "@/server/bridge-auth";

/** Vérification de l'appairage par la passerelle : `ok <nom de l'appareil>`. */
export async function GET(request: Request) {
  const device = await requireBridgeDevice(request);
  if (!device) return plain("unauthorized", 401);
  return plain(`ok ${device.name}`);
}
