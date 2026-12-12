import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyAkwxbwTTtU6k7pDJtKZdelsBWt2pBEwZ0",
  authDomain: "hotstudio-4810f.firebaseapp.com",
  projectId: "hotstudio-4810f",
  storageBucket: "hotstudio-4810f.firebasestorage.app",
  messagingSenderId: "789148721265",
  appId: "1:789148721265:web:7ca7d552221722063fbbd0"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

const signInButton = document.getElementById("google-sign-in");
const signOutButton = document.getElementById("google-sign-out");
const session = document.getElementById("user-session");
const userName = document.getElementById("user-name");
const userAvatar = document.getElementById("user-avatar");
const status = document.getElementById("auth-status");

function showStatus(message) {
  status.textContent = message;
  status.hidden = !message;
}

function errorMessage(error) {
  switch (error.code) {
    case "auth/operation-not-allowed":
      return "Firebase Console’da Google sağlayıcısını etkinleştirmen gerekiyor.";
    case "auth/unauthorized-domain":
      return "Firebase Authentication ayarlarında hamudenes9-debug.github.io alan adını yetkilendir.";
    case "auth/popup-closed-by-user":
      return "Giriş penceresi kapatıldı.";
    case "auth/popup-blocked":
      return "Tarayıcı açılır pencereyi engelledi. İzin verip tekrar dene.";
    default:
      return "Google ile giriş tamamlanamadı. Firebase ayarlarını kontrol edip tekrar dene.";
  }
}

onAuthStateChanged(auth, user => {
  window.hotGamesFirebaseUser = user;
  window.dispatchEvent(new CustomEvent("hotgames:auth-state", { detail: { user } }));
  signInButton.hidden = Boolean(user);
  session.hidden = !user;
  if (!user) {
    userName.textContent = "";
    userAvatar.removeAttribute("src");
    return;
  }

  userName.textContent = user.displayName || user.email || "Google kullanıcısı";
  if (user.photoURL) {
    userAvatar.src = user.photoURL;
    userAvatar.alt = `${user.displayName || "Kullanıcı"} profil fotoğrafı`;
    userAvatar.hidden = false;
  } else {
    userAvatar.hidden = true;
  }
  showStatus("");
});

signInButton.addEventListener("click", async () => {
  signInButton.disabled = true;
  showStatus("Google girişi açılıyor…");
  try {
    await signInWithPopup(auth, provider);
    showStatus("");
  } catch (error) {
    showStatus(errorMessage(error));
  } finally {
    signInButton.disabled = false;
  }
});

signOutButton.addEventListener("click", async () => {
  signOutButton.disabled = true;
  try {
    await signOut(auth);
    showStatus("Çıkış yapıldı.");
  } catch (_) {
    showStatus("Çıkış yapılamadı. Tekrar deneyebilirsin.");
  } finally {
    signOutButton.disabled = false;
  }
});
