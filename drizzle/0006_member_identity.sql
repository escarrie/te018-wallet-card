ALTER TABLE "members" ALTER COLUMN "first_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ALTER COLUMN "last_name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_identity_chk" CHECK (("members"."first_name" IS NOT NULL AND "members"."last_name" IS NOT NULL) OR "members"."totem" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_name_pair_chk" CHECK (("members"."first_name" IS NULL) = ("members"."last_name" IS NULL));