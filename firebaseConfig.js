import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  initializeAppCheck, ReCaptchaEnterpriseProvider
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app-check.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore, collection, addDoc, doc, setDoc, updateDoc, onSnapshot, getDoc, deleteDoc, query, orderBy, limit, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import {
  getAI, getGenerativeModel, GoogleAIBackend
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-ai.js";

const firebaseConfig = {
    apiKey: "AIzaSyDPRLfNT_S2T_FGEm5bod60DTXolIRTApc",
    authDomain: "saaf-karachi.firebaseapp.com",
    projectId: "saaf-karachi",
    storageBucket: "saaf-karachi.firebasestorage.app",
    messagingSenderId: "772739747821",
    appId: "1:772739747821:web:fad4817fee262e72a8e1e4",
    measurementId: "G-WYKE8GBCWL"
};

export const app = initializeApp(firebaseConfig);

export {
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
  deleteDoc,
  query,
  orderBy,
  limit,
  serverTimestamp,
  getAI,
  getGenerativeModel,
  GoogleAIBackend
};
