"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "@/env";
import { bridgePairUrl } from "@/lib/card-link";
import { emailSchema, passwordPairSchema, usernameSchema } from "@/lib/account";
import { type Settings } from "@/lib/settings";
import { adminAction } from "@/server/action-result";
import { requireAdmin } from "@/server/auth";
import { AccountError, updateAccount } from "@/server/services/account";
import { createBridgeDevice, revokeBridgeDevice } from "@/server/services/card-link";
import { updateSettings } from "@/server/services/settings";

export async function saveSettingsAction(patch: Partial<Settings>) {
  return adminAction(async (userId) => {
    const s = await updateSettings(patch, userId);
    revalidatePath("/", "layout");
    return s;
  });
}

const identitySchema = z.object({ username: usernameSchema, email: emailSchema });

/** Mon compte : identifiant + email (utilisé pour « Mot de passe oublié »). */
export async function updateIdentityAction(input: { username: string; email: string }) {
  return adminAction(async (userId) => {
    const data = identitySchema.parse(input);
    try {
      await updateAccount({ userId, username: data.username, email: data.email });
    } catch (err) {
      if (err instanceof AccountError)
        throw new z.ZodError([
          {
            code: "custom",
            path: [err.code === "EMAIL_TAKEN" ? "email" : "username"],
            message: err.message,
            input: undefined,
          },
        ]);
      throw err;
    }
    revalidatePath("/", "layout");
  });
}

/** Changement de mot de passe : ancien + nouveau + confirmation ; les autres sessions sont fermées. */
export async function changePasswordAction(input: { current: string; password: string; confirm: string }) {
  const session = await requireAdmin();
  return adminAction(async (userId) => {
    const pair = passwordPairSchema.parse({ password: input.password, confirm: input.confirm });
    try {
      await updateAccount({
        userId,
        currentPassword: input.current,
        newPassword: pair.password,
        keepSessionToken: session.session.token,
      });
    } catch (err) {
      if (err instanceof AccountError)
        throw new z.ZodError([{ code: "custom", path: ["current"], message: err.message, input: undefined }]);
      throw err;
    }
  });
}

/** Passerelle NFC : nouvel appareil, renvoie le lien d'appairage (le jeton n'est montré qu'une fois). */
export async function createBridgeDeviceAction(name: string) {
  return adminAction(async () => {
    const { token } = await createBridgeDevice(z.string().trim().min(1).max(60).parse(name));
    revalidatePath("/settings");
    return { token, pairUrl: bridgePairUrl(env.BETTER_AUTH_URL, token) };
  });
}

export async function revokeBridgeDeviceAction(id: string) {
  return adminAction(async () => {
    await revokeBridgeDevice(z.string().uuid().parse(id));
    revalidatePath("/settings");
  });
}
