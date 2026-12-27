# Yang masih kurang, dan cara menyelesaikannya

Diperbarui 27 Desember 2026, setelah semua tes live dijalankan di testnet: 15 dari 16 tes API dan 10
dari 11 tes browser lolos. Yang gagal satu saja, setor dari bank, dan sebabnya ada di anchor tes
(poin 3).

## Ringkasan

| #   | Yang kurang                                               | Siapa yang bisa menyelesaikan  | Status                                       |
| --- | --------------------------------------------------------- | ------------------------------ | -------------------------------------------- |
| 1   | API di VPS tertinggal, Markets di versi live 404          | teman Lana yang mengurus VPS   | menunggu pull dan restart                    |
| 2   | Harga pool testnet jauh dari harga pasar                  | tidak ada (sifat testnet)      | sudah ditangani: kurs oracle tampil di Trade |
| 3   | Setor dari bank gagal, anchor tes kehabisan USDC          | Stellar (pengelola anchor tes) | menunggu, tarik ke bank tetap jalan          |
| 4   | Facilitator x402 referensi menolak pembayaran dari kartu  | maintainer facilitator         | draf usulan belum ditulis                    |
| 5   | Bayar QR bank lewat Gaian belum pernah lunas sampai akhir | Gaian                          | draf pesan belum ditulis                     |
| 6   | Bank lewat anchor hanya pura-pura                         | anchor sungguhan, di mainnet   | dibiarkan, ditulis jujur                     |

## 1. API di VPS tertinggal

**Masalahnya.** eldia-money.vercel.app memakai API di VPS, dan API itu masih menjalankan kode lama.
Enam route Markets dijawab 404 di sana, padahal ada di kode sekarang: `/market/pools`,
`/market/pools/:id/series`, `/market/pools/:id/activity`, `/market/:market/candles`,
`/market/:market/trades` dan `/account/:address/market`. Akibatnya Trade, Pools dan Portfolio tidak
jalan di versi live. Swap dan route lain ada.

**Penyelesaian.** Pull `main` (sampai `71d53ef` atau sesudahnya) di VPS, lalu restart API. Setelah
itu kurs oracle (poin 2) juga ikut tampil. Cek ulang dengan membuka `/market/pools` di alamat API.

## 2. Harga pool testnet jauh dari harga pasar

**Masalahnya.** Di testnet tidak ada yang menukar balik pool ke harga pasar, jadi harganya ditentukan
oleh siapa pun yang terakhir berdagang di sana. Terbaca 27 Desember:

| Aset | Harga pool testnet | Harga pasar (oracle Reflector)      |
| ---- | ------------------ | ----------------------------------- |
| XLM  | $0.392             | $0.116, pool 239% lebih mahal       |
| EURC | $1.32              | $1.07, pool sekitar 24% lebih mahal |

Pool USDC/EURC langsung di Soroswap testnet malah dihargai ribuan dolar per euro, jadi swap USDC ke
EURC lewat XLM.

**Yang sudah dilakukan.** Trade menampilkan harga pasar dari oracle Reflector di testnet
(`CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63`, bukan kontrak kita) dan seberapa jauh
harga pool darinya, berwarna peringatan di atas 5%. Transaksi tetap membayar harga pool. Karena itu
**klaim faucet EURC tidak diperlukan lagi**: dulu dipakai untuk menarik harga pool XLM/EURC ke harga
euro, dan itu tidak pernah bertahan, karena harga XLM-nya sendiri juga meleset.

**Di mainnet.** Pool berisi jutaan dolar dan dijaga pelaku arbitrase, jadi selisih ini tidak ada.
Baris oracle tetap berguna sebagai pembanding.

**Yang masih kurang.**

- Halaman Pool dan Portfolio masih memakai kalimat lama tentang EURC ("often far from a euro").
  Baris oracle yang sama bisa dipasang di sana, kalimatnya dipilih Lana.
- README, bagian "What it does not do yet", masih menyebut pool XLM/EURC dibawa ke harga euro dengan
  EURC dari faucet. Perlu diganti dengan penjelasan oracle.

## 3. Setor dari bank gagal, anchor tes kehabisan USDC

**Masalahnya.** `live:deposit` dan tes browser setor gagal tiga kali berturut-turut pada 27 Desember.
Masuk ke anchor, permintaan setor, dan formulirnya diterima. Lalu anchor sendiri gagal mengirim:
`Transaction simulation failed: HostError: Error(Contract, #10)`. Kode itu pada kontrak token Stellar
berarti saldo tidak cukup, jadi akun anchor tes kemungkinan besar kehabisan USDC testnet. Tarik ke
bank lewat anchor yang sama tetap lolos (`live:anchor` dan tes browser).

**Penyelesaian.** Tidak ada yang bisa diubah di kode kita. Coba lagi beberapa hari kemudian. Kalau
tetap gagal, laporkan ke pengelola anchor tes, dan isinya ditunjukkan ke Lana dulu karena keluar atas
namanya. Tes setor sekarang mencetak pesan anchor, jadi sebabnya langsung terlihat.

