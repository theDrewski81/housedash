-- AlterTable
ALTER TABLE "dinner_rotations" ADD COLUMN "url" TEXT,
ADD COLUMN "ingredients" TEXT;

-- Backfill rotation details from the most recent dinner with the same name.
-- Rotation entries were saved with only a name and description, so recover
-- description, URL and ingredients from the dinner history where possible.
UPDATE "dinner_rotations" r
SET
  "description" = COALESCE(r."description", (
    SELECT d."description" FROM "dinners" d
    WHERE d."user_id" = r."user_id"
      AND lower(trim(d."meal_name")) = lower(trim(r."meal_name"))
      AND d."description" IS NOT NULL AND d."description" <> ''
    ORDER BY d."date" DESC, d."updated_at" DESC
    LIMIT 1
  )),
  "url" = (
    SELECT d."url" FROM "dinners" d
    WHERE d."user_id" = r."user_id"
      AND lower(trim(d."meal_name")) = lower(trim(r."meal_name"))
      AND d."url" IS NOT NULL AND d."url" <> ''
    ORDER BY d."date" DESC, d."updated_at" DESC
    LIMIT 1
  ),
  "ingredients" = (
    SELECT d."ingredients" FROM "dinners" d
    WHERE d."user_id" = r."user_id"
      AND lower(trim(d."meal_name")) = lower(trim(r."meal_name"))
      AND d."ingredients" IS NOT NULL AND d."ingredients" <> ''
    ORDER BY d."date" DESC, d."updated_at" DESC
    LIMIT 1
  );
