/**
 * download-models.js
 * Automatically downloads all required face-api.js model weights
 * into public/models/.
 *
 * Usage:  node download-models.js
 */

const https = require('https');
const fs    = require('fs');
const path  = require('path');

const BASE_URL  = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights';
const MODEL_DIR = path.join(__dirname, 'public', 'models');

const FILES = [
  'tiny_face_detector_model-weights_manifest.json',
  'tiny_face_detector_model-shard1',
  'face_landmark_68_model-weights_manifest.json',
  'face_landmark_68_model-shard1',
  'face_recognition_model-weights_manifest.json',
  'face_recognition_model-shard1',
  'face_recognition_model-shard2',
];

// Create output directory
if (!fs.existsSync(MODEL_DIR)) {
  fs.mkdirSync(MODEL_DIR, { recursive: true });
  console.log(`Created directory: ${MODEL_DIR}\n`);
}

function download(filename) {
  return new Promise((resolve, reject) => {
    const dest = path.join(MODEL_DIR, filename);

    // Skip only if file exists AND is larger than 1 KB (guards against corrupt/incomplete files)
    if (fs.existsSync(dest) && fs.statSync(dest).size > 1024) {
      console.log(`  ✔  ${filename} (already exists, skipped)`);
      return resolve();
    }
    // Remove incomplete file if present
    if (fs.existsSync(dest)) fs.unlinkSync(dest);

    const url  = `${BASE_URL}/${filename}`;
    const file = fs.createWriteStream(dest);

    process.stdout.write(`  ↓  ${filename} … `);

    function get(requestUrl) {
      https.get(requestUrl, (res) => {
        // Follow redirects
        if (res.statusCode === 301 || res.statusCode === 302) {
          file.close();
          return get(res.headers.location);
        }
        if (res.statusCode !== 200) {
          file.close();
          fs.unlinkSync(dest);
          return reject(new Error(`HTTP ${res.statusCode} for ${filename}`));
        }

        const total = parseInt(res.headers['content-length'] || '0', 10);
        let received = 0;

        res.on('data', chunk => {
          received += chunk.length;
          if (total) {
            process.stdout.write(`\r  ↓  ${filename} … ${Math.round(received / total * 100)}%   `);
          }
        });

        res.pipe(file);
        file.on('finish', () => {
          file.close();
          console.log(`\r  ✔  ${filename} (${(received / 1024).toFixed(0)} KB)      `);
          resolve();
        });
      }).on('error', (err) => {
        file.close();
        if (fs.existsSync(dest)) fs.unlinkSync(dest);
        reject(err);
      });
    }

    get(url);
  });
}

(async () => {
  console.log('Downloading face-api.js model weights…\n');
  let ok = 0, fail = 0;

  for (const file of FILES) {
    try {
      await download(file);
      ok++;
    } catch (err) {
      console.error(`  ✘  ${file}: ${err.message}`);
      fail++;
    }
  }

  console.log(`\nDone — ${ok} downloaded, ${fail} failed.`);
  if (fail === 0) {
    console.log('\nAll models ready. You can now run:  npm run dev\n');
  } else {
    console.log('\nSome files failed. Check your internet connection and retry.\n');
    process.exit(1);
  }
})();
