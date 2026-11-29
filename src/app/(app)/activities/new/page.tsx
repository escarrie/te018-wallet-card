import { requireAdminPage } from "@/server/auth";
import { ActivityPage } from "../activity-page";

export const metadata = { title: "Nouvelle activité" };

export default async function NewActivityPage() {
  await requireAdminPage();
  return <ActivityPage id={null} />;
}
