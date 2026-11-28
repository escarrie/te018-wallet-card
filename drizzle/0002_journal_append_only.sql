-- Journal en ajout seul : toute modification ou suppression d'une ligne de transactions / transaction_items
-- est refusée. Une erreur se corrige par une transaction de type `adjustment`.
CREATE OR REPLACE FUNCTION forbid_journal_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Le journal % est en ajout seul : % interdit', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER transactions_append_only
  BEFORE UPDATE OR DELETE ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION forbid_journal_mutation();
--> statement-breakpoint
CREATE TRIGGER transaction_items_append_only
  BEFORE UPDATE OR DELETE ON "transaction_items"
  FOR EACH ROW EXECUTE FUNCTION forbid_journal_mutation();
--> statement-breakpoint
-- operations : seule l'écriture unique du résultat (result NULL → valeur) est autorisée.
CREATE OR REPLACE FUNCTION guard_operation_mutation() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.result IS NULL
     AND NEW.id = OLD.id AND NEW.kind = OLD.kind
     AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id
     AND NEW.created_at = OLD.created_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Le registre operations est en ajout seul : % interdit', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER operations_append_only
  BEFORE UPDATE OR DELETE ON "operations"
  FOR EACH ROW EXECUTE FUNCTION guard_operation_mutation();
