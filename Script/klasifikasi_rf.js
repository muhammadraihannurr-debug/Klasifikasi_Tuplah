/*******************************************************************************
 KLASIFIKASI PENUTUP LAHAN MENGGUNAKAN RANDOM FOREST - GOOGLE EARTH ENGINE
*/

var CONFIG = {
  // ID asset milik Anda (format: projects/<project-gee-anda>/assets/<nama>)
  aoiAsset:   'projects/indonesia-2045/assets/AOI_Mamasa',
  trainAsset: 'projects/indonesia-2045/assets/Sampel_Training',   // sampel LATIH
  validAsset: 'projects/indonesia-2045/assets/Sampel_Uji',     // sampel UJI (terpisah!)

  // Periode citra Sentinel-2 untuk komposit
  startDate: '2025-01-01',
  endDate:   '2025-07-01',

  // Ambang persentase awan pada metadata scene (0-100)
  maxCloud: 50,

  // Ambang Cloud Score+ (piksel dengan skor >= ambang dianggap jernih)
  clearThreshold: 0.65,

  // Resolusi kerja (meter) untuk sampling, luas, dan ekspor
  scale: 20,

  // Seed acak agar pembagian data latih/uji dapat direproduksi
  seed: 42,

  // Folder tujuan ekspor di Google Drive
  driveFolder: 'Earth Engine'
};

// Skema kelas. Wajib memenuhi syarat tugas: minimal 4 kelas
// (vegetasi, badan air, lahan terbuka, lahan terbangun).
// ID harus berurutan 1, 2, 3, ... tanpa lompat, karena dipakai sebagai indeks
// pada perhitungan akurasi per kelas dan luas. Tambah baris jika kelas Anda lebih banyak.
// Nilai 'id' dan 'name' harus sama dengan atribut ID_Kelas dan KelasTupla pada sampel.
var kelas = [
  {id: 1, name: 'Vegetasi',       color: '#1E8C1E'},
  {id: 2, name: 'Badan Air',      color: '#0000FF'},
  {id: 3, name: 'Lahan Terbuka',  color: '#a65f04'},
  {id: 4, name: 'Lahan Terbangun',color: '#e80707'},
  {id: 5, name: 'Sawah',          color: '#F5C518'}
];

// Menyiapkan daftar ID, nama, dan warna dari skema kelas di atas.
var jumlah_kelas = kelas.length;
var id   = kelas.map(function(c) { return c.id; });
var nama_kelas = kelas.map(function(c) { return c.name; });
var warna      = kelas.map(function(c) { return c.color; });

// Dictionary warna berdasarkan ID kelas (kunci berupa teks), dipakai untuk
// mewarnai titik/poligon sampel pada peta.
var color_dict = ee.Dictionary(
  kelas.reduce(function(acc, c) {
    acc[c.id.toString()] = c.color;
    return acc;
  }, {})
);


/* =============================================================================
 1. DEFINISI AREA KAJIAN
============================================================================= */

// Memuat batas wilayah kajian dari asset.
var aoi = ee.FeatureCollection('projects/indonesia-2045/assets/AOI_Mamasa');

// Mengubah FeatureCollection menjadi satu geometri, dipakai untuk filter,
// clip, sampling, perhitungan luas, dan ekspor.
var geometry = aoi.geometry();

// Menampilkan luas AOI (km2) untuk deskripsi area kajian di README.
print('Luas AOI (km2):', geometry.area(1).divide(1e6));

// Menampilkan batas AOI pada peta (gambar 01_lokasi_kajian).
// fillColor transparan agar citra di bawahnya tetap terlihat.
Map.centerObject(aoi, 10);
Map.addLayer(
  aoi.style({color: 'red', fillColor: '00000000', width: 2}),
  {},
  '01 Lokasi Kajian'
);


/* =============================================================================
 2. PEMANGGILAN DAN PRA-PEMROSESAN CITRA
 Sentinel-2 Level-2A (surface reflectance) -> filter -> cloud masking dengan
 Cloud Score+ -> komposit median.
============================================================================= */

// Nama band yang digunakan sebagai prediktor reflektansi:
// B2 Blue, B3 Green, B4 Red, B8 NIR, B11 SWIR1, B12 SWIR2.
var S2_BANDS = ['B2', 'B3', 'B4', 'B8', 'B11', 'B12'];

