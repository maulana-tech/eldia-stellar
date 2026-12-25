# Tiga hambatan dari luar, dan cara menyelesaikannya

Ketiganya tercatat di README, bagian "What it does not do yet". Hanya yang pertama bisa diselesaikan
sendiri sepenuhnya. Dua lainnya terbuka di mainnet atau menunggu perubahan dari pihak luar, jadi untuk
lomba cukup ditulis jujur.

## 1. Pool EURC di testnet kecil

**Masalahnya.** Pool langsung USDC/EURC di Soroswap testnet harganya jauh dari harga euro (ribuan dolar
per euro), jadi swap USDC ke EURC lewat XLM. Pool XLM/EURC sudah dibawa ke harga euro dengan EURC dari
faucet, tetapi isinya hanya sekitar 40 EURC. Swap besar menggeser harganya, dan batas minimum 1%
menolaknya. Ini masalah testnet, bukan kode.

**Pilihan.**

| Pilihan                                                                           | Untung                             | Rugi                                                        |
| --------------------------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------------------- |
| (a) Isi pool XLM/EURC lebih dalam dengan klaim faucet Circle (kunci `orbit-eurc`) | Murah, tanpa perubahan kode        | Faucet dibatasi per periode, jadi butuh beberapa kali klaim |
| (b) Buat pool USDC/EURC baru di Soroswap pada harga yang benar                    | Swap satu langkah, tidak lewat XLM | Rute swap dan `live:swap` diubah, modal tetap dari faucet   |
| (c) Biarkan, dan tulis bahwa di mainnet likuiditasnya nyata                       | Tidak ada pekerjaan                | Swap besar di demo tetap ditolak                            |

**Rekomendasi.** (a), ditambah kalimat (c) di README. Untuk demo, swap kecil sudah cukup. Pool baru (b)
hanya mengganti satu pool buatan dengan pool buatan lain.

## 2. Bank lewat anchor hanya pura-pura

**Masalahnya.** Setor dan tarik bank memakai anchor test Stellar, yang banknya pura-pura. Anchor
sungguhan butuh kerja sama, KYC, dan umumnya hanya berjalan di mainnet.

**Kenapa ini tidak menghalangi.** Integrasinya memakai standar yang sama dengan anchor sungguhan
(SEP-45 untuk masuk, SEP-24 untuk setor dan tarik). Pindah ke anchor nyata berarti mengganti domain
anchor, bukan menulis kode baru.

**Langkah berikutnya, kalau mau lebih jauh.** Cari anchor yang menyediakan sandbox untuk partner.
Belum dipastikan anchor mana yang punya, jadi tidak ada nama yang ditulis di sini atau di pitch sebelum
dicek.

## 3. Facilitator x402 referensi menolak pembayaran dari kartu

**Masalahnya.** Ada dua penolakan:

1. Batas biaya default facilitator. Ini pengaturan di sisi facilitator dan cukup dinaikkan.
2. Facilitator hanya mengizinkan event `transfer` dari token. `card_policy` menerbitkan event
   `card_spent` sendiri pada setiap pembayaran, jadi transaksinya ditolak.

**Pilihan.**

| Pilihan                                                                                  | Untung                                                  | Rugi                                                                                                             |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| (a) Usulkan perbaikan ke repo facilitator: izinkan event dari policy milik akun pembayar | Perbaikan yang benar, berguna untuk semua smart account | Bergantung pada maintainer                                                                                       |
| (b) Hapus event `card_spent` dari kontrak, baca riwayat kartu dari event `transfer`      | Facilitator referensi langsung menerima                 | Kontrak berubah dan di-deploy ulang, cara API membaca aktivitas berubah, catatan kartu mana yang membayar hilang |
| (c) Tetap pakai relayer Eldia sebagai facilitator, seperti sekarang                      | Sudah jalan dan teruji (`live:x402`)                    | Juri bisa bertanya kenapa bukan facilitator referensi                                                            |

**Rekomendasi.** (c) ditambah (a). Kode tetap seperti sekarang. Protokolnya tetap x402 v2, jadi
facilitator mana pun bisa dipakai begitu event dari policy diterima. Usulan ke upstream bersifat
publik, jadi isinya ditunjukkan ke Lana dulu sebelum dikirim, lalu tautannya dicantumkan di README.
Pilihan (b) tidak sepadan dengan risikonya.

## Urutan kerja yang diusulkan

1. Isi pool XLM/EURC (1a) dan tambahkan kalimat mainnet di README (1c).
2. Tulis draf usulan untuk facilitator (3a), tunjukkan ke Lana, kirim setelah disetujui.
3. Riset anchor dengan sandbox partner (2), hanya kalau waktu tersisa.
