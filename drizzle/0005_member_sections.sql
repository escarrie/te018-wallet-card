-- Plan 17 : un membre (et donc sa carte) peut appartenir à plusieurs sections.
-- La section unique existante est reprise dans le tableau avant la suppression de l'ancienne colonne.
ALTER TABLE "members" ADD COLUMN "sections" "section"[] DEFAULT '{}'::section[] NOT NULL;--> statement-breakpoint
UPDATE "members" SET "sections" = ARRAY["section"] WHERE "section" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "members" DROP COLUMN "section";