// Koleksi Sentinel-2: pilih yang beririsan dengan AOI, pada periode tertentu,
// dengan awan scene di bawah ambang. Nilai dibagi 10000 agar menjadi reflektansi 0-1.
// Pembagian ini dilakukan SATU KALI saja (jangan dibagi lagi di tempat lain).
var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(geometry)
  .filterDate(CONFIG.startDate, CONFIG.endDate)
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', CONFIG.maxCloud))
  .map(function(img) {
    return img.divide(10000).copyProperties(img, img.propertyNames());
  });

// Pemeriksaan: jika jumlah 0, longgarkan periode atau ambang awan.
print('Jumlah citra Sentinel-2 tersedia:', s2.size());

// Cloud Score+: koleksi pasangan Sentinel-2 yang berisi skor kejernihan piksel.
var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var QA_BAND = 'cs_cdf';

// Menghubungkan Cloud Score+ ke setiap citra, lalu menyisakan piksel jernih saja.
var s2_cloudmask = s2
  .linkCollection(csPlus, [QA_BAND])
  .map(function(img) {
    var cloudMask = img.select(QA_BAND).gte(CONFIG.clearThreshold);
    return img.updateMask(cloudMask).copyProperties(img, img.propertyNames());
  });

// Komposit median: nilai tengah tiap piksel dari semua citra yang lolos mask.
// Median dipilih karena lebih tahan terhadap nilai ekstrem (sisa awan/bayangan)
// dibanding rata-rata.
var s2_composite = s2_cloudmask
  .median()
  .select(S2_BANDS)
  .clip(geometry);

// Parameter tampilan true color.
var viz = {min: 0, max: 0.3, bands: ['B4', 'B3', 'B2']};

// Menampilkan komposit (gambar 02_citra_komposit).
Map.addLayer(s2_composite, viz, '02 Citra Komposit Sentinel-2');


/* =============================================================================
 3. PENAMBAHAN PREDIKTOR
 Prediktor = band reflektansi + indeks spektral + topografi.
 Alasan pemilihan setiap prediktor wajib dijelaskan di README.
============================================================================= */

// ----- 3.1 Indeks spektral (dihitung langsung, tanpa library eksternal) -----

// NDVI = (NIR - Red) / (NIR + Red) -> menonjolkan vegetasi.
var NDVI = s2_composite.normalizedDifference(['B8', 'B4']).rename('NDVI');

// EVI -> vegetasi dengan koreksi pengaruh latar belakang/atmosfer,
// tidak mudah jenuh pada vegetasi rapat.
var EVI = s2_composite.expression(
  '2.5 * ((NIR - RED) / (NIR + 6 * RED - 7.5 * BLUE + 1))',
  {
    NIR:  s2_composite.select('B8'),
    RED:  s2_composite.select('B4'),
    BLUE: s2_composite.select('B2')
  }
).rename('EVI');

// MNDWI = (Green - SWIR1) / (Green + SWIR1) -> menonjolkan badan air
// dan menekan pengaruh area terbangun.
var MNDWI = s2_composite.normalizedDifference(['B3', 'B11']).rename('MNDWI');

// NDBI = (SWIR1 - NIR) / (SWIR1 + NIR) -> menonjolkan lahan terbangun.
var NDBI = s2_composite.normalizedDifference(['B11', 'B8']).rename('NDBI');

// BSI = ((SWIR1 + Red) - (NIR + Blue)) / ((SWIR1 + Red) + (NIR + Blue))
// -> menonjolkan lahan terbuka/tanah kosong.
var BSI = s2_composite.expression(
  '((SWIR1 + RED) - (NIR + BLUE)) / ((SWIR1 + RED) + (NIR + BLUE))',
  {
    SWIR1: s2_composite.select('B11'),
    RED:   s2_composite.select('B4'),
    NIR:   s2_composite.select('B8'),
    BLUE:  s2_composite.select('B2')
  }
).rename('BSI');

