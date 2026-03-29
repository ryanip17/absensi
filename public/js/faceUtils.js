/**
 * faceUtils.js — shared face-api.js helpers
 *
 * Expects face-api.js to already be loaded via <script> tag.
 * Models must be placed in /models/ (see README).
 */

const MODEL_URL = '/models';

/** Load the three models required for recognition. */
async function loadModels() {
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
  ]);
}

const TINY_OPTIONS = new faceapi.TinyFaceDetectorOptions({
  inputSize  : 320,
  scoreThreshold: 0.5
});

/**
 * Detect a single face and return its full result
 * (detection + landmarks + descriptor).
 * Returns null if no face found.
 *
 * @param {HTMLVideoElement} videoEl
 */
async function detectFace(videoEl) {
  return faceapi
    .detectSingleFace(videoEl, TINY_OPTIONS)
    .withFaceLandmarks()
    .withFaceDescriptor();
}

/**
 * Draw detections + landmarks on a canvas overlaid on the video.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {HTMLVideoElement}  video
 * @param {object|null}       detection  result from detectSingleFace chain
 */
function drawDetection(canvas, video, detection) {
  const dims = faceapi.matchDimensions(canvas, video, true);
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);

  if (!detection) return;

  const resized = faceapi.resizeResults(detection, dims);
  faceapi.draw.drawDetections(canvas, resized);
  faceapi.draw.drawFaceLandmarks(canvas, resized);
}

/**
 * Start the webcam and attach the stream to a <video> element.
 *
 * @param {HTMLVideoElement} videoEl
 * @returns {MediaStream}
 */
async function startCamera(videoEl) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: 640, height: 480, facingMode: 'user' },
    audio: false
  });
  videoEl.srcObject = stream;
  await new Promise(resolve => { videoEl.onloadedmetadata = resolve; });
  return stream;
}

/**
 * Stop all tracks in a MediaStream.
 * @param {MediaStream} stream
 */
function stopCamera(stream) {
  if (stream) stream.getTracks().forEach(t => t.stop());
}

/**
 * Convert a descriptor (Float32Array or plain Array) to a plain JS array
 * safe to JSON.stringify and send to the API.
 */
function descriptorToArray(descriptor) {
  return Array.from(descriptor);
}
