# Indonesian copy: drafts for Lana

Nothing here is in the app yet. Each line is the English the app shows today, then one or two
Indonesian drafts. The first is the recommendation. Lana picks, and only then is it wired in (a
`lib/copy.ts` keyed by these lines, with English as the fallback).

The aim is everyday banking Indonesian, the way a bank app says it, not a translation of each
word. "Kartu", "limit", "saldo", "setujui". No "smart account", no "kebijakan".

## Home and money

| English            | Draft 1 (recommended)      | Draft 2              |
| ------------------ | -------------------------- | -------------------- |
| Send               | Kirim                      | Transfer             |
| Add money          | Isi saldo                  | Tambah dana          |
| New card           | Kartu baru                 | Buat kartu           |
| Get paid           | Terima pembayaran          | Minta bayar          |
| Swap               | Tukar                      | Konversi             |
| Cash out           | Tarik ke bank              | Tarik tunai          |
| Activity           | Riwayat                    | Mutasi               |
| Alerts             | Pemberitahuan              | Notifikasi           |
| Notify this device | Beri tahu di perangkat ini | Notifikasi di HP ini |
| Waiting for you    | Menunggu persetujuan Anda  | Perlu Anda setujui   |

"Mutasi" is what Indonesian bank apps call a statement of money in and out, and reads as banking;
"Riwayat" is plainer and fits a list that also shows refusals. Recommendation: Riwayat.

## Cards

| English                       | Draft 1 (recommended)              | Draft 2                           |
| ----------------------------- | ---------------------------------- | --------------------------------- |
| Only at Health, Food          | Hanya di Kesehatan, Makanan        | Khusus Kesehatan, Makanan         |
| Freeze card                   | Bekukan kartu                      | Blokir sementara                  |
| Change limits                 | Ubah limit                         | Atur limit                        |
| Add to the limit              | Tambah limit                       | Naikkan limit                     |
| Remove card                   | Hapus kartu                        | Tutup kartu                       |
| Its own balance               | Saldo sendiri                      | Saldo khusus kartu                |
| Move all back                 | Kembalikan semua                   | Pindahkan kembali semua           |
| Changes                       | Perubahan                          | Riwayat kartu                     |
| Needs your approval above {X} | Di atas {X} perlu persetujuan Anda | Lebih dari {X} harus Anda setujui |

"Blokir" in Indonesian banking usually means a card is stopped for good. A freeze here can be
undone, so "Bekukan" is the safer word.

## Refusals (what the holder sees)

| English                                     | Draft 1 (recommended)                   | Draft 2                              |
| ------------------------------------------- | --------------------------------------- | ------------------------------------ |
| This card cannot pay here.                  | Kartu ini tidak bisa dipakai di sini.   | Kartu ini tidak berlaku di toko ini. |
| This card is frozen.                        | Kartu ini sedang dibekukan.             | Kartu ini sedang diblokir sementara. |
| There is not enough money for this payment. | Saldo tidak cukup untuk pembayaran ini. | Uangnya tidak cukup.                 |
| Over the limit                              | Melebihi limit                          | Limit sudah habis                    |

## Shop paid in XLM

| English                                                                                  | Draft 1 (recommended)                                                                    |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| {shop} is paid in XLM. It gets about {N XLM}, converted on Soroswap in the same payment. | {shop} menerima XLM, sekitar {N XLM}. Ditukar lewat Soroswap dalam pembayaran yang sama. |

## Cash out

| English                             | Draft 1 (recommended)           | Draft 2            |
| ----------------------------------- | ------------------------------- | ------------------ |
| Start with the anchor               | Lanjut ke penyedia penarikan    | Mulai di anchor    |
| Bank details on the anchor's screen | Data rekening di layar penyedia | Isi rekening bank  |
| USDC sent to the anchor             | USDC terkirim ke penyedia       | USDC sudah dikirim |
| Paid to the bank                    | Sudah masuk ke rekening         | Dibayarkan ke bank |

"Anchor" is Stellar's word and means nothing to a cardholder. Recommendation: say "penyedia
penarikan" (withdrawal provider) and show the anchor's name under it.
