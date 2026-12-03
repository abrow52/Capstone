// Login JS
import { db } from "./firebase.js";
import { collection, getDocs, getDoc, doc } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
// 1. Import Firebase Authentication SDK
import { getAuth, signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";

const auth = getAuth(); // Initialize Auth
const loginForm = document.getElementById("login");
const error = document.getElementById("error");

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;

    try {
        const contactSnapshot = await getDocs(collection(db, "EmployeeContact"));
        let loggedIn = false;

        for (const contactDoc of contactSnapshot.docs) {
            const contact = contactDoc.data();

            if (contact.Email !== username) {
                continue;
            }

            let userDocID;
            if (typeof contact.id === "string") {
                userDocID = contact.id;
            } else if (contact.id && contact.id.id) {
                userDocID = contact.id.id;
            } else {
                console.error("Invalid employee link:", contact.id);
                continue;
            }

            const userReference = doc(db, "userInfo", userDocID);
            const userDoc = await getDoc(userReference);

            if (!userDoc.exists()) {
                console.error("User document not found:", userDocID);
                continue;
            }

            const user = userDoc.data();

            // 2. Reconstruct the placeholder email generated in the migration
            const migratedEmail = user.Email || `user${user.UserID || userDoc.id}@capstone.local`;
            
            // 3. Reconstruct the padded password
            let paddedPassword = password;
            if (paddedPassword.length < 6) {
                paddedPassword = paddedPassword.padEnd(6, "0"); // Matches "admin" -> "admin0"
            }

            try {
                // 4. Authenticate securely using Firebase Authentication
                const userCredential = await signInWithEmailAndPassword(auth, migratedEmail, paddedPassword);
                const authenticatedUser = userCredential.user;

                loggedIn = true;
                error.style.display = "none";

                sessionStorage.setItem("userID", userDocID);
                sessionStorage.setItem("Name", user.Name);
                sessionStorage.setItem("Title", user.Title);
                sessionStorage.setItem("userUID", authenticatedUser.uid); // Save the secure UID

                window.location.href = "AssociateIndex.html";
                return;
                
            } catch (authError) {
                console.warn("Auth verification failed for this record:", authError.message);
            }
        }

        if (!loggedIn) {
            error.textContent = "Incorrect username or password.";
            error.style.display = "block";
        }

    } catch (err) {
        console.error("Login error:", err);
        error.textContent = "Something went wrong while logging in.";
        error.style.display = "block";
    }
});
