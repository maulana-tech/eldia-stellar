# Yang masih kurang, dan cara menyelesaikannya

Diperbarui 27 Desember 2026, setelah semua tes live dijalankan di testnet: 15 dari 16 tes API dan 10
dari 11 tes browser lolos. Yang gagal satu saja, setor dari bank, dan sebabnya ada di anchor tes
(poin 3).

## Ringkasan

| #   | Yang kurang                                               | Siapa yang bisa menyelesaikan                    | Status                                                            |
| --- | --------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------- |
| 1   | API di VPS tertinggal, Markets di versi live 404          | teman Lana yang mengurus VPS                     | selesai, dicek 28 Desember                                        |
| 2   | Harga pool testnet jauh dari harga pasar                  | tidak ada (sifat testnet)                        | sudah ditangani: kurs oracle tampil di Trade                      |
| 3   | Setor dari bank gagal, anchor tes kehabisan USDC          | Stellar (pengelola anchor tes)                   | menunggu, tarik ke bank tetap jalan                               |
| 4   | Facilitator x402 publik menolak pembayaran dari kartu     | OpenZeppelin (Built on Stellar), x402 Foundation | facilitator resmi jalan di tempat kita; tidak menunggu pihak lain |
| 5   | Bayar QR bank lewat Gaian belum pernah lunas sampai akhir | Gaian                                            | draf pesan belum ditulis                                          |
| 6   | Bank lewat anchor hanya pura-pura                         | anchor sungguhan, di mainnet                     | dibiarkan, ditulis jujur                                          |

## 1. API di VPS tertinggal

**Selesai.** Dicek 28 Desember: `/market/pools` dan route Markets lain menjawab 200 di VPS, dan
harga oracle Reflector ikut keluar.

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

## 4. Facilitator x402 publik menolak pembayaran dari kartu

**Masalahnya.** Kode facilitator resmi (`@x402/stellar` 2.35) menolak kartu Eldia karena dua hal:

1. Batas biaya default 50.000 stroop, sedangkan pembayaran kartu butuh sekitar 294.000.
2. Hanya event `transfer` dari token yang diizinkan, padahal `card_policy` menerbitkan `card_spent`
   di setiap pembayaran.

**Sudah dikerjakan (28 Desember).** `apps/stellar-demo/src/facilitator.ts` menjalankan kode
facilitator resmi itu sendiri dengan dua perubahan: batas biaya 1.000.000 stroop, dan event dari
`card_policy` / `card_policy_previous` disisihkan sebelum pemeriksaan event resmi berjalan. Semua
pemeriksaan lain tetap kode resmi. `FACILITATOR_URL=http://localhost:4021 bun run --cwd apps/api
live:x402` lolos semua: empat pembayaran kartu diverifikasi dan diselesaikan facilitator resmi.

**Facilitator lain, dicek 28 Desember.**

- **Built on Stellar** (`channels.openzeppelin.com/x402/testnet`, dijalankan OpenZeppelin): menolak
  di verify dengan `invalid_exact_stellar_payload_event_not_transfer`. Biayanya lolos, jadi event
  `card_spent` satu-satunya penghalang. Masalah yang sama sudah dilaporkan orang lain di
  OpenZeppelin/relayer-plugin-x402-facilitator issue #53 (terbuka sejak 10 Oktober, belum dibalas).
  Provider membawa key-nya lewat `FACILITATOR_API_KEY`.
- **x402.org**: menolak karena batas biaya 50.000 stroop, lalu karena event.
- **MPP** (`@stellar/mpp` 0.7.1, bukan x402): event selain `transfer` dilewati dan batas biayanya
  10.000.000 stroop, tetapi pembayar harus key `G...`, jadi smart account `C...` ditolak lebih awal.
  Pindah ke MPP tidak menyelesaikan apa pun.

**Keputusan.** Tetap x402 lewat relayer Eldia. Tidak mengirim usulan ke upstream: tidak ada yang
bergantung padanya, dan maintainer belum membalas laporan yang sama. Facilitator resmi sekarang
jalan di dalam API (`/facilitator`, dan `?facilitator=reference` di API berbayar), dengan pilihan
"Settled by" di Agent map. Sudah jalan di VPS juga (dicek 28 Desember: `live:x402` ke API VPS
lolos semua, empat pembayaran diselesaikan facilitator resmi, yang kelima ditolak
`PeriodLimitExceeded`).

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
3. Tulis draf pesan ke Gaian (5a), tunjukkan ke Lana, kirim setelah disetujui. (Usulan ke
   facilitator, 4a, tidak dikirim: keputusan Lana.)
4. Coba setor dari bank lagi beberapa hari kemudian (poin 3).
5. Begitu Gaian menyetujui akun uji: perpanjang `live:gaian` sampai pesanan lunas, coba QRIS.
6. Riset anchor dengan sandbox partner (poin 6), hanya kalau waktu tersisa.
