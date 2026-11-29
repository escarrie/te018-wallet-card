-- Actualisation en direct (plan 16) : chaque écriture validée sur le journal ou sur les cartes émet une
-- notification PostgreSQL sur le canal `wallet_events`. NOTIFY est transactionnel : rien n'est émis si
-- la transaction est annulée, et les notifications identiques d'une même transaction sont fusionnées.
-- Aucune donnée n'est modifiée : les triggers sont AFTER … FOR EACH STATEMENT et n'écrivent rien.
CREATE OR REPLACE FUNCTION notify_wallet_event() RETURNS trigger AS $$
BEGIN
  PERFORM pg_notify('wallet_events', TG_TABLE_NAME);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER transactions_notify
  AFTER INSERT ON "transactions"
  FOR EACH STATEMENT EXECUTE FUNCTION notify_wallet_event();
--> statement-breakpoint
CREATE TRIGGER cards_notify
  AFTER INSERT OR UPDATE ON "cards"
  FOR EACH STATEMENT EXECUTE FUNCTION notify_wallet_event();
