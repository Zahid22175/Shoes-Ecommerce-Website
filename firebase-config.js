// firebase-config.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, setPersistence, browserSessionPersistence } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyAjaE9EPtGToFG8SLm-zIOL-ecd3urMr6k",
    authDomain: "stride-shoes-store.firebaseapp.com",
    projectId: "stride-shoes-store",
    storageBucket: "stride-shoes-store.firebasestorage.app",
    messagingSenderId: "201206854139",
    appId: "1:201206854139:web:18b7efdbdf049a7b7f9b5e",
    measurementId: "G-WEYTK9Z5W3"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

setPersistence(auth, browserSessionPersistence);

export { auth, db };