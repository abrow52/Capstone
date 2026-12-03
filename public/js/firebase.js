//configuration of web app
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
//configuration of db
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyDf2OfUJFJPbHyJJgLRpYMCvspvoXhEirs",
    authDomain: "capstone-project-15eaf.firebaseapp.com",
    databaseURL: "https://capstone-project-15eaf-default-rtdb.firebaseio.com",
    projectId: "capstone-project-15eaf",
    storageBucket: "capstone-project-15eaf.firebasestorage.app",
    messagingSenderId: "609118337266",
    appId: "1:609118337266:web:bd64b747e398de725f386b",
    measurementId: "G-R6KLBY2H6M"
};

// Initialize the main Firebase app
const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
// Main Authentication (employee login)
export const auth = getAuth(app);
// Secondary Firebase app (creating employee accounts)
const secondaryApp = initializeApp(firebaseConfig, "Secondary");
// Secondary Authentication
export const secondaryAuth = getAuth(secondaryApp);

console.log("Firebase project:", firebaseConfig.projectId);
