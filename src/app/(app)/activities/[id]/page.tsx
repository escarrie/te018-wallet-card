import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdminPage } from "@/server/auth";
import { ActivityPage } from "../activity-page";

export const metadata = { title: "Activité" };

export default async function EditActivityPage({ params }: PageProps<"/activities/[id]">) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  return <ActivityPage id={id} />;
}
