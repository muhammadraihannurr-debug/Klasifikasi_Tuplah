# Klasifikasi Penutup Lahan Menggunakan Random Forest pada Citra Sentinel-2 di Google Earth Engine

| | |
|---|---|
| **Judul Tugas** | Klasifikasi Tutupan Lahan |
| **Nama** | Muhammad Raihan Nur |
| **NIM** | V126241006 |
| **Mata Kuliah** | [Praktek Pemgrograman Spasial |

## 1. Tautan Penting

- **Script Google Earth Engine:** [ISI LINK SCRIPT GEE]

## 2. Latar Belakang

[ISI NAMA LOKASI] dipilih sebagai area kajian karena [ISI ALASAN, misalnya: memiliki keragaman tutupan lahan yang tinggi mulai dari hutan, pertanian, permukiman, hingga badan air, serta mengalami tekanan alih fungsi lahan]. Variasi topografi dan tutupan lahan di wilayah ini membuatnya menarik untuk diuji dengan klasifikasi berbasis citra satelit multispektral.

Informasi penutup lahan penting untuk perencanaan tata ruang, pemantauan alih fungsi lahan, pengelolaan sumber daya air, mitigasi bencana, serta penghitungan stok karbon. Peta penutup lahan yang akurat dan mutakhir membantu pemerintah daerah, peneliti, dan masyarakat mengambil keputusan berbasis data. Survei lapangan saja tidak efisien untuk wilayah seluas ini, sehingga penginderaan jauh menjadi pilihan yang praktis.

Tugas ini menggunakan citra Sentinel-2 yang memiliki resolusi spasial 10-20 m dan waktu kunjung ulang singkat, dipadukan dengan data topografi dan algoritma Random Forest di platform Google Earth Engine (GEE). Pendekatan ini dapat diulang untuk periode lain tanpa perlu mengunduh data dalam jumlah besar.

## 3. Tujuan

1. Membuat peta penutup lahan [ISI NAMA LOKASI] dengan lima kelas menggunakan algoritma Random Forest pada citra Sentinel-2.
2. Menentukan kombinasi hiperparameter Random Forest terbaik melalui *grid search*.
3. Mengevaluasi akurasi klasifikasi (overall accuracy, kappa, producer's accuracy, dan user's accuracy) menggunakan data uji independen.
4. Mengidentifikasi prediktor yang paling berkontribusi dan menghitung luas tiap kelas penutup lahan.

## 4. Area Kajian

Area kajian berada di [ISI LOKASI ADMINISTRATIF, misalnya kabupaten/provinsi] dengan luas **3.028,92 km²** (sekitar 302.892 ha). Karakteristik lahan: [ISI DESKRIPSI, misalnya kisaran elevasi, dominasi tutupan lahan, kondisi iklim, dan aktivitas manusia yang menonjol].

![Gambar 01 - Area kajian](gambar/01_area_kajian.png)

*Gambar 01. Peta area kajian.*

## 5. Data dan Prediktor

### 5.1 Data yang Digunakan

| Dataset | Sensor | Tanggal/Periode | Resolusi | Sumber |
|---|---|---|---|---|
| Sentinel-2 Surface Reflectance (Harmonized) | MSI | [ISI PERIODE] (29 citra tersedia setelah penyaringan) | 10-20 m | Copernicus / ESA melalui GEE (`COPERNICUS/S2_SR_HARMONIZED`) |
| Data elevasi | [ISI, misalnya SRTM] | [ISI] | [ISI, misalnya 30 m] | [ISI, misalnya `USGS/SRTMGL1_003`] |
| Slope | Turunan data elevasi (`ee.Terrain.slope`) | - | [ISI] | Dihitung di GEE |
| Sampel latih dan uji | Digitasi visual | [ISI] | - | Dibuat sendiri berdasarkan citra resolusi tinggi/komposit Sentinel-2 |

### 5.2 Prediktor

Jumlah prediktor yang digunakan adalah **14**.

| No | Prediktor | Alasan Pemilihan |
|---|---|---|
| 1 | B2 (Blue) | Sensitif terhadap air dan permukiman; membantu membedakan lahan terbangun dan badan air. |
| 2 | B3 (Green) | Menangkap puncak pantulan vegetasi sehat dan penting untuk indeks air. |
| 3 | B4 (Red) | Terjadi penyerapan klorofil; kunci pembeda vegetasi dan non-vegetasi. |
| 4 | B8 (NIR) | Pantulan tinggi pada vegetasi; dasar indeks vegetasi. |
| 5 | B11 (SWIR1) | Sensitif terhadap kadar air tanah/vegetasi dan material lahan terbangun. |
| 6 | B12 (SWIR2) | Membedakan tanah terbuka, lahan terbangun, dan vegetasi. |
| 7 | NDVI | Indikator kerapatan dan kehijauan vegetasi. |
| 8 | EVI | Indeks vegetasi yang lebih stabil pada vegetasi rapat dan mengurangi pengaruh atmosfer. |
| 9 | MNDWI | Menonjolkan badan air dan menekan pengaruh lahan terbangun. |
| 10 | NDBI | Menonjolkan area terbangun. |
| 11 | BSI | Menonjolkan tanah terbuka. |
| 12 | NDRE | Memanfaatkan *red edge*; sensitif terhadap kondisi klorofil dan perbedaan jenis vegetasi. |
| 13 | Elevation | Penutup lahan berkaitan erat dengan ketinggian (misalnya permukiman dan sawah di dataran rendah). |
| 14 | Slope | Membedakan lahan datar (sawah, permukiman) dari lereng (hutan, kebun). |

### 5.3 Pra-pemrosesan

- **Filter spasial dan temporal:** koleksi Sentinel-2 dipotong dengan batas area kajian dan periode [ISI PERIODE], dengan batas tutupan awan [ISI, misalnya < 20%].
- **Masking awan:** piksel awan dan bayangan awan dihilangkan menggunakan [ISI METODE, misalnya band QA60 / SCL / Cloud Score+].
- **Komposit median:** citra yang tersedia (29 citra) digabung dengan reduktor median sehingga diperoleh satu citra bebas awan yang mewakili periode kajian dan lebih tahan terhadap *outlier*.
- **Penskalaan:** nilai reflektansi dikonversi ke skala 0-1 (dibagi 10.000) sebelum penghitungan indeks.
- **Penghitungan indeks dan penggabungan:** indeks spektral dan data topografi ditambahkan sebagai band sehingga terbentuk citra 14 band prediktor.

## 6. Metode

### 6.1 Definisi Kelas

| Kelas | Nama | Ciri Visual (Komposit Natural/False Color) |
|---|---|---|
| 1 | [ISI NAMA KELAS 1] | [ISI CIRI VISUAL] |
| 2 | [ISI NAMA KELAS 2] | [ISI CIRI VISUAL] |
| 3 | [ISI NAMA KELAS 3] | [ISI CIRI VISUAL] |
| 4 | [ISI NAMA KELAS 4] | [ISI CIRI VISUAL] |
| 5 | [ISI NAMA KELAS 5] | [ISI CIRI VISUAL] |

### 6.2 Pengambilan Sampel dan Pembagian Data

Sampel dikumpulkan melalui [ISI CARA, misalnya digitasi titik/poligon secara visual pada citra resolusi tinggi dan komposit Sentinel-2]. Nilai 14 prediktor diekstraksi pada tiap sampel.

| Kelas | Sampel Latih | Sampel Uji (dari baris confusion matrix) |
|---|---|---|
| 1 | 251 | 73 |
| 2 | 152 | 45 |
| 3 | 90 | 43 |
| 4 | 389 | 68 |
| 5 | 282 | 91 |
| **Total** | **1.164** | **320** |

Skema pembagian: data latih dan data uji dipisahkan sebagai dua himpunan sampel independen, sehingga evaluasi akhir menggunakan 320 sampel yang tidak dipakai untuk melatih model. Untuk tuning hiperparameter, data latih dibagi lagi secara acak (sekitar 70:30) menjadi **819** baris data latih tuning dan **341** baris data tes tuning. Selisih 4 baris dari total 1.164 kemungkinan berasal dari sampel yang dibuang karena memiliki nilai prediktor kosong. [PERIKSA KEMBALI DI SCRIPT]

### 6.3 Parameter Random Forest

Hiperparameter ditentukan dengan *grid search* 5 × 5 = 25 kombinasi:

- `numberOfTrees`: 100, 200, 300, 400, 500
- `variablesPerSplit`: 2, 4, 6, 8, 10

**Kombinasi terbaik: `numberOfTrees` = 300 dan `variablesPerSplit` = 8**, dengan overall accuracy pada data tes tuning sebesar **0,903**. [PERIKSA: sesuaikan dengan properti *Feature 13* pada console. Kombinasi 400 pohon dengan 8 variabel juga menghasilkan 0,903.]

Alasan: akurasi naik dari 0,868 (100 pohon, 2 variabel) hingga sekitar 0,90 dan cenderung mendatar setelah 300 pohon, sehingga penambahan pohon tidak lagi efektif dan hanya menambah waktu komputasi. Nilai `variablesPerSplit` = 8 memberi hasil terbaik; nilai terlalu kecil (2-4) membuat pohon kurang ekspresif, sedangkan nilai 10 sudah mendekati seluruh prediktor sehingga keragaman antar pohon menurun.

### 6.4 Alur Kerja

1. Tentukan area kajian dan periode, lalu filter koleksi Sentinel-2.
2. Lakukan masking awan dan buat komposit median.
3. Hitung indeks spektral dan tambahkan elevasi serta slope (14 prediktor).
4. Kumpulkan sampel, ekstrak nilai prediktor, dan bagi data latih/uji.
5. Lakukan *grid search* untuk menentukan hiperparameter.
6. Latih Random Forest final dengan parameter terbaik dan klasifikasikan citra.
7. Evaluasi dengan data uji (confusion matrix, OA, kappa, PA, UA).
8. Hitung kontribusi prediktor dan luas tiap kelas, lalu ekspor hasil.

## 7. Hasil

### 7.1 Peta Klasifikasi

![Gambar 05 - Peta klasifikasi](gambar/05_peta_klasifikasi.png)

*Gambar 05. Peta penutup lahan hasil klasifikasi Random Forest.* [ISI KETERANGAN: pola sebaran tiap kelas, misalnya kelas dominan di bagian mana dan di mana kelas lain terkonsentrasi.]

### 7.2 Feature Importance

![Gambar 07 - Feature importance](gambar/07_feature_importance.png)

*Gambar 07. Kontribusi relatif prediktor.*

| Peringkat | Prediktor | Importance |
|---|---|---|
| 1 | elevation | 557,06 |
| 2 | NDRE | 382,07 |
| 3 | B12 | 380,73 |
| 4 | B2 | 348,19 |
| 5 | B11 | 347,73 |
| 6 | slope | 342,87 |
| 7 | MNDWI | 333,11 |
| 8 | B3 | 317,82 |
| 9 | NDVI | 309,70 |
| 10 | B4 | 306,42 |
| 11 | EVI | 275,44 |
| 12 | NDBI | 268,29 |
| 13 | B8 | 256,11 |
| 14 | BSI | 252,14 |

Elevasi menjadi prediktor paling berpengaruh dengan selisih yang jelas dari prediktor lain, diikuti NDRE dan B12. Nilai importance prediktor lainnya relatif berdekatan, yang menunjukkan kontribusi yang cukup merata.

### 7.3 Confusion Matrix dan Metrik Akurasi

![Gambar 06 - Confusion matrix](gambar/06_confusion_matrix.png)

*Gambar 06. Confusion matrix (baris = data referensi, kolom = hasil klasifikasi).*

| Referensi \ Prediksi | 1 | 2 | 3 | 4 | 5 | Total |
|---|---|---|---|---|---|---|
| **1** | 72 | 0 | 1 | 0 | 0 | 73 |
| **2** | 2 | 37 | 0 | 2 | 4 | 45 |
| **3** | 4 | 0 | 38 | 1 | 0 | 43 |
| **4** | 1 | 0 | 2 | 64 | 1 | 68 |
| **5** | 0 | 4 | 1 | 2 | 84 | 91 |
| **Total** | 79 | 41 | 42 | 69 | 89 | 320 |

| Metrik | Nilai |
|---|---|
| **Overall Accuracy** | 0,9219 (92,19%) |
| **Kappa Coefficient** | 0,9002 |

| Kelas | Producer's Accuracy | User's Accuracy |
|---|---|---|
| 1 | 0,9863 (98,63%) | 0,9114 (91,14%) |
| 2 | 0,8222 (82,22%) | 0,9024 (90,24%) |
| 3 | 0,8837 (88,37%) | 0,9048 (90,48%) |
| 4 | 0,9412 (94,12%) | 0,9275 (92,75%) |
| 5 | 0,9231 (92,31%) | 0,9438 (94,38%) |

Dari 320 sampel uji, 295 terklasifikasi benar sehingga overall accuracy mencapai 92,19%. Nilai kappa 0,90 menunjukkan kesesuaian yang sangat baik antara hasil klasifikasi dan data referensi setelah memperhitungkan kebetulan. Producer's accuracy menunjukkan seberapa baik sampel referensi suatu kelas berhasil dikenali, sedangkan user's accuracy menunjukkan seberapa dapat diandalkan piksel yang dipetakan sebagai suatu kelas.

### 7.4 Luas Tiap Kelas

| Kelas | Nama | Luas (ha) | Persentase |
|---|---|---|---|
| 1 | [ISI] | [ISI DARI TABEL CONSOLE] | [ISI] |
| 2 | [ISI] | [ISI] | [ISI] |
| 3 | [ISI] | [ISI] | [ISI] |
| 4 | [ISI] | [ISI] | [ISI] |
| 5 | [ISI] | [ISI] | [ISI] |
| **Total** | | [ISI, sekitar 302.892] | 100% |

## 8. Pembahasan

**Kelas dengan akurasi tertinggi dan terendah.** Berdasarkan producer's accuracy, kelas 1 tertinggi (98,63%) karena hanya 1 dari 73 sampel referensinya yang salah dikenali, dan ciri spektralnya [ISI ALASAN, misalnya khas dan homogen]. Kelas 2 terendah (82,22%) karena 8 dari 45 sampelnya salah klasifikasi. Berdasarkan user's accuracy, kelas 5 tertinggi (94,38%) dan kelas 2 serta kelas 3 relatif lebih rendah (sekitar 90%).

**Kelas yang sering tertukar.** Kesalahan terbesar terjadi antara kelas 2 dan kelas 5 (4 sampel kelas 2 diprediksi sebagai kelas 5, dan 4 sampel kelas 5 diprediksi sebagai kelas 2), serta kelas 3 yang 4 sampelnya diprediksi sebagai kelas 1. [ISI PENYEBAB sesuai nama kelas, misalnya: kemiripan respons spektral, kondisi transisi antar tutupan, atau campuran objek dalam satu piksel 10-20 m. Contoh umum: lahan terbuka vs lahan terbangun karena sama-sama memiliki pantulan SWIR tinggi dan NDVI rendah.]

**Pengaruh prediktor.** Elevasi memberi kontribusi tertinggi, menandakan bahwa sebaran kelas di area kajian sangat dipengaruhi oleh ketinggian, dan data topografi melengkapi informasi spektral. NDRE dan band SWIR (B12, B11) juga penting karena membedakan kondisi vegetasi dan material permukaan. Slope dan MNDWI berada di tengah. Indeks BSI, NDBI, dan B8 memiliki importance terendah, kemungkinan karena informasinya sudah terwakili band dan indeks lain yang berkorelasi. Perlu dicatat bahwa importance bersifat relatif dan tidak menunjukkan hubungan sebab-akibat.

**Keterbatasan dan saran.**
- *Awan:* komposit median dapat masih memuat sisa awan atau bayangan awan, terutama di wilayah tropis. Saran: gunakan masking yang lebih ketat (misalnya Cloud Score+) atau perpanjang periode komposit.
- *Sampel:* jumlah sampel per kelas tidak seimbang (kelas 3 hanya 90, kelas 4 mencapai 389), dan sampel uji berasal dari interpretasi visual. Saran: tambah sampel kelas yang lebih kecil, gunakan sampel acak berstrata, dan validasi dengan data lapangan.
- *Resolusi:* resolusi 10-20 m menimbulkan piksel campuran pada lahan yang berukuran kecil atau berbatas tidak tegas. Saran: tambahkan fitur tekstur, data SAR (Sentinel-1), atau komposit multitemporal.
- *Evaluasi:* hasil dari satu pembagian latih/uji; validasi silang berulang akan memberi estimasi akurasi yang lebih stabil.

## 9. Kesimpulan

Klasifikasi penutup lahan di [ISI NAMA LOKASI] menggunakan Random Forest dengan 14 prediktor (band Sentinel-2, indeks spektral, elevasi, dan slope) menghasilkan overall accuracy 92,19% dan kappa 0,90 pada data uji independen. Hiperparameter terbaik hasil *grid search* adalah 300 pohon dengan 8 variabel per pemisahan. Elevasi, NDRE, dan B12 menjadi prediktor yang paling berpengaruh.

Kelas 1 dikenali paling baik, sedangkan kelas 2 paling rendah akibat tertukar dengan kelas lain, terutama kelas 5. Secara keseluruhan, hasil ini cukup andal untuk pemetaan penutup lahan tingkat regional, dan dapat ditingkatkan melalui penambahan sampel, pengendalian awan yang lebih baik, serta penambahan data pendukung.

## 10. Cara Menjalankan Ulang

1. Buka link script GEE pada bagian 1 dan salin ke akun Google Earth Engine Anda (atau buka langsung di Code Editor).
2. Pastikan aset yang dibutuhkan (batas area kajian dan sampel) dapat diakses; jika menggunakan aset pribadi, bagikan atau unggah ulang aset tersebut dan ubah path-nya di script.
3. Atur periode citra, batas tutupan awan, dan nama aset pada bagian parameter di awal script.
4. Klik **Run** dan tunggu hingga proses selesai. Hasil ditampilkan di tab **Console** (jumlah citra, sampel, grid search, confusion matrix, akurasi, feature importance, luas kelas) dan di peta.
5. Jika diperlukan, jalankan tugas ekspor di tab **Tasks** untuk menyimpan peta klasifikasi.
6. Simpan tangkapan layar hasil sebagai gambar 01, 05, 06, dan 07, lalu letakkan di folder `gambar/`.
7. Untuk hasil yang identik, gunakan `seed` yang sama pada pembagian data dan pelatihan Random Forest sesuai yang ada di script.
