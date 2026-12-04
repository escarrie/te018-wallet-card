#include "pcsc.h"
#include <PCSC/winscard.h>
#include <PCSC/wintypes.h>
#include <string.h>

static SCARDCONTEXT ctx;
static int opened = 0;

static int ensure(void) {
  if (opened && SCardIsValidContext(ctx) == SCARD_S_SUCCESS) return 0;
  opened = SCardEstablishContext(SCARD_SCOPE_SYSTEM, NULL, NULL, &ctx) == SCARD_S_SUCCESS;
  return opened ? 0 : -1;
}

int nfc_readers(char *out, uint32_t size) {
  memset(out, 0, size);
  if (ensure()) return -1;
  uint32_t len = size - 1;
  if (SCardListReaders(ctx, NULL, out, &len) != SCARD_S_SUCCESS) {
    memset(out, 0, size);
    return 0; // aucun lecteur branché
  }
  // Multi-chaîne « a\0b\0\0 » → « a\nb\n »
  for (uint32_t i = 0; i + 1 < len; i++)
    if (out[i] == 0) out[i] = '\n';
  return 0;
}

int nfc_present(const char *reader) {
  if (ensure()) return -1;
  SCARD_READERSTATE st;
  memset(&st, 0, sizeof st);
  st.szReader = reader;
  st.dwCurrentState = SCARD_STATE_UNAWARE;
  if (SCardGetStatusChange(ctx, 0, &st, 1) != SCARD_S_SUCCESS) return -1;
  return (st.dwEventState & SCARD_STATE_PRESENT) ? 1 : 0;
}

int nfc_uid(const char *reader, uint8_t *out, uint32_t size) {
  if (ensure()) return -1;
  SCARDHANDLE card;
  uint32_t proto = 0;
  if (SCardConnect(ctx, reader, SCARD_SHARE_SHARED, SCARD_PROTOCOL_T0 | SCARD_PROTOCOL_T1, &card, &proto) !=
      SCARD_S_SUCCESS)
    return -1;
  // Seule commande envoyée : « Get UID » (lecture).
  const uint8_t apdu[] = {0xFF, 0xCA, 0x00, 0x00, 0x00};
  uint8_t res[64];
  uint32_t len = sizeof res;
  int32_t rc = SCardTransmit(card, proto == SCARD_PROTOCOL_T0 ? SCARD_PCI_T0 : SCARD_PCI_T1, apdu, sizeof apdu, NULL,
                             res, &len);
  SCardDisconnect(card, SCARD_LEAVE_CARD);
  if (rc != SCARD_S_SUCCESS || len < 3 || res[len - 2] != 0x90 || res[len - 1] != 0x00 || len - 2 > size) return -1;
  memcpy(out, res, len - 2);
  return (int)(len - 2);
}

int nfc_apdu(const char *reader, const uint8_t *apdu, uint32_t apdu_len, uint8_t *out, uint32_t size) {
  if (ensure()) return -1;
  SCARDHANDLE card;
  uint32_t proto = 0;
  if (SCardConnect(ctx, reader, SCARD_SHARE_SHARED, SCARD_PROTOCOL_T0 | SCARD_PROTOCOL_T1, &card, &proto) !=
      SCARD_S_SUCCESS)
    return -1;
  uint8_t res[300];
  uint32_t len = sizeof res;
  int32_t rc = SCardTransmit(card, proto == SCARD_PROTOCOL_T0 ? SCARD_PCI_T0 : SCARD_PCI_T1, apdu, apdu_len, NULL,
                             res, &len);
  SCardDisconnect(card, SCARD_LEAVE_CARD);
  if (rc != SCARD_S_SUCCESS || len < 2 || res[len - 2] != 0x90 || res[len - 1] != 0x00 || len - 2 > size) return -1;
  memcpy(out, res, len - 2);
  return (int)(len - 2);
}
