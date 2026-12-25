import {
  app,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  getFirestore,
  collection,
  addDoc,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  getDoc,
  query,
  orderBy,
  limit,
  serverTimestamp,
  getAI,
  getGenerativeModel,
  GoogleAIBackend
} from "./firebaseConfig.js";
// Paste your reCAPTCHA Enterprise site key here to switch Gemini on.
const RECAPTCHA_SITE_KEY = "6Lf2PVAuAAAAAPx3uLEFBQT38Ro6VnKDqPmJB7FR";
const GEMINI_MODEL = "gemini-3.5-flash-lite";

if (RECAPTCHA_SITE_KEY) {
  if (["localhost", "127.0.0.1"].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY) });
}
const auth = getAuth(app);
const db = getFirestore(app);
const ai = getAI(app, { backend: new GoogleAIBackend() });
const model = getGenerativeModel(ai, { model: GEMINI_MODEL });

const $ = id => document.getElementById(id);
const say = (message, isError = false) => {
  const box = $("message");
  box.textContent = message;
  box.hidden = !message;
  box.classList.toggle("is-error", isError);
};
let reportUnsubscribe = null;
let pointsUnsubscribe = null;
let heatUnsubscribe = null;
let latestReports = [];
let currentLocation = null;

$("year").textContent = new Date().getFullYear();

async function run(button, action) {
  say("");
  if (button) button.disabled = true;
  try { await action(); }
  catch (error) {
    console.error(error);
    say(friendlyError(error), true);
  } finally {
    if (button) button.disabled = false;
  }
}

function friendlyError(error) {
  const code = error?.code || "";
  const messages = {
    "auth/email-already-in-use": "That email already has an account. Try logging in.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/weak-password": "Choose a stronger password with at least 6 characters.",
    "auth/popup-closed-by-user": "The Google sign-in window was closed.",
    "permission-denied": "Firebase denied this action. Check that the latest Firestore rules are published.",
    "unavailable": "Service temporarily unavailable. Check your connection and try again."
  };
  return messages[code] || error?.message || "Something went wrong. Please try again.";
}

function el(tag, props = {}) {
  return Object.assign(document.createElement(tag), props);
}

function mapsUrl(lat, lng) {
  return `https://www.google.com/maps?q=${encodeURIComponent(Number(lat))},${encodeURIComponent(Number(lng))}`;
}

let latestPoints = [];

async function ensureVolunteerProfile(user) {
  const ref = doc(db, "volunteers", user.uid);
  if ((await getDoc(ref)).exists()) return;
  const name = user.displayName || user.email?.split("@")[0] || "Community member";
  await setDoc(ref, { displayName: name.slice(0, 60), email: user.email || "", joinedAt: serverTimestamp() });
}

$("auth-form").addEventListener("submit", event => {
  event.preventDefault();
  const intent = event.submitter?.value || "login";
  run(event.submitter, async () => {
    const email = $("email").value.trim();
    const password = $("password").value;
    await (intent === "signup"
      ? createUserWithEmailAndPassword(auth, email, password)
      : signInWithEmailAndPassword(auth, email, password));
  });
});
$("google-login").addEventListener("click", event => run(event.currentTarget, async () => {
  await signInWithPopup(auth, new GoogleAuthProvider());
}));
$("reset-password").addEventListener("click", event => run(event.currentTarget, async () => {
  const email = $("email").value.trim();
  if (!email) throw new Error("Enter your email address first.");
  await sendPasswordResetEmail(auth, email);
  say("Password reset email sent. Check your inbox.");
}));
$("logout").addEventListener("click", () => run($("logout"), () => signOut(auth)));
$("filter").addEventListener("change", renderReports);
$("top-report").addEventListener("click", () => $("report").scrollIntoView({ behavior: "smooth" }));

onAuthStateChanged(auth, async user => {
  [reportUnsubscribe, pointsUnsubscribe, heatUnsubscribe].forEach(stop => stop?.());
  reportUnsubscribe = pointsUnsubscribe = heatUnsubscribe = null;
  $("auth").hidden = !!user;
  $("app-content").hidden = !user;
  $("logout").hidden = !user;
  if (!user) {
    $("profile-name").textContent = "Community member";
    $("profile-email").textContent = "Sign in to continue";
    $("avatar").textContent = "S";
    latestReports = [];
    latestPoints = [];
    return;
  }
  try { await ensureVolunteerProfile(user); }
  catch (error) { console.warn("Volunteer profile could not be created:", error); }
  $("profile-name").textContent = user.displayName || "Community member";
  $("profile-email").textContent = user.email || "";
  $("avatar").textContent = (user.displayName || user.email || "S").charAt(0).toUpperCase();
  $("greeting").textContent = `Welcome back, ${(user.displayName || "neighbor").split(" ")[0]}.`;

  const recentReports = query(collection(db, "reports"), orderBy("createdAt", "desc"), limit(60));
  reportUnsubscribe = onSnapshot(recentReports, snapshot => {
    latestReports = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    renderReports();
    updateStats();
  }, error => say(friendlyError(error), true));

  pointsUnsubscribe = onSnapshot(collection(db, "points"), snapshot => {
    latestPoints = snapshot.docs.map(item => item.data());
    renderPoints();
  }, error => console.warn("Points unavailable:", error));

  heatUnsubscribe = onSnapshot(doc(db, "config", "heat"), snapshot => {
    const heat = snapshot.data();
    $("heat-message").textContent = heat?.active
      ? (heat.message || "A community heat alert is active. Stay hydrated and seek shade.")
      : "No active community heat alert has been posted. Check official weather guidance during hot weather.";
    $("heat-section").classList.toggle("heat-alert-active", !!heat?.active);
  }, error => console.warn("Heat alert unavailable:", error));
});

