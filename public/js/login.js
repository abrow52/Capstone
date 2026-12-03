// Login

import { db, auth } from "./firebase.js";
import { collection, getDocs, getDoc, doc } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
// 1. Import Firebase Authentication SDK
import { signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";

// Use the main Firebase Authentication instance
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

            const possibleEmails = [...new Set([
                contact.Email,
                migratedEmail
            ].filter(Boolean))];

            // 3. Reconstruct the padded password
            const possiblePasswords = [password];

            if (password.length < 6) {
                possiblePasswords.push(password.padEnd(6, "0")); // Matches "admin" -> "admin0"
            }

            let userCredential = null;
            let lastAuthError = null;

            // 4. Authenticate securely using Firebase Authentication
            // Try both the new email and the old migrated email.
            // Try the exact password first, then the old padded password if needed.
            for (const authEmail of possibleEmails) {
                for (const authPassword of possiblePasswords) {
                    try {
                        userCredential = await signInWithEmailAndPassword(
                            auth,
                            authEmail,
                            authPassword
                        );

                        break;
                    } catch (authError) {
                        lastAuthError = authError;
                        console.warn(
                            `Authentication failed for ${authEmail}:`,
                            authError.code
                        );
                    }
                }

                if (userCredential) {
                    break;
                }
            }

            if (!userCredential) {
                console.warn("Auth verification failed for this record:", lastAuthError?.message);
                continue;
            }

            const authenticatedUser = userCredential.user;

            console.log("LOGIN SUCCESS:", {
                enteredEmail: username,
                userInfoDocumentID: userDocID,
                userInfoName: user.Name,
                firebaseAuthEmail: authenticatedUser.email,
                firebaseAuthUID: authenticatedUser.uid
            });

            loggedIn = true;
            error.style.display = "none";

            sessionStorage.setItem("userID", userDocID);
            sessionStorage.setItem("Name", user.Name);
            sessionStorage.setItem("Title", user.Title);
            sessionStorage.setItem("userUID", authenticatedUser.uid); // Save the secure UID

            window.location.href = "AssociateIndex.html";
            return;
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