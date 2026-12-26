# Empat hambatan dari luar, dan cara menyelesaikannya

Keempatnya tercatat di README, bagian "What it does not do yet". Hanya yang pertama bisa diselesaikan
sendiri sepenuhnya. Yang lain terbuka di mainnet atau menunggu pihak luar, jadi untuk lomba cukup
ditulis jujur.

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

**Status.** Klaim berikutnya sempat ditolak faucet Circle ("Limit exceeded", coba lagi 2 jam kemudian).
Yang tersisa: klaim 2 x 20 EURC ke `orbit-eurc`
(`GB6CSIX3SHAKNB6CP7NBK73UELSYNBSXKGTLRCSOI5QYWS3HJBVORSBL`), lalu
`bun run --cwd apps/stellar-demo eurc-pool`.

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

## 4. Bayar QR bank lewat Gaian belum pernah lunas sampai akhir

**Masalahnya.** Fitur "Pay a QR code" sudah dibangun dan diuji sejauh sandbox Gaian mengizinkan:
permintaan bertanda tangan, bukti pemilik, membaca QR contoh sandbox, dan penolakan harga sebelum cek
identitas (`bun run --cwd apps/api live:gaian`, 14 langkah lolos). Satu pembayaran utuh, dari harga
sampai Gaian membayar toko, belum pernah terjadi, karena tiga hal di sisi Gaian:

1. Harga dan pesanan hanya diberikan untuk pengguna yang cek identitasnya disetujui. Di sandbox,
   persetujuan itu belum didapat.
2. Sandbox saat ini tidak mencantumkan kurs untuk negara mana pun, jadi harga tidak bisa dibuat.
3. QR contoh dari sandbox hanya VietQR. QRIS (Indonesia) belum pernah dibaca, jadi belum terbukti.

Kenapa dompet Stellar sendiri yang membayar, bukan akun Eldia: Gaian menerima USDC dari alamat `G...`
dengan memo teks, dan akun kontrak tidak bisa mengirim memo. Ini keputusan desain, bukan hambatan.

**Pilihan.**

| Pilihan                                                                                                    | Untung                                   | Rugi                                                           |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------- |
| (a) Minta Gaian menyetujui satu akun uji di sandbox dan mengisi kurs, lalu tulis `live:gaian` sampai lunas | Terbukti utuh, satu tes menutup semuanya | Bergantung pada Gaian, dan permintaannya keluar atas nama Lana |
| (b) Tes dengan respons Gaian yang direkam (harga, pesanan, verifikasi)                                     | Alur aplikasi teruji tanpa menunggu      | Hanya membuktikan kode kita, bukan bahwa Gaian membayar        |
| (c) Biarkan, dan tulis jujur di README bahwa pembayaran utuh belum terbukti (sudah ditulis)                | Tidak ada pekerjaan                      | Di demo, langkah setelah cek identitas tidak bisa ditunjukkan  |

**Rekomendasi.** (c) sudah berlaku, ditambah (a). Pesan ke Gaian ditulis sebagai draf dan ditunjukkan
ke Lana dulu sebelum dikirim. (b) boleh ditambahkan kalau waktu tersisa, tetapi tidak boleh disebut
sebagai bukti pembayaran. Perlu diingat: layar ponsel di landing adalah ilustrasi
(toko di Jakarta, 45,000 IDR), padahal QRIS belum terbukti. Kalau itu ditanyakan, jawabannya poin 3 di
atas. Pilihan lain, ganti tokonya ke Vietnam supaya sama dengan QR yang sudah terbaca di sandbox.

## Urutan kerja yang diusulkan

1. Isi pool XLM/EURC (1a) setelah batas faucet lewat, dan tambahkan kalimat mainnet di README (1c).
2. Tulis draf pesan ke Gaian (4a) dan draf usulan untuk facilitator (3a), tunjukkan ke Lana, kirim
   setelah disetujui.
3. Begitu Gaian menyetujui akun uji: perpanjang `live:gaian` sampai pesanan lunas, coba QRIS.
4. Riset anchor dengan sandbox partner (2), hanya kalau waktu tersisa.