// NDRE = (NIR - RedEdge1) / (NIR + RedEdge1) -> sensitif terhadap kondisi
// kehijauan/klorofil vegetasi, membantu membedakan jenis vegetasi.
// B5 (red edge) diambil langsung dari koleksi karena tidak ada di S2_BANDS.
var s2_re = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(geometry)
  .filterDate(CONFIG.startDate, CONFIG.endDate)
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', CONFIG.maxCloud))
  .map(function(img) {
    return img.divide(10000).copyProperties(img, img.propertyNames());
  })
  .linkCollection(csPlus, [QA_BAND])
  .map(function(img) {
    return img.updateMask(img.select(QA_BAND).gte(CONFIG.clearThreshold));
  })
  .median()
  .clip(geometry);

var NDRE = s2_re.normalizedDifference(['B8', 'B5']).rename('NDRE');

// ----- 3.2 Fitur topografi -----

// Elevasi dari NASADEM (resolusi sekitar 30 m).
var elevFull = ee.Image('NASA/NASADEM_HGT/001').select('elevation');

// Kemiringan lereng (derajat). Dihitung pada DEM penuh (belum di-clip)
// agar piksel tepi AOI tidak salah hitung.
var slope = ee.Terrain.slope(elevFull).rename('slope');

var elev = elevFull.rename('elevation');

// Catatan: aspect tidak dipakai karena bersifat melingkar (0 derajat = 360 derajat)
// sehingga kurang cocok sebagai prediktor numerik biasa.

// ----- 3.3 Menggabungkan semua prediktor menjadi satu citra -----
var final_predictor = s2_composite
  .addBands([NDVI, EVI, MNDWI, NDBI, BSI, NDRE])
  .addBands([elev, slope])
  .toFloat()
  .clip(geometry);

// Memeriksa daftar band prediktor (isi tabel prediktor di README).
print('Daftar prediktor:', final_predictor.bandNames());
print('Jumlah prediktor:', final_predictor.bandNames().size());


/* =============================================================================
 4. PENGAMBILAN SAMPEL
 Sampel latih dan sampel uji berasal dari DUA asset terpisah, sehingga
 benar-benar independen. Sampel dibuat di QGIS/Google Earth lalu diunggah
 sebagai asset dengan atribut: ID_Kelas (angka) dan KelasTupla (nama kelas).
============================================================================= */

var sampelLatih = ee.FeatureCollection('projects/indonesia-2045/assets/Sampel_Training');
var sampelUji   = ee.FeatureCollection('projects/indonesia-2045/assets/Sampel_Uji');

// Jumlah sampel per kelas (laporkan di README).
print('Jumlah sampel LATIH per kelas:', sampelLatih.aggregate_histogram('id'));
print('Jumlah sampel UJI per kelas:',   sampelUji.aggregate_histogram('ID_Kelas'));

// Fungsi bantu: memberi gaya warna pada fitur sampel berdasarkan ID kelas.
var warnai = function(fc) {
  return fc.map(function(f) {
    var key = f.getNumber('id').int().format('%d');
    var c = color_dict.getString(key);
    return f.set('style', {color: c, fillColor: c, pointSize: 5, width: 1.2});
  });
};

// Menampilkan sebaran sampel latih (gambar 03) dan sampel uji (gambar 04).
Map.addLayer(warnai(sampelLatih).style({styleProperty: 'style'}), {}, '03 Sampel Latih');
Map.addLayer(warnai(sampelUji).style({styleProperty: 'style'}),   {}, '04 Sampel Uji');


/* =============================================================================
 5. PEMBAGIAN DATA LATIH DAN UJI (UNTUK TUNING)
 Sampel latih dibagi lagi 70:30 hanya untuk memilih hyperparameter.
 Sampel UJI independen (asset terpisah) disimpan khusus untuk evaluasi akhir,
 sehingga akurasi akhir tidak terlalu optimistis.
============================================================================= */

// Kolom acak 0-1 pada tiap fitur; seed menjaga hasil tetap sama setiap dijalankan.
var random_col = sampelLatih.randomColumn('random', CONFIG.seed);

// 70% untuk melatih model saat tuning, 30% untuk menilai kombinasi parameter.
var titik_latih = random_col.filter(ee.Filter.lt('random', 0.7));
var titik_tes   = random_col.filter(ee.Filter.gte('random', 0.7));