// Compresses images before saving them in Firestore. For production, use Firebase Storage.
async function shrinkPhoto(file) {
  if (!file) throw new Error("Choose a photo first.");
  if (!file.type.startsWith("image/")) throw new Error("Please select an image file.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Photo must be smaller than 8 MB.");
  const image = await createImageBitmap(file);
  const max = 720;
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = canvas.toDataURL("image/jpeg", 0.55);
  if (data.length > 400000) throw new Error("This photo is still too large. Choose a smaller image.");
  return data;
}

function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Location is not supported by this browser."));
    navigator.geolocation.getCurrentPosition(
      position => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => reject(new Error("Location permission was not granted. Allow location access and try again.")),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  });
}

$("locate-report").addEventListener("click", event => run(event.currentTarget, async () => {
  currentLocation = await locate();
  $("location-status").textContent = `Location ready • ${currentLocation.lat.toFixed(4)}, ${currentLocation.lng.toFixed(4)}`;
}));

$("photo").addEventListener("change", () => {
  const file = $("photo").files[0];
  $("photo-label").textContent = file ? file.name : "Choose a photo";
  if (!file) { $("photo-preview").hidden = true; return; }
  $("photo-preview").src = URL.createObjectURL(file);
  $("photo-preview").hidden = false;
});

$("report-form").addEventListener("submit", event => {
  event.preventDefault();
  run(event.submitter, async () => {
    if (!auth.currentUser) throw new Error("Please sign in first.");
    const file = $("photo").files[0];
    const [photo, location] = await Promise.all([shrinkPhoto(file), currentLocation || locate()]);
    $("location-status").textContent = `Location ready • ${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`;
    say("Analyzing the photo with Gemini…");
    const aiResult = await analyzeWaste(photo);
    await addDoc(collection(db, "reports"), {
      photo,
      area: $("area").value.trim(),
      lat: location.lat,
      lng: location.lng,
      status: "open",
      reporter: auth.currentUser.uid,
      createdAt: serverTimestamp(),
      category: aiResult.category,
      severity: aiResult.severity,
      recycle: aiResult.recyclable,
      aiSummary: aiResult.summary
    });
    event.target.reset();
    currentLocation = null;
    $("photo-preview").hidden = true;
    $("photo-label").textContent = "Choose a photo";
    $("location-status").textContent = "Your location will be requested when you submit.";
    say("Report submitted. Thank you for helping Spotless Karachi!");
  });
});

async function analyzeWaste(photo) {
  const fallback = { category: "Unclassified waste", severity: "medium", recyclable: "AI analysis unavailable. A volunteer can inspect this report.", summary: "Photo submitted for community review." };
  try {
    const result = await model.generateContent([
      `You are a careful waste-sorting assistant for a Karachi civic-cleanup app.
Inspect this image and return ONLY valid JSON with these keys:
category: one of "Mixed waste", "Plastic", "Organic", "Construction debris", "Electronic waste", "Medical waste", "Other", "Unclear".
severity: one of "low", "medium", "high". Assess visible amount and public-space impact, not health diagnoses.
recyclable: a short practical note, max 180 characters. Do not claim an item is recyclable if uncertain.
summary: a neutral description, max 160 characters.
If the image is unclear or does not show waste, use category "Unclear" and say so. Do not identify people.`,
      { inlineData: { mimeType: "image/jpeg", data: photo.split(",")[1] } }
    ]);
    const raw = result.response.text().replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    const allowedCategories = ["Mixed waste", "Plastic", "Organic", "Construction debris", "Electronic waste", "Medical waste", "Other", "Unclear"];
    return {
      category: allowedCategories.includes(parsed.category) ? parsed.category : "Other",
      severity: ["low", "medium", "high"].includes(parsed.severity) ? parsed.severity : "medium",
      recyclable: String(parsed.recyclable || "").slice(0, 180),
      summary: String(parsed.summary || "").slice(0, 160)
    };
  } catch (error) {
    console.warn("Gemini analysis failed; report will still be submitted.", error);
    return fallback;
  }
}

