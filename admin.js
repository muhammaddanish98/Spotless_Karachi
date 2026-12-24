import {
  app, getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, getFirestore,
  collection, addDoc, doc, setDoc, getDoc, deleteDoc, onSnapshot
} from "./firebaseConfig.js";

const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);
let stops = [];

const say = text => { $("message").textContent = text; $("message").hidden = !text; };
const run = async action => {
  say("");
  try { await action(); } catch (error) { say(error.message); }
};
const submit = (id, action) => $(id).addEventListener("submit", event => {
  event.preventDefault();
  run(action);
});

submit("login", () => signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value));
$("logout").onclick = () => signOut(auth);

submit("heat", async () => {
  await setDoc(doc(db, "config", "heat"), { active: $("heat-active").checked, message: $("heat-text").value.trim() });
  say("Alert saved.");
});

submit("point", async () => {
  await addDoc(collection(db, "points"), {
    name: $("name").value.trim(), type: $("type").value,
    lat: Number($("lat").value), lng: Number($("lng").value)
  });
  $("point").reset();
  say("Point added.");
});

function list(name, box, label) {
  return onSnapshot(collection(db, name), snapshot => {
    $(box).replaceChildren(...snapshot.docs.map(item => {
      const row = Object.assign(document.createElement("div"), { className: "point-item" });
      const button = Object.assign(document.createElement("button"), { className: "button button-light", textContent: "Delete" });
      button.onclick = () => confirm("Delete this item?") && run(() => deleteDoc(doc(db, name, item.id)));
      row.append(Object.assign(document.createElement("strong"), { textContent: label(item.data()) }), button);
      return row;
    }));
  }, error => say(error.message));
}

onAuthStateChanged(auth, user => run(async () => {
  stops.forEach(stop => stop());
  stops = [];
  $("login").hidden = !!user;
  $("panel").hidden = true;
  if (!user) return;

  if (!(await getDoc(doc(db, "admins", user.uid))).exists()) {
    await signOut(auth);
    throw new Error("This account is not an admin.");
  }
  $("panel").hidden = false;
  const heat = (await getDoc(doc(db, "config", "heat"))).data();
  $("heat-text").value = heat?.message || "";
  $("heat-active").checked = !!heat?.active;
  stops = [
    list("points", "points", p => `${p.name} (${p.type})`),
    list("reports", "reports", r => `${r.area} (${r.status})`)
  ];
}));