// Mengambil nilai semua prediktor pada lokasi sampel.
// tileScale besar membantu menghindari error memori.
var training = final_predictor.sampleRegions({
  collection: titik_latih,
  properties: ['id'],
  scale: CONFIG.scale,
  tileScale: 16
});

var test = final_predictor.sampleRegions({
  collection: titik_tes,
  properties: ['id'],
  scale: CONFIG.scale,
  tileScale: 16
});

print('Jumlah baris data latih (tuning):', training.size());
print('Jumlah baris data tes (tuning):',   test.size());


/* =============================================================================
 6. PELATIHAN RANDOM FOREST DAN HYPERPARAMETER TUNING
============================================================================= */

// Rentang parameter yang diuji.
// numberOfTrees      : jumlah pohon keputusan.
// variablesPerSplit  : jumlah prediktor yang dipertimbangkan pada tiap pemisahan node.
// PENTING: nilai variablesPerSplit tidak boleh melebihi jumlah prediktor.
var numTreesList = ee.List.sequence(100, 500, 100);
var variablesplit = ee.List.sequence(2, 10, 2);

// Grid search: latih model untuk setiap kombinasi, hitung overall accuracy
// pada data tes, simpan hasilnya sebagai Feature.
var accuracies = numTreesList.map(function(numTrees) {
  return variablesplit.map(function(variablesPerSplit) {

    var classifier = ee.Classifier.smileRandomForest({
      numberOfTrees: numTrees,
      variablesPerSplit: variablesPerSplit,
      seed: CONFIG.seed
    }).train({
      features: training,
      classProperty: 'id',
      inputProperties: final_predictor.bandNames()
    });

    var accuracy = test
      .classify(classifier)
      .errorMatrix('id', 'classification')
      .accuracy();

    return ee.Feature(null, {
      accuracy: accuracy,
      numberOfTrees: numTrees,
      variableSplit: variablesPerSplit
    });
  });
}).flatten();

var accuraciesFC = ee.FeatureCollection(accuracies);
print('Hasil Grid Search:', accuraciesFC);

// Grafik akurasi vs jumlah pohon (satu garis per nilai variablesPerSplit).
print(ui.Chart.feature.groups({
  features: accuraciesFC,
  xProperty: 'numberOfTrees',
  yProperty: 'accuracy',
  seriesProperty: 'variableSplit'
}).setOptions({
  title: 'Hyperparameter Tuning: Akurasi vs Jumlah Pohon',
  hAxis: {title: 'Jumlah Pohon (numberOfTrees)'},
  vAxis: {title: 'Overall Accuracy'},
  lineWidth: 2,
  pointSize: 4
}));

// Grafik akurasi vs variablesPerSplit (satu garis per jumlah pohon).
print(ui.Chart.feature.groups({
  features: accuraciesFC,
  xProperty: 'variableSplit',
  yProperty: 'accuracy',
  seriesProperty: 'numberOfTrees'
}).setOptions({
  title: 'Hyperparameter Tuning: Akurasi vs Variables per Split',
  hAxis: {title: 'Variables per Split'},
  vAxis: {title: 'Overall Accuracy'},
  lineWidth: 2,
  pointSize: 4
}));

// Memilih kombinasi dengan akurasi tertinggi.
var bestCombo = accuraciesFC.sort('accuracy', false).first();
print('Kombinasi Parameter Terbaik:', bestCombo);

var bestNumTrees = bestCombo.getNumber('numberOfTrees');
var bestVarSplit = bestCombo.getNumber('variableSplit');

// Model final dilatih ulang dengan SELURUH sampel latih (bukan hanya 70%)
// agar model memanfaatkan semua data yang tersedia.
var trainingAll = final_predictor.sampleRegions({
  collection: sampelLatih,
  properties: ['id'],
  scale: CONFIG.scale,
  tileScale: 16
});

var model_rf_final = ee.Classifier.smileRandomForest({
  numberOfTrees: bestNumTrees,
  variablesPerSplit: bestVarSplit,
  seed: CONFIG.seed
}).train({
  features: trainingAll,
  classProperty: 'id',
  inputProperties: final_predictor.bandNames()
});


/* =============================================================================
 7. KLASIFIKASI
============================================================================= */

// Menerapkan model ke setiap piksel citra prediktor.
var klasifikasi_final = final_predictor.classify(model_rf_final).clip(geometry);