function renderReports() {
  const filter = $("filter").value;
  const visible = latestReports.filter(report => !filter || report.status === filter);
  const container = $("report-list");
  if (!visible.length) {
    container.innerHTML = '<div class="empty-state">No reports in this view yet. Be the first to report a problem.</div>';
    return;
  }
  container.replaceChildren(...visible.map(report => createReportCard(report)));
}

function createReportCard(report) {
  const card = el("article", { className: "report-card" });
  if (report.photo) card.append(el("img", { className: "report-image", src: report.photo, alt: "Community waste report" }));
  const body = el("div", { className: "report-card-body" });
  const title = el("h3", { textContent: report.area || "Unspecified area" });
  const status = el("span", { className: `status-pill status-${report.status || "open"}`, textContent: (report.status || "open").replace("-", " ") });
  const meta = el("p", { className: "report-meta", textContent: `${report.category || "Waste report"}${report.severity ? ` • ${report.severity} priority` : ""}` });
  body.append(title, status, meta);
  if (report.aiSummary) body.append(el("p", { className: "report-desc", textContent: report.aiSummary }));
  if (report.recycle) body.append(el("p", { className: "report-desc", textContent: `♻ ${report.recycle}` }));
  if (report.afterPhoto) {
    const after = el("img", { className: "report-image", src: report.afterPhoto, alt: "After cleanup" });
    after.style.height = "100px";
    body.append(after);
  }
  const link = el("a", { className: "card-link", href: mapsUrl(report.lat, report.lng), target: "_blank", rel: "noopener", textContent: "View location ↗" });
  body.append(link);
  const actions = el("div", { className: "card-actions" });
  const actionButton = (label, changes) => {
    const button = el("button", { className: "button button-light", textContent: label });
    button.addEventListener("click", () => run(button, async () => {
      await updateDoc(doc(db, "reports", report.id), changes);
      say("Report updated.");
    }));
    actions.append(button);
  };
  const me = auth.currentUser?.uid;
  if (report.status === "open" && report.reporter !== me) {
    actionButton("Claim cleanup", { status: "claimed", claimedBy: me });
  }
  if (report.status === "claimed" && report.claimedBy === me) {
    const input = el("input", { type: "file", accept: "image/*", "aria-label": "Upload after cleanup photo" });
    input.addEventListener("change", () => run(input, async () => {
      const afterPhoto = await shrinkPhoto(input.files[0]);
      await updateDoc(doc(db, "reports", report.id), { status: "done", doneAt: serverTimestamp(), afterPhoto });
      say("Cleanup marked complete. The person who reported it can verify the result.");
    }));
    actions.append(input);
    actionButton("Release claim", { status: "open", claimedBy: "" });
  }
  if (report.status === "done" && report.reporter === me && report.claimedBy !== me) {
    actionButton("Confirm clean", { status: "verified" });
  }
  if (actions.childElementCount) body.append(actions);
  card.append(body);
  return card;
}

function updateStats() {
  const total = latestReports.length;
  const cleaned = latestReports.filter(report => ["done", "verified"].includes(report.status)).length;
  const open = latestReports.filter(report => report.status === "open").length;
  const durations = latestReports.filter(report => report.doneAt?.toMillis && report.createdAt?.toMillis)
    .map(report => (report.doneAt.toMillis() - report.createdAt.toMillis()) / 3600000)
    .filter(hours => hours >= 0);
  const avg = durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : null;
  $("stat-reports").textContent = total;
  $("stat-cleaned").textContent = cleaned;
  $("stat-open").textContent = open;
  $("stat-time").textContent = avg === null ? "—" : `${avg.toFixed(1)}h`;
  const verified = latestReports.filter(report => report.status === "verified").length;
  const rate = total ? Math.round(verified / total * 100) : 0;
  $("impact-rate").textContent = `${rate}%`;
  $("impact-progress").style.width = `${rate}%`;
  $("impact-copy").textContent = `${verified} of ${total} reports have been confirmed clean by their reporter.`;
}

function distanceKm(a, b) {
  const rad = value => value * Math.PI / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function renderPoints(points = latestPoints) {
  const list = $("points-list");
  if (!points.length) {
    list.innerHTML = '<p class="muted">No water or shade points have been added yet. An admin can add verified locations to the Firestore <code>points</code> collection.</p>';
    return;
  }
  list.replaceChildren(...points.slice(0, 5).map(point => {
    const item = el("div", { className: "point-item" });
    const copy = el("div");
    copy.append(el("strong", { textContent: point.name || "Community point" }));
    copy.append(el("small", { textContent: point.type || "Water / shade" }));
    const link = el("a", { href: mapsUrl(point.lat, point.lng), target: "_blank", rel: "noopener", textContent: "Directions ↗" });
    item.append(copy, link);
    return item;
  }));
}

// Shows the saved points without asking for the visitor's location
function findNearbyPoints() {
  renderPoints();
  $("points-list").scrollIntoView({ behavior: "smooth", block: "center" });
}

$("find-points").addEventListener("click", findNearbyPoints);
$("find-points-secondary").addEventListener("click", findNearbyPoints);


