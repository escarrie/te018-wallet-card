CREATE TABLE "activity_sections" (
	"activity_id" uuid NOT NULL,
	"section" "section" NOT NULL,
	"share_bp" integer NOT NULL,
	CONSTRAINT "activity_sections_activity_id_section_pk" PRIMARY KEY("activity_id","section"),
	CONSTRAINT "activity_sections_share_range" CHECK ("activity_sections"."share_bp" BETWEEN 0 AND 10000)
);
--> statement-breakpoint
ALTER TABLE "activity_sections" ADD CONSTRAINT "activity_sections_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Plan 26 : la section unique d'une activité devient une part de 100 % avant la suppression de la colonne.
INSERT INTO "activity_sections" ("activity_id", "section", "share_bp")
  SELECT "id", "section", 10000 FROM "activities" WHERE "section" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "activities" DROP COLUMN "section";