// Menampilkan peta klasifikasi (gambar 05_peta_klasifikasi).
Map.addLayer(
  klasifikasi_final,
  {min: 1, max: jumlah_kelas, palette: warna},
  '05 Peta Klasifikasi RF'
);


/* =============================================================================
 8. EVALUASI AKURASI
 Menggunakan sampel UJI independen (asset terpisah dari sampel latih).
============================================================================= */

// Mengambil kelas hasil klasifikasi pada lokasi sampel uji.
// Band hasil classify() bernama 'classification'.
var sampled = klasifikasi_final.sampleRegions({
  collection: sampelUji,
  properties: ['id'],
  scale: CONFIG.scale,
  tileScale: 16
});

// Urutan kelas pada confusion matrix mengikuti daftar ID kelas.
var order = sampelUji.aggregate_array('id').distinct().sort();

// Confusion matrix: baris = kelas referensi (aktual), kolom = kelas prediksi.
var confMatrix = sampled.errorMatrix({
  actual: 'id',
  predicted: 'classification',
  order: order
});

print('Urutan kelas pada matrix:', order);
print('Confusion Matrix:', confMatrix);
print('Overall Accuracy:', confMatrix.accuracy());
print('Kappa Coefficient:', confMatrix.kappa());
print("Producer's Accuracy:", confMatrix.producersAccuracy());
print("User's Accuracy:", confMatrix.consumersAccuracy());

// ----- 8.1 Producer's Accuracy, User's Accuracy, dan F1-score per kelas -----
var oa    = confMatrix.accuracy();
var kappa = confMatrix.kappa();
var pa = confMatrix.producersAccuracy().toList().flatten();
var ua = confMatrix.consumersAccuracy().toList().flatten();

var barisKelas = order.map(function(id) {
  // ID dimulai dari 1, sedangkan indeks list dimulai dari 0.
  var idx = ee.Number(id).subtract(1);

  var paVal = ee.Number(pa.get(idx)).multiply(100);
  var uaVal = ee.Number(ua.get(idx)).multiply(100);

  // F1 = 2 x PA x UA / (PA + UA); jika PA+UA = 0 maka F1 = 0.
  var jumlah = paVal.add(uaVal);
  var f1Val = ee.Algorithms.If(
    jumlah.gt(0),
    ee.Number(2).multiply(paVal).multiply(uaVal).divide(jumlah),
    0
  );

  return ee.Feature(null, {
    'Indikator_atau_Kelas': ee.List(nama_kelas).get(idx),
    'ID_Kelas': id,
    'Producer_Accuracy_Persen': paVal,
    'User_Accuracy_Persen': uaVal,
    'F1_Score_Persen': f1Val
  });
});

// Baris ringkasan keseluruhan. Kolom 'Nilai_Total' berisi OA dalam persen
// dan Kappa dalam skala aslinya (0-1); skalanya berbeda, perhatikan saat membaca.
var barisTotal = ee.List([
  ee.Feature(null, {'Indikator_atau_Kelas': 'OVERALL ACCURACY (%)',
                    'Nilai_Total': oa.multiply(100)}),
  ee.Feature(null, {'Indikator_atau_Kelas': 'KAPPA COEFFICIENT (0-1)',
                    'Nilai_Total': kappa})
]);

var tabelAkurasi = ee.FeatureCollection(barisKelas.cat(barisTotal));
print('Tabel Akurasi:', tabelAkurasi);

// ----- 8.2 Feature importance -----
// explain() mengembalikan informasi model, termasuk kontribusi relatif tiap prediktor.
var explain = model_rf_final.explain();
var featureImportance = ee.Dictionary(explain.get('importance'));

var importanceFC = ee.FeatureCollection(
  featureImportance.keys().map(function(key) {
    return ee.Feature(null, {
      band_name: key,
      importance: featureImportance.get(key)
    });
  })
);

var importanceCollection = importanceFC.sort('importance', false);
print('Kontribusi relatif prediktor:', importanceCollection);

