//adding and deleting users

import { db } from "./firebase.js";
import {collection, doc, setDoc, getDocs} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";

const addUserForm = document.getElementById("addUserForm");

addUserForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = document.getElementById("newUserName").value.trim();
    const password = document.getElementById("newUserPassword").value;
    const title = document.getElementById("newTitle").value.trim();
    const email = document.getElementById("newEmail").value.trim();

    try {
        //get users from db
        const snapshot = await getDocs(collection(db, "userInfo"));
        let userExists = false;
    
        for (const userDoc of snapshot.docs){
            const info = userDoc.data();
            // const user = info.Name;
            if (info.Name === name){
                userExists = true;
                break;
            }
        }

        //create the user
        if (userExists) {
            alert("User already exists");
            return;
        }

        //make new user doc
        const userRef = doc(collection(db, "userInfo"));

        await setDoc(userRef, {
            Name: name,
            Password: password,
            Title: title,
            UserID: userRef.id,
        });
        await setDoc(doc(collection(db, "EmployeeContact")), {
            Email: email,
            id: userRef,
        });
    
        alert("User added successfully!");
        addUserForm.reset();
        addUserForm.style.display = "none";
    
    } catch (error) {
        alert("Failed to add user: " + error.message);
    }
});
