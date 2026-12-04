// Accès PC/SC minimal (le framework PCSC n'est pas importable en Swift).
#include <stdint.h>
/// Ouvre le service si besoin ; noms des lecteurs séparés par '\n' dans `out`. Renvoie 0, ou -1 si PC/SC est inaccessible.
int nfc_readers(char *out, uint32_t size);
/// 1 si une carte est posée, 0 sinon, -1 en cas d'erreur.
int nfc_present(const char *reader);
/// UID dans `out` (longueur renvoyée) ou -1.
int nfc_uid(const char *reader, uint8_t *out, uint32_t size);
/// Envoie une APDU à la carte posée ; réponse sans le statut 90 00 dans `out` (longueur renvoyée) ou -1.
/// Utilisé pour la zone NDEF NTAG213 (plan 20) : lecture `FF B0 00 page 10`, écriture `FF D6 00 page 04 …`.
int nfc_apdu(const char *reader, const uint8_t *apdu, uint32_t apdu_len, uint8_t *out, uint32_t size);