// Grafik batang importance (gambar 07_feature_importance).
print(ui.Chart.feature.byFeature({
  features: importanceCollection,
  xProperty: 'band_name',
  yProperties: ['importance']
}).setChartType('BarChart').setOptions({
  title: 'Kontribusi Relatif Prediktor (Feature Importance)',
  hAxis: {title: 'Importance'},
  vAxis: {title: 'Prediktor'},
  legend: {position: 'none'}
}));

// ----- 8.3 Luas tiap kelas -----
// pixelArea() memberi luas tiap piksel (m2); dibagi 10000 menjadi hektar.
// Luas dijumlahkan per kelas dengan reducer group (band ke-2 = hasil klasifikasi).
var class_areas = ee.Image.pixelArea()
  .divide(10000)
  .addBands(klasifikasi_final)
  .reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'DN'}),
    geometry: geometry,
    scale: CONFIG.scale,
    maxPixels: 1e13
  }).get('groups');

var areaTable = ee.FeatureCollection(
  ee.List(class_areas).map(function(item) {
    var dict = ee.Dictionary(item);
    var id = ee.Number(dict.get('DN'));
    return ee.Feature(null, {
      'id': id,
      'Nama_Kelas': ee.List(nama_kelas).get(id.subtract(1)),
      'Luas_ha': ee.Number(dict.get('sum'))
    });
  })
);

print('Tabel Luas Tiap Kelas (ha):', areaTable);


/* =============================================================================
 9. VISUALISASI DAN EKSPOR
============================================================================= */

// ----- 9.1 Legenda peta -----
var makeColorBox = function(hexColor) {
  return ui.Label('', {
    backgroundColor: hexColor,
    padding: '8px',
    margin: '0 6px 2px 0',
    border: '1px solid rgba(0,0,0,0.25)'
  });
};

var legend = ui.Panel({
  style: {
    position: 'bottom-right',
    padding: '8px 12px',
    backgroundColor: 'white',
    border: '1px solid #bbb'
  }
});

legend.add(ui.Label('Kelas Penutup Lahan', {
  fontWeight: 'bold', fontSize: '11px', margin: '0 0 6px 0'
}));

for (var li = 0; li < jumlah_kelas; li++) {
  legend.add(ui.Panel({
    widgets: [
      makeColorBox(warna[li]),
      ui.Label(nama_kelas[li], {fontSize: '10px', margin: '2px 0'})
    ],
    layout: ui.Panel.Layout.Flow('horizontal')
  }));
}

Map.add(legend);

// ----- 9.2 Ekspor (jalankan lewat tab Tasks -> Run) -----

// Peta hasil klasifikasi (GeoTIFF).
Export.image.toDrive({
  image: klasifikasi_final,
  description: 'Klasifikasi_RF_LULC',
  folder: CONFIG.driveFolder,
  region: geometry,
  scale: CONFIG.scale,
  crs: 'EPSG:4326',
  fileFormat: 'GeoTIFF',
  maxPixels: 1e13
});

// Tabel akurasi per kelas (CSV).
Export.table.toDrive({
  collection: tabelAkurasi,
  description: 'Ringkasan_Akurasi_LULC',
  folder: CONFIG.driveFolder,
  fileFormat: 'CSV',
  selectors: [
    'Indikator_atau_Kelas', 'id',
    'Producer_Accuracy_Persen', 'User_Accuracy_Persen',
    'F1_Score_Persen', 'Nilai_Total'
  ]
});

// Tabel luas tiap kelas (CSV).
Export.table.toDrive({
  collection: areaTable,
  description: 'Luas_LULC_Hektar',
  folder: CONFIG.driveFolder,
  fileFormat: 'CSV',
  selectors: ['id', 'Nama_Kelas', 'Luas_ha']
});

// Tabel feature importance (CSV).
Export.table.toDrive({
  collection: importanceCollection,
  description: 'Feature_Importance_RF',
  folder: CONFIG.driveFolder,
  fileFormat: 'CSV',
  selectors: ['band_name', 'importance']
});

// Menyimpan model sebagai asset (opsional) agar bisa dipakai ulang tanpa melatih lagi.
// Hapus tanda komentar dan ganti assetId dengan milik Anda jika diperlukan.
// Export.classifier.toAsset({
//   classifier: model_rf_final,
//   description: 'RF_Model_LULC',
//   assetId: 'projects/NAMA-PROJECT-ANDA/assets/RF_Model_LULC'
// });