## 4. Facilitator x402 referensi menolak pembayaran dari kartu

**Masalahnya.** Ada dua penolakan:

1. Batas biaya default facilitator. Ini pengaturan di sisi facilitator dan cukup dinaikkan.
2. Facilitator hanya mengizinkan event `transfer` dari token. `card_policy` menerbitkan event
   `card_spent` sendiri pada setiap pembayaran, jadi transaksinya ditolak.

**Pilihan.**

| Pilihan                                                                                  | Untung                                                  | Rugi                                                                                                             |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| (a) Usulkan perbaikan ke repo facilitator: izinkan event dari policy milik akun pembayar | Perbaikan yang benar, berguna untuk semua smart account | Bergantung pada maintainer                                                                                       |
| (b) Hapus event `card_spent` dari kontrak, baca riwayat kartu dari event `transfer`      | Facilitator referensi langsung menerima                 | Kontrak berubah dan di-deploy ulang, cara API membaca aktivitas berubah, catatan kartu mana yang membayar hilang |
| (c) Tetap pakai relayer Eldia sebagai facilitator, seperti sekarang                      | Sudah jalan dan teruji (`live:x402`, lolos 27 Desember) | Juri bisa bertanya kenapa bukan facilitator referensi                                                            |

**Rekomendasi.** (c) ditambah (a). Protokolnya tetap x402 v2, jadi facilitator mana pun bisa dipakai
begitu event dari policy diterima. Usulan ke upstream bersifat publik, jadi isinya ditunjukkan ke
Lana dulu sebelum dikirim, lalu tautannya dicantumkan di README. Pilihan (b) tidak sepadan dengan
risikonya.

**Yang masih kurang.** Draf usulan (a) belum ditulis.

## 5. Bayar QR bank lewat Gaian belum pernah lunas sampai akhir

**Masalahnya.** "Pay a QR code" sudah dibangun dan diuji sejauh sandbox Gaian mengizinkan: permintaan
bertanda tangan, bukti pemilik, membaca QR contoh sandbox, dan penolakan harga sebelum cek identitas
(`live:gaian`, 14 langkah lolos 27 Desember). Satu pembayaran utuh, dari harga sampai Gaian membayar
toko, belum pernah terjadi, karena tiga hal di sisi Gaian:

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
sebagai bukti pembayaran. Layar ponsel di landing adalah ilustrasi (toko di Jakarta, 45,000 IDR),
padahal QRIS belum terbukti. Kalau itu ditanyakan, jawabannya poin 3 di atas. Pilihan lain, ganti
tokonya ke Vietnam supaya sama dengan QR yang sudah terbaca di sandbox.

**Yang masih kurang.** Draf pesan ke Gaian belum ditulis.

## 6. Bank lewat anchor hanya pura-pura

**Masalahnya.** Setor dan tarik bank memakai anchor tes Stellar, yang banknya pura-pura. Anchor
sungguhan butuh kerja sama, KYC, dan umumnya hanya berjalan di mainnet.

**Kenapa ini tidak menghalangi.** Integrasinya memakai standar yang sama dengan anchor sungguhan
(SEP-45 untuk masuk, SEP-24 untuk setor dan tarik). Pindah ke anchor nyata berarti mengganti domain
anchor, bukan menulis kode baru.

**Langkah berikutnya, kalau mau lebih jauh.** Cari anchor yang menyediakan sandbox untuk partner.
Belum dipastikan anchor mana yang punya, jadi tidak ada nama yang ditulis di sini atau di pitch sebelum
dicek.

## Catatan dari tes 27 Desember

- **RPC testnet sesekali tidak bisa dihubungi.** Satu kali jual XLM gagal dengan "upstream
  unavailable". Layar menampilkannya, saldo tidak berubah, dan percobaan berikutnya lolos. Ini bukan
  bug, tetapi bisa terjadi saat demo, jadi siapkan untuk mencoba sekali lagi.
- **CCTP kembali dari Arc menunggu Circle.** Arah Arc ke Stellar baru selesai setelah Circle
  mengeluarkan attestation. Tes pertama habis waktu, dan dilanjutkan dari burn yang sama sampai lolos.
  Di demo, arah ini bisa butuh waktu lama.

## Urutan kerja yang diusulkan

1. Teman yang mengurus VPS: pull `main` dan restart API (poin 1). Ini satu-satunya yang menghalangi
   versi live.
2. Ganti kalimat EURC di README, Pool dan Portfolio dengan penjelasan oracle (poin 2). Kalimatnya
   dipilih Lana.
3. Tulis draf pesan ke Gaian (5a) dan draf usulan untuk facilitator (4a), tunjukkan ke Lana, kirim
   setelah disetujui.
4. Coba setor dari bank lagi beberapa hari kemudian (poin 3).
5. Begitu Gaian menyetujui akun uji: perpanjang `live:gaian` sampai pesanan lunas, coba QRIS.
6. Riset anchor dengan sandbox partner (poin 6), hanya kalau waktu tersisa.